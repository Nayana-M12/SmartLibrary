"""Idempotently import the original ODS accession register into MySQL."""

import argparse
from collections import defaultdict
from pathlib import Path

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.utils.ods_dataset import read_ods_records


DEFAULT_ODS_PATH = (
    Path(__file__).resolve().parents[1]
    / "dataset"
    / "All Accession Register Book Bank for CS Students.ods"
)
UNASSIGNED_LOCATION_ID = "DATASET-UNASSIGNED"


def _normalized(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


def _book_key(record: dict[str, str]) -> tuple[str, ...]:
    isbn = _normalized(record["ISBN"])
    if isbn:
        return ("isbn", isbn)
    return (
        "metadata",
        _normalized(record["Title"]),
        _normalized(record["Author"]),
        _normalized(record["Edition"]),
    )


def import_records(db: Session, records: list[dict[str, str]]) -> tuple[int, int]:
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
    books_by_isbn = {
        _normalized(book.isbn): book
        for book in existing_books
        if _normalized(book.isbn)
    }
    books_by_metadata = {
        (
            _normalized(book.title),
            _normalized(book.author),
            _normalized(book.edition),
        ): book
        for book in existing_books
        if not _normalized(book.isbn)
    }

    books_by_key: dict[tuple[str, ...], Book] = {}
    subject_values: dict[tuple[str, ...], list[str]] = defaultdict(list)
    new_books = 0
    for record in records:
        key = _book_key(record)
        book = books_by_key.get(key)
        if book is None:
            if key[0] == "isbn":
                book = books_by_isbn.get(key[1])
            else:
                book = books_by_metadata.get(key[1:])

            if book is None:
                collection_code = record["ccode"].strip() or None
                category_name = collection_code or "Book Bank"
                book = Book(
                    title=record["Title"].strip(),
                    author=record["Author"].strip() or "Unknown",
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
                new_books += 1

            books_by_key[key] = book

        subject = record["Subject"].strip()
        if subject and _normalized(subject) not in {
            _normalized(value) for value in subject_values[key]
        }:
            subject_values[key].append(subject)
            if book.id not in existing_book_ids:
                joined_subjects = "; ".join(subject_values[key])
                if len(joined_subjects) > 500:
                    raise ValueError(
                        f"Combined subject values exceed 500 characters for "
                        f"{record['Title']!r}."
                    )
                book.subject = joined_subjects or None

    db.flush()
    existing_accessions = {
        _normalized(accession)
        for (accession,) in db.query(BookCopy.accession_number).all()
    }
    new_copies = 0
    for record in records:
        accession = record["Barcode Number"].strip()
        normalized_accession = _normalized(accession)
        if normalized_accession in existing_accessions:
            continue
        db.add(
            BookCopy(
                book_id=books_by_key[_book_key(record)].id,
                accession_number=accession,
            )
        )
        existing_accessions.add(normalized_accession)
        new_copies += 1

    db.commit()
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
