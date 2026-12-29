"""Idempotently import an ODS accession register into MySQL.

Cataloging guarantees:
- Distinct books sharing a source-register ISBN remain separate Book records.
- Composite matching uses normalized ISBN (for candidate lookup only), title,
  author surname, edition, call number, subject, publisher, and year.
- Original Barcode Number, ISBN, Edition, and variant copy metadata are preserved
  verbatim (never fabricated or corrected without evidence).
- Single database transaction with rollback on any error.
"""

import argparse
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
import re

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.utils.ods_dataset import read_ods_records


DEFAULT_ODS_PATH = (
    Path(__file__).resolve().parent
    / "dataset"
    / "filtered_5000_valid_books.ods"
)
UNASSIGNED_LOCATION_ID = "DATASET-UNASSIGNED"


def _normalized(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


def _fuzzy_text(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").casefold()).strip()


def _isbn_key(value: str | None) -> str:
    """Canonical ISBN key (strip spaces/hyphens, uppercase) for matching only."""
    return re.sub(r"[\s\-]+", "", value or "").upper()


def _edition_norm(value: str | None) -> str:
    s = _fuzzy_text(value)
    if not s:
        return ""
    match = re.match(r"^(\d+)(st|nd|rd|th)?(\s*(ed|edition))?$", s)
    return match.group(1) if match else s


def _ddc3(call_number: str | None) -> str:
    match = re.match(r"^(\d{3})", (call_number or "").strip())
    return match.group(1) if match else ""


def _author_surname(author: str | None) -> str:
    tokens = _fuzzy_text(author).split()
    return tokens[0] if tokens else ""


def _authors_compatible(left: str, right: str) -> bool:
    if not left or not right:
        return left == right
    if left == right:
        return True
    return SequenceMatcher(None, left, right).ratio() >= 0.85


def _book_match_reason(book: Book, record: dict[str, str]) -> str | None:
    """Return a match-reason string if ``record`` belongs to ``book``, else None."""
    book_isbn_key = _isbn_key(book.isbn)
    rec_isbn_key = _isbn_key(record["ISBN"])
    if book_isbn_key != rec_isbn_key:
        return None

    b_title = _fuzzy_text(book.title)
    r_title = _fuzzy_text(record["Title"])
    b_author = _author_surname(book.author)
    r_author = _author_surname(record["Author"])
    b_ed = _edition_norm(book.edition)
    r_ed = _edition_norm(record["Edition"])

    # No-ISBN fallback: exact normalized title + compatible author + normalized edition.
    if not book_isbn_key:
        if b_title == r_title and _authors_compatible(b_author, r_author) and b_ed == r_ed:
            return "metadata_exact"
        return None

    # Rule 1: Exact composite match (ISBN + title + author + edition).
    if b_title == r_title and _authors_compatible(b_author, r_author) and b_ed == r_ed:
        return "exact_composite"

    author_ok = _authors_compatible(b_author, r_author)
    if not author_ok or b_ed != r_ed:
        return None

    b_cn = _normalized(book.call_number)
    r_cn = _normalized(record["Callnumber"])
    b_subj = _fuzzy_text(book.subject)
    r_subj = _fuzzy_text(record["Subject"])
    b_pub = _fuzzy_text(book.publisher)
    r_pub = _fuzzy_text(record["Publisher"])
    b_yr = _normalized(book.publication_year)
    r_yr = _normalized(record["Year"])

    # Rule 2: Strong bibliographic match for isolated copy title typos (e.g., B10033).
    # Original copy title is preserved verbatim in book_copies.source_title.
    # Subject check uses token-safe match against book.subject (may contain '; '-joined values).
    book_subjects = {_fuzzy_text(part) for part in (book.subject or "").split(";") if part.strip()}
    if (
        b_cn and b_cn == r_cn
        and r_subj and (r_subj in book_subjects or b_subj == r_subj)
        and b_pub and b_pub == r_pub
        and b_yr and b_yr == r_yr
    ):
        return "source_title_typo_same_bib"

    # Rule 3: High title similarity for typos/pluralization/hyphenation (same author & edition).
    if SequenceMatcher(None, b_title, r_title).ratio() >= 0.80:
        return "fuzzy_title_same_author_edition"

    # Rule 4: Subtitle/short-title variant with same DDC3 class and matching subject.
    same_ddc3 = bool(_ddc3(book.call_number) and _ddc3(book.call_number) == _ddc3(record["Callnumber"]))
    if (
        same_ddc3
        and r_subj and (r_subj in book_subjects or b_subj == r_subj)
        and (b_title in r_title or r_title in b_title)
    ):
        return "subtitle_variant_same_bib"

    # Otherwise keep as a distinct Book record even when ISBN matches.
    return None


def _build_copy_provenance(
    book: Book,
    record: dict[str, str],
    match_reason: str | None,
) -> dict[str, str | None]:
    """Capture verbatim source metadata whenever a copy differs from its parent Book."""
    raw_title = record["Title"].strip()
    raw_isbn = record["ISBN"].strip()
    raw_edition = record["Edition"].strip() or None

    source_title = raw_title if raw_title != book.title else None
    source_isbn = raw_isbn if raw_isbn != (book.isbn or "") else None
    source_edition = raw_edition if raw_edition != book.edition else None

    note_parts: list[str] = []
    if match_reason and match_reason not in {"new_book", "exact_composite", "metadata_exact"}:
        note_parts.append(f"match={match_reason}")
    if source_title is not None:
        note_parts.append("source_title_differs")
    if source_isbn is not None:
        note_parts.append("source_isbn_variant")
    if source_edition is not None:
        note_parts.append("source_edition_variant")

    return {
        "source_title": source_title,
        "source_isbn": source_isbn,
        "source_edition": source_edition,
        "source_note": "; ".join(note_parts) if note_parts else None,
    }


def _find_matching_book(
    candidates: list[Book],
    record: dict[str, str],
) -> tuple[Book | None, str | None]:
    for book in candidates:
        reason = _book_match_reason(book, record)
        if reason is not None:
            return book, reason
    return None, None


def import_records(
    db: Session,
    records: list[dict[str, str]],
    *,
    commit: bool = True,
) -> tuple[int, int]:
    for record in records:
        if not record["Barcode Number"].strip():
            raise ValueError("An accession number is required for every copy.")
        if not record["Title"].strip():
            raise ValueError("A title is required for every imported book.")
        if not record["Author"].strip():
            raise ValueError(
                f"Author is missing for accession {record['Barcode Number'].strip()}."
            )

    category_names = {
        record["ccode"].strip() or "Book Bank" for record in records
    }
    categories = {
        _normalized(category.name): category
        for category in db.query(Category).all()
    }
    missing_categories = {
        name
        for name in category_names
        if _normalized(name) not in categories
    }
    for name in sorted(missing_categories):
        category = Category(name=name)
        db.add(category)
        categories[_normalized(name)] = category

    location = (
        db.query(LibraryLocation)
        .filter(LibraryLocation.location_id == UNASSIGNED_LOCATION_ID)
        .first()
    )
    if location is None:
        location = LibraryLocation(
            location_id=UNASSIGNED_LOCATION_ID,
            floor_number=0,
            rack_number="Unassigned",
            shelf_number="Unassigned",
        )
        db.add(location)
    db.flush()

    existing_books = db.query(Book).all()
    existing_book_ids = {book.id for book in existing_books}
    books_by_isbn_bucket: dict[str, list[Book]] = defaultdict(list)
    for book in existing_books:
        books_by_isbn_bucket[_isbn_key(book.isbn)].append(book)

    # Track per-row match result so every physical copy binds to its exact Book.
    matched_rows: list[tuple[dict[str, str], Book, str]] = []
    subject_values: dict[int, list[str]] = defaultdict(list)
    new_books = 0

    for record in records:
        isbn_bucket = _isbn_key(record["ISBN"])
        book, match_reason = _find_matching_book(
            books_by_isbn_bucket[isbn_bucket], record
        )
        if book is None:
            collection_code = record["ccode"].strip() or None
            category_name = collection_code or "Book Bank"
            book = Book(
                title=record["Title"].strip(),
                author=record["Author"].strip(),
                isbn=record["ISBN"].strip() or None,
                edition=record["Edition"].strip() or None,
                publication_year=record["Year"].strip() or None,
                publisher=record["Publisher"].strip() or None,
                publication_place=record["Place"].strip() or None,
                pages=record["Pages"].strip() or None,
                call_number=record["Callnumber"].strip() or None,
                item_type=record["Item Type"].strip() or None,
                price=record["price"].strip() or None,
                collection_code=collection_code,
                category_id=categories[_normalized(category_name)].id,
                library_location_id=location.id,
            )
            db.add(book)
            books_by_isbn_bucket[isbn_bucket].append(book)
            new_books += 1
            match_reason = "new_book"

        subject = record["Subject"].strip()
        bucket_key = id(book)
        if subject and _normalized(subject) not in {
            _normalized(value) for value in subject_values[bucket_key]
        }:
            subject_values[bucket_key].append(subject)
            if book.id not in existing_book_ids:
                joined_subjects = "; ".join(subject_values[bucket_key])
                if len(joined_subjects) > 500:
                    raise ValueError(
                        f"Combined subject values exceed 500 characters for "
                        f"{record['Title']!r}."
                    )
                book.subject = joined_subjects or None

        matched_rows.append((record, book, match_reason))

    db.flush()
    existing_accessions = {
        _normalized(accession)
        for (accession,) in db.query(BookCopy.accession_number).all()
    }
    new_copies = 0
    for record, book, match_reason in matched_rows:
        accession = record["Barcode Number"].strip()
        normalized_accession = _normalized(accession)
        if normalized_accession in existing_accessions:
            continue
        provenance = _build_copy_provenance(book, record, match_reason)
        db.add(
            BookCopy(
                book_id=book.id,
                accession_number=accession,
                # The source register does not provide confirmed shelf data.
                # Keep imported copies NULL until staff assign a physical location.
                library_location_id=None,
                **provenance,
            )
        )
        existing_accessions.add(normalized_accession)
        new_copies += 1

    if commit:
        db.commit()
    else:
        db.flush()
    return new_books, new_copies


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--ods",
        type=Path,
        default=DEFAULT_ODS_PATH,
        help="Path to the source ODS file.",
    )
    args = parser.parse_args()

    records = read_ods_records(args.ods)
    db = SessionLocal()
    try:
        new_books, new_copies = import_records(db, records)
    except (SQLAlchemyError, ValueError):
        db.rollback()
        raise
    finally:
        db.close()

    print(
        f"Read {len(records)} source rows; added {new_books} books and "
        f"{new_copies} copies. Existing records and the ODS file were left "
        "unchanged."
    )


if __name__ == "__main__":
    main()
