"""Import and allocate new full-register copies within a caller transaction."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.library_location import LibraryLocation
from app.utils.multi_floor_allocation import (
    allocate_new_copies,
    ensure_upper_floor_locations,
)
from import_dataset import _normalized, import_records


def import_and_allocate_records(
    db: Session,
    records: list[dict[str, str]],
    *,
    expected_floor_totals: dict[int, int] | None = None,
) -> dict[str, object]:
    existing_book_ids = {book_id for (book_id,) in db.query(Book.id).all()}
    existing_location_count = db.query(LibraryLocation).count()
    locations_by_floor = ensure_upper_floor_locations(db)

    new_books, new_copies = import_records(db, records, commit=False)
    if new_copies != len(records):
        raise ValueError(
            f"Expected one new copy for each source row; added {new_copies} "
            f"copies for {len(records)} rows."
        )

    copies_by_accession = {
        _normalized(copy.accession_number): copy
        for copy in db.query(BookCopy).all()
    }
    allocation = allocate_new_copies(
        db,
        records,
        copies_by_accession,
        existing_book_ids,
        locations_by_floor,
        expected_floor_totals=expected_floor_totals,
    )
    db.flush()
    return {
        "new_book_records": new_books,
        "new_copy_records": new_copies,
        "new_location_records": (
            db.query(LibraryLocation).count() - existing_location_count
        ),
        "allocation": allocation,
    }
