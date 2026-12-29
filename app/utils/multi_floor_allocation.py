"""Deterministic simulated shelf allocation for the two upper floors."""

from __future__ import annotations

from collections import Counter, defaultdict

from sqlalchemy.orm import Session

from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.library_location import LibraryLocation
from app.utils.location_validation import validate_location_values


FIRST_FLOOR_CODES = frozenset({"AIT-CS", "AIT-IS"})
RACK_NUMBERS = range(1, 9)
SHELF_NUMBERS = range(1, 5)


def _normalized(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


def floor_for_record(record: dict[str, str]) -> int:
    collection_code = record["ccode"].strip().upper()
    return 1 if collection_code in FIRST_FLOOR_CODES else 2


def ensure_upper_floor_locations(
    db: Session,
) -> dict[int, list[LibraryLocation]]:
    locations = db.query(LibraryLocation).all()
    by_coordinate = {
        (location.floor_number, location.rack_number, location.shelf_number): location
        for location in locations
    }
    by_location_id = {location.location_id: location for location in locations}
    result: dict[int, list[LibraryLocation]] = {1: [], 2: []}

    for floor_number in (1, 2):
        for rack_number in RACK_NUMBERS:
            for shelf_number in SHELF_NUMBERS:
                rack = f"R-{rack_number:02d}"
                shelf = f"S-{shelf_number:02d}"
                coordinate = (floor_number, rack, shelf)
                location_id = f"F{floor_number}-{rack}-{shelf}"
                validate_location_values(floor_number, rack, shelf)

                location = by_coordinate.get(coordinate)
                if location is not None:
                    if location.location_id != location_id:
                        raise ValueError(
                            f"Existing location {location.location_id} does not "
                            f"match the canonical ID {location_id}."
                        )
                else:
                    conflicting_id = by_location_id.get(location_id)
                    if conflicting_id is not None:
                        raise ValueError(
                            f"Location ID {location_id} is already used for a "
                            "different floor/rack/shelf."
                        )
                    location = LibraryLocation(
                        location_id=location_id,
                        floor_number=floor_number,
                        rack_number=rack,
                        shelf_number=shelf,
                    )
                    db.add(location)
                    by_coordinate[coordinate] = location
                    by_location_id[location_id] = location
                result[floor_number].append(location)

    db.flush()
    return result


def allocate_new_copies(
    db: Session,
    records: list[dict[str, str]],
    copies_by_accession: dict[str, BookCopy],
    existing_book_ids: set[int],
    locations_by_floor: dict[int, list[LibraryLocation]],
    expected_floor_totals: dict[int, int] | None = None,
) -> dict[str, object]:
    records_by_floor: dict[int, list[dict[str, str]]] = defaultdict(list)
    for record in records:
        records_by_floor[floor_for_record(record)].append(record)

    floor_totals = {floor: len(rows) for floor, rows in records_by_floor.items()}
    expected_floor_totals = expected_floor_totals or {1: 2162, 2: 8407}
    if floor_totals != expected_floor_totals:
        raise ValueError(
            "The remaining source rows no longer match the audited floor split: "
            f"{floor_totals}; expected {expected_floor_totals}."
        )

    records_by_key: dict[str, dict[str, str]] = {}
    for record in records:
        key = _normalized(record["Barcode Number"])
        if key in records_by_key:
            raise ValueError(
                f"Duplicate source accession number: "
                f"{record['Barcode Number'].strip()}."
            )
        records_by_key[key] = record

    missing_copies = set(records_by_key) - set(copies_by_accession)
    if missing_copies:
        raise ValueError(
            f"{len(missing_copies)} imported source rows have no copy record."
        )

    books = {book.id: book for book in db.query(Book).all()}
    category_name_by_book = {
        book.id: (book.collection_code or "").casefold()
        for book in books.values()
    }
    grouped_copies: dict[tuple[int, int], list[BookCopy]] = defaultdict(list)
    for key, record in records_by_key.items():
        copy = copies_by_accession[key]
        if copy.library_location_id is not None:
            raise ValueError(
                f"New copy {copy.accession_number} unexpectedly has a location "
                "before allocation."
            )
        grouped_copies[(copy.book_id, floor_for_record(record))].append(copy)

    assigned: dict[int, int] = {}
    new_book_location: dict[int, int] = {}
    shelf_counts: Counter[tuple[int, int]] = Counter()
    for floor_number in (1, 2):
        shelves = sorted(
            locations_by_floor[floor_number],
            key=lambda location: (
                int(location.rack_number[-2:]),
                int(location.shelf_number[-2:]),
            ),
        )
        if not shelves:
            raise ValueError(f"No valid shelves exist for floor {floor_number}.")
        floor_groups = [
            (book_id, copies)
            for (book_id, group_floor), copies in grouped_copies.items()
            if group_floor == floor_number
        ]
        floor_groups.sort(
            key=lambda item: (
                -len(item[1]),
                category_name_by_book.get(item[0], ""),
                (books[item[0]].call_number or "").casefold(),
                books[item[0]].title.casefold(),
                books[item[0]].author.casefold(),
                item[0],
            )
        )
        floor_count = floor_totals[floor_number]
        base_count, remainder = divmod(floor_count, len(shelves))
        shelf_limits = {
            location.id: base_count + (index < remainder)
            for index, location in enumerate(shelves)
        }
        for book_id, copies in floor_groups:
            ordered_copies = sorted(copies, key=lambda copy: _normalized(copy.accession_number))
            next_copy = 0
            while next_copy < len(ordered_copies):
                available_shelves = [
                    location
                    for location in shelves
                    if shelf_counts[(floor_number, location.id)]
                    < shelf_limits[location.id]
                ]
                if not available_shelves:
                    raise ValueError(
                        f"Shelf allocation exceeded the planned capacity on "
                        f"floor {floor_number}."
                    )
                location = min(
                    available_shelves,
                    key=lambda candidate: (
                        shelf_counts[(floor_number, candidate.id)],
                        candidate.rack_number,
                        candidate.shelf_number,
                    ),
                )
                open_slots = (
                    shelf_limits[location.id]
                    - shelf_counts[(floor_number, location.id)]
                )
                copy_chunk = ordered_copies[next_copy : next_copy + open_slots]
                for copy in copy_chunk:
                    copy.library_location_id = location.id
                    copy.location = location
                    assigned[copy.id] = location.id
                shelf_counts[(floor_number, location.id)] += len(copy_chunk)
                if book_id not in existing_book_ids:
                    new_book_location.setdefault(book_id, location.id)
                next_copy += len(copy_chunk)

    for book_id, location_id in new_book_location.items():
        books[book_id].library_location_id = location_id

    if len(assigned) != len(records) or any(
        copy.library_location_id is None
        for copy in copies_by_accession.values()
        if _normalized(copy.accession_number) in records_by_key
    ):
        raise ValueError("Not every imported copy received exactly one location.")

    db.flush()
    distribution = []
    for floor_number in (1, 2):
        for location in sorted(
            locations_by_floor[floor_number],
            key=lambda item: (
                int(item.rack_number[-2:]),
                int(item.shelf_number[-2:]),
            ),
        ):
            distribution.append(
                {
                    "floor_number": floor_number,
                    "rack_number": location.rack_number,
                    "shelf_number": location.shelf_number,
                    "location_id": location.location_id,
                    "copy_count": shelf_counts[(floor_number, location.id)],
                }
            )

    return {
        "floor_copy_counts": floor_totals,
        "shelf_distribution": distribution,
        "allocated_copy_count": len(assigned),
    }
