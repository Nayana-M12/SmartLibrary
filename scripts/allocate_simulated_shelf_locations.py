"""Preview and apply a deterministic demonstration shelf allocation.

The preview mode performs reads only. The apply mode consumes the validated
CSV preview and updates only book_copies.library_location_id in one transaction.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sqlalchemy.orm import joinedload

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation


DEFAULT_PREVIEW = PROJECT_ROOT / "reports" / "simulated_shelf_allocation_preview.csv"
DEFAULT_REPORT = PROJECT_ROOT / "reports" / "simulated_shelf_allocation_validation.json"
CSV_FIELDS = [
    "copy_id",
    "accession_number",
    "book_id",
    "title",
    "author",
    "isbn",
    "edition",
    "call_number",
    "category",
    "collection",
    "floor_number",
    "rack_number",
    "shelf_number",
    "location_pk",
    "location_id",
]
PERIODICAL_PATTERN = re.compile(
    r"\b(periodicals?|journals?|magazines?|newspapers?|newsletters?|serials?)\b",
    re.IGNORECASE,
)


def _text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def _natural_key(value: str) -> tuple[tuple[int, object], ...]:
    return tuple(
        (1, int(part)) if part.isdigit() else (0, part.casefold())
        for part in re.split(r"(\d+)", value)
        if part
    )


def _is_periodical(row: dict[str, Any]) -> bool:
    searchable = " ".join(
        _text(row.get(field))
        for field in ("category", "item_type", "collection_code", "title", "subject")
    )
    return bool(PERIODICAL_PATTERN.search(searchable))


def _metadata_fingerprint(rows: list[dict[str, Any]]) -> str:
    fields = (
        "copy_id",
        "accession_number",
        "book_id",
        "title",
        "author",
        "isbn",
        "edition",
        "call_number",
        "category",
        "item_type",
        "collection_code",
        "subject",
        "source_title",
        "source_isbn",
        "source_edition",
        "source_note",
    )
    payload = [
        [_text(row.get(field)) for field in fields]
        for row in sorted(rows, key=lambda item: int(item["copy_id"]))
    ]
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _load_snapshot(db) -> tuple[list[dict[str, Any]], list[LibraryLocation]]:
    rows = (
        db.query(BookCopy, Book, Category)
        .join(Book, Book.id == BookCopy.book_id)
        .join(Category, Category.id == Book.category_id)
        .order_by(BookCopy.id)
        .all()
    )
    copies: list[dict[str, Any]] = []
    for copy, book, category in rows:
        copies.append(
            {
                "copy_id": copy.id,
                "accession_number": copy.accession_number,
                "book_id": book.id,
                "title": book.title,
                "author": book.author,
                "isbn": book.isbn,
                "edition": book.edition,
                "call_number": book.call_number,
                "category": category.name,
                "item_type": book.item_type,
                "collection_code": book.collection_code,
                "subject": book.subject,
                "source_title": copy.source_title,
                "source_isbn": copy.source_isbn,
                "source_edition": copy.source_edition,
                "source_note": copy.source_note,
                "library_location_id": copy.library_location_id,
            }
        )
    locations = db.query(LibraryLocation).order_by(LibraryLocation.floor_number, LibraryLocation.rack_number, LibraryLocation.shelf_number).all()
    return copies, locations


def _physical_shelves(locations: list[LibraryLocation]) -> dict[str, list[LibraryLocation]]:
    physical = [location for location in locations if location.rack_number != "Unassigned"]
    expected = {
        (0, f"R-{rack:02d}", f"S-{shelf:02d}")
        for rack in range(1, 9)
        for shelf in range(1, 5)
    }
    actual = {
        (location.floor_number, location.rack_number, location.shelf_number)
        for location in physical
    }
    if len(physical) != 32 or actual != expected:
        missing = sorted(expected - actual)
        unexpected = sorted(actual - expected)
        raise ValueError(
            f"Expected exactly the existing 32 Ground Floor shelves; found {len(physical)}. "
            f"Missing={missing}; unexpected={unexpected}."
        )
    for location in physical:
        expected_id = f"G-R-{location.rack_number[-2:]}-S-{location.shelf_number[-2:]}"
        if location.location_id != expected_id:
            raise ValueError(
                f"Location {location.location_id} does not match the floor-map key {expected_id}."
            )
    return {
        "general": sorted(
            [location for location in physical if location.rack_number <= "R-04"],
            key=lambda location: (location.rack_number, location.shelf_number),
        ),
        "periodicals": sorted(
            [location for location in physical if location.rack_number >= "R-05"],
            key=lambda location: (location.rack_number, location.shelf_number),
        ),
    }


def _allocate_collection(
    rows: list[dict[str, Any]], shelves: list[LibraryLocation], collection: str
) -> list[dict[str, Any]]:
    if not rows:
        return []
    if not shelves:
        raise ValueError(f"No shelves available for {collection} records.")

    books: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        books[int(row["book_id"])].append(row)

    groups = list(books.values())
    groups.sort(
        key=lambda copies: (
            copies[0]["category"].casefold(),
            _natural_key(_text(copies[0]["call_number"])),
            copies[0]["title"].casefold(),
            copies[0]["author"].casefold(),
            _text(copies[0]["edition"]).casefold(),
            _text(copies[0]["isbn"]).casefold(),
            int(copies[0]["book_id"]),
        )
    )
    for copies in groups:
        copies.sort(key=lambda row: (_text(row["accession_number"]).casefold(), int(row["copy_id"])))

    prefix = [0]
    for group in groups:
        prefix.append(prefix[-1] + len(group))

    # Pick contiguous, near-equal partitions at book-group boundaries. This
    # groups related categories/call numbers while keeping each title together.
    boundaries = [0]
    for shelf_index in range(1, len(shelves)):
        if len(groups) <= len(shelves):
            boundaries.append(min(shelf_index, len(groups)))
            continue
        target_copies = round(len(rows) * shelf_index / len(shelves))
        min_cut = boundaries[-1] + 1
        max_cut = len(groups) - (len(shelves) - shelf_index)
        cut = min(
            range(min_cut, max_cut + 1),
            key=lambda index: (abs(prefix[index] - target_copies), index),
        )
        boundaries.append(cut)
    boundaries.append(len(groups))

    planned: list[dict[str, Any]] = []
    for shelf_index, location in enumerate(shelves):
        for group in groups[boundaries[shelf_index] : boundaries[shelf_index + 1]]:
            for row in group:
                planned.append(
                    {
                        **row,
                        "collection": collection,
                        "floor_number": location.floor_number,
                        "rack_number": location.rack_number,
                        "shelf_number": location.shelf_number,
                        "location_pk": location.id,
                        "location_id": location.location_id,
                    }
                )
    return planned


def build_plan(rows: list[dict[str, Any]], locations: list[LibraryLocation]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    shelves_by_collection = _physical_shelves(locations)
    periodical_rows = [row for row in rows if _is_periodical(row)]
    general_rows = [row for row in rows if not _is_periodical(row)]
    planned = _allocate_collection(general_rows, shelves_by_collection["general"], "General Collection")
    planned += _allocate_collection(periodical_rows, shelves_by_collection["periodicals"], "Current Periodicals")
    planned.sort(key=lambda row: int(row["copy_id"]))

    copy_ids = [int(row["copy_id"]) for row in rows]
    accession_numbers = [_text(row["accession_number"]) for row in rows]
    planned_ids = [int(row["copy_id"]) for row in planned]
    planned_accessions = [_text(row["accession_number"]) for row in planned]
    location_pk_to_id = {location.id: location.location_id for location in locations}
    invalid_locations = [
        row
        for row in planned
        if row["location_pk"] not in location_pk_to_id
        or location_pk_to_id[row["location_pk"]] != row["location_id"]
        or row["floor_number"] != 0
    ]
    validation = {
        "copy_count_is_5000": len(rows) == 5000 and len(planned) == 5000,
        "all_copy_ids_included_once": len(planned_ids) == len(set(planned_ids)) and set(planned_ids) == set(copy_ids),
        "all_accessions_included_once": len(planned_accessions) == len(set(planned_accessions)) and set(planned_accessions) == set(accession_numbers),
        "all_locations_are_existing_ground_floor_shelves": not invalid_locations,
        "general_collection_uses_racks_01_to_04": all(
            row["rack_number"] <= "R-04" for row in planned if row["collection"] == "General Collection"
        ),
        "periodicals_use_racks_05_to_08": all(
            row["rack_number"] >= "R-05" for row in planned if row["collection"] == "Current Periodicals"
        ),
        "one_location_per_copy": len(planned) == len({row["copy_id"] for row in planned}),
    }
    if not all(validation.values()):
        raise ValueError(f"Allocation preview validation failed: {validation}")

    shelf_counts = Counter(
        (row["floor_number"], row["rack_number"], row["shelf_number"], row["location_id"])
        for row in planned
    )
    shelf_distribution = []
    for location in sorted(
        [loc for shelves in shelves_by_collection.values() for loc in shelves],
        key=lambda loc: (loc.rack_number, loc.shelf_number),
    ):
        key = (location.floor_number, location.rack_number, location.shelf_number, location.location_id)
        shelf_distribution.append(
            {
                "floor_number": location.floor_number,
                "rack_number": location.rack_number,
                "shelf_number": location.shelf_number,
                "location_id": location.location_id,
                "copy_count": shelf_counts[key],
            }
        )
    rack_distribution = Counter(row["rack_number"] for row in planned)
    category_distribution: dict[str, int] = dict(
        sorted(Counter(row["category"] for row in planned).items(), key=lambda pair: pair[0].casefold())
    )
    return planned, {
        "validation": validation,
        "total_copies": len(planned),
        "general_collection_copies": len(general_rows),
        "periodical_copies": len(periodical_rows),
        "periodicals_found": bool(periodical_rows),
        "shelf_distribution": shelf_distribution,
        "rack_distribution": {f"R-{rack:02d}": rack_distribution.get(f"R-{rack:02d}", 0) for rack in range(1, 9)},
        "category_distribution": category_distribution,
        "book_count": len({int(row["book_id"]) for row in rows}),
        "call_number_copy_count": sum(bool(_text(row["call_number"])) for row in rows),
    }


def _write_preview(planned: list[dict[str, Any]], report: dict[str, Any], snapshot_fingerprint: str, preview_path: Path, report_path: Path) -> None:
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    with preview_path.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, fieldnames=CSV_FIELDS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(planned)
    preview_digest = hashlib.sha256(preview_path.read_bytes()).hexdigest()
    report = {
        "allocation_type": "simulated demonstration placement; not verified real-world inventory",
        "algorithm": "category, natural call-number, title, author, edition, ISBN, and book ID order; contiguous balanced shelf partitions; copies of each book kept together",
        "periodical_detection": "category, item type, collection code, title, and subject keyword match for periodical/journal/magazine/newspaper/newsletter/serial",
        "source_snapshot_sha256": snapshot_fingerprint,
        "preview_csv_sha256": preview_digest,
        "preview_csv": str(preview_path.relative_to(PROJECT_ROOT)),
        **report,
    }
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))


def _read_and_validate_preview(preview_path: Path, report_path: Path, rows: list[dict[str, Any]], locations: list[LibraryLocation]) -> tuple[list[dict[str, str]], dict[str, Any]]:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    digest = hashlib.sha256(preview_path.read_bytes()).hexdigest()
    if digest != report.get("preview_csv_sha256"):
        raise ValueError("Preview CSV hash does not match its validation report.")
    if _metadata_fingerprint(rows) != report.get("source_snapshot_sha256"):
        raise ValueError("Book/copy metadata changed after preview generation; regenerate and validate the preview.")
    with preview_path.open(newline="", encoding="utf-8-sig") as file:
        planned = list(csv.DictReader(file))

    current_by_id = {str(row["copy_id"]): row for row in rows}
    location_by_pk = {str(location.id): location for location in locations}
    if len(planned) != 5000 or len({row["copy_id"] for row in planned}) != 5000:
        raise ValueError("Preview does not contain exactly 5,000 distinct copy IDs.")
    if set(row["copy_id"] for row in planned) != set(current_by_id):
        raise ValueError("Preview copy IDs do not match the current database copy IDs.")
    if len({row["accession_number"] for row in planned}) != 5000:
        raise ValueError("Preview contains duplicate accession numbers.")
    for row in planned:
        current = current_by_id[row["copy_id"]]
        location = location_by_pk.get(row["location_pk"])
        if location is None or location.location_id != row["location_id"]:
            raise ValueError(f"Preview contains an invalid location for copy {row['copy_id']}.")
        if row["accession_number"] != current["accession_number"] or row["book_id"] != str(current["book_id"]):
            raise ValueError(f"Preview identity mismatch for copy {row['copy_id']}.")
        if int(row["floor_number"]) != 0:
            raise ValueError(f"Preview contains a non-Ground-Floor location for copy {row['copy_id']}.")
    return planned, report


def create_preview(preview_path: Path, report_path: Path) -> None:
    with SessionLocal() as db:
        rows, locations = _load_snapshot(db)
    if len(rows) != 5000:
        raise ValueError(f"Expected 5,000 copies; database contains {len(rows)}.")
    snapshot_fingerprint = _metadata_fingerprint(rows)
    planned, report = build_plan(rows, locations)
    _write_preview(planned, report, snapshot_fingerprint, preview_path, report_path)


def apply_preview(preview_path: Path, report_path: Path) -> None:
    changed = 0
    with SessionLocal() as db:
        with db.begin():
            rows, locations = _load_snapshot(db)
            if len(rows) != 5000:
                raise ValueError(f"Expected 5,000 copies; database contains {len(rows)}.")
            planned, report = _read_and_validate_preview(preview_path, report_path, rows, locations)
            location_by_pk = {location.id: location for location in locations}
            copy_by_id = {
                copy.id: copy
                for copy in db.query(BookCopy).options(joinedload(BookCopy.location)).all()
            }
            before_fingerprint = _metadata_fingerprint(rows)
            for row in planned:
                copy = copy_by_id[int(row["copy_id"])]
                location = location_by_pk[int(row["location_pk"])]
                if copy.library_location_id != location.id:
                    copy.library_location_id = location.id
                    copy.location = location
                    changed += 1
            db.flush()
            after_rows, _ = _load_snapshot(db)
            if _metadata_fingerprint(after_rows) != before_fingerprint:
                raise ValueError("Non-location copy/book metadata changed during allocation; transaction aborted.")
            if any(copy.library_location_id is None for copy in copy_by_id.values()):
                raise ValueError("At least one copy is still unassigned; transaction aborted.")
            valid_location_ids = {location.id for location in locations if location.rack_number != "Unassigned"}
            if any(copy.library_location_id not in valid_location_ids for copy in copy_by_id.values()):
                raise ValueError("An invalid copy location was detected; transaction aborted.")
    print(json.dumps({"transaction_committed": True, "changed_copies": changed, "total_copies": 5000, "preview_sha256": report["preview_csv_sha256"]}, indent=2))


def verify_database(report_path: Path) -> None:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    with SessionLocal() as db:
        copies, locations = _load_snapshot(db)
        valid_ids = {location.id for location in locations if location.rack_number != "Unassigned"}
        location_counts = Counter(row["library_location_id"] for row in copies)
        copy_count = len(copies)
        non_null = sum(row["library_location_id"] is not None for row in copies)
        invalid = sum(row["library_location_id"] not in valid_ids for row in copies)
        duplicate_accessions = copy_count - len({row["accession_number"] for row in copies})
        metadata_fingerprint = _metadata_fingerprint(copies)
        id_to_location = {location.id: location for location in locations}
        distribution = []
        for location in sorted(
            [location for location in locations if location.rack_number != "Unassigned"],
            key=lambda loc: (loc.rack_number, loc.shelf_number),
        ):
            distribution.append(
                {
                    "rack_number": location.rack_number,
                    "shelf_number": location.shelf_number,
                    "location_id": location.location_id,
                    "copy_count": location_counts.get(location.id, 0),
                }
            )
        rack_counts = Counter()
        for location_id, count in location_counts.items():
            location = id_to_location.get(location_id)
            if location is not None:
                rack_counts[location.rack_number] += count
        checks = {
            "exactly_5000_copies": copy_count == 5000,
            "all_5000_non_null": non_null == 5000,
            "zero_invalid_or_orphaned_location_ids": invalid == 0,
            "zero_duplicate_accessions": duplicate_accessions == 0,
            "book_copy_metadata_unchanged_since_preview": metadata_fingerprint == report["source_snapshot_sha256"],
        }
        if not all(checks.values()):
            raise ValueError(f"Post-apply database verification failed: {checks}")
        print(json.dumps({"checks": checks, "copies": copy_count, "non_null_locations": non_null, "invalid_locations": invalid, "duplicate_accessions": duplicate_accessions, "rack_distribution": {f"R-{rack:02d}": rack_counts.get(f"R-{rack:02d}", 0) for rack in range(1, 9)}, "shelf_distribution": distribution}, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--preview", action="store_true", help="write a complete allocation CSV and validation report; read-only")
    action.add_argument("--apply", action="store_true", help="apply the validated preview in one MySQL transaction")
    action.add_argument("--verify", action="store_true", help="verify database assignments against the preview report")
    parser.add_argument("--preview-csv", type=Path, default=DEFAULT_PREVIEW)
    parser.add_argument("--report-json", type=Path, default=DEFAULT_REPORT)
    args = parser.parse_args()

    if args.preview:
        create_preview(args.preview_csv, args.report_json)
    elif args.apply:
        apply_preview(args.preview_csv, args.report_json)
    else:
        verify_database(args.report_json)


if __name__ == "__main__":
    main()
