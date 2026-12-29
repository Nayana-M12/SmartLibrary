"""Import eligible accession rows and assign simulated upper-floor locations."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.utils.full_register_import import import_and_allocate_records
from app.utils.location_validation import validate_location_values
from app.utils.multi_floor_allocation import floor_for_record
from app.utils.ods_dataset import read_ods_records
from import_dataset import _normalized


SOURCE_ODS = PROJECT_ROOT / "dataset" / "All Accession Register Book Bank for CS Students.ods"
BASELINE_ODS = PROJECT_ROOT / "dataset" / "filtered_5000_valid_books.ods"
DEFAULT_REPORT = PROJECT_ROOT / "reports" / "full_register_inventory_allocation.json"
REVIEW_ACCESSIONS = frozenset({"B12330"})
EXPECTED_SOURCE_ROWS = 15_570
EXPECTED_BASELINE_COPIES = 5_000
EXPECTED_ELIGIBLE_NEW_COPIES = 10_569
EXPECTED_FLOOR_COUNTS = {0: 5_000, 1: 2_162, 2: 8_407}
LOCATION_UNIQUE_COLUMNS = {
    "floor_number",
    "rack_number",
    "shelf_number",
}


def _sha256(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def _accession_set(records: list[dict[str, str]]) -> set[str]:
    result: set[str] = set()
    for record in records:
        accession = _normalized(record["Barcode Number"])
        if not accession:
            raise ValueError("A source row has a blank accession number.")
        if accession in result:
            raise ValueError(
                f"Duplicate source accession number: "
                f"{record['Barcode Number'].strip()}."
            )
        result.add(accession)
    return result


def _load_eligible_source(
    source_path: Path,
    baseline_accessions: set[str],
) -> tuple[list[dict[str, str]], dict[str, object]]:
    review_accessions_normalized = {
        _normalized(accession) for accession in REVIEW_ACCESSIONS
    }
    source_records = read_ods_records(source_path)
    source_accessions = _accession_set(source_records)
    if len(source_records) != EXPECTED_SOURCE_ROWS:
        raise ValueError(
            f"Expected {EXPECTED_SOURCE_ROWS:,} source rows; "
            f"found {len(source_records):,}. Re-audit the source before importing."
        )

    review_rows = [
        row
        for row in source_records
        if _normalized(row["Barcode Number"]) in review_accessions_normalized
    ]
    if len(review_rows) != len(REVIEW_ACCESSIONS):
        raise ValueError(
            "The review-held accession set does not match the audited source."
        )
    if any(row["Author"].strip() for row in review_rows):
        raise ValueError(
            "B12330 no longer matches the audited missing-author condition; "
            "review the source before changing its exclusion."
        )

    eligible_source = [
        row
        for row in source_records
        if _normalized(row["Barcode Number"]) not in review_accessions_normalized
    ]
    missing_authors = [row for row in eligible_source if not row["Author"].strip()]
    if missing_authors:
        accessions = ", ".join(
            row["Barcode Number"].strip() for row in missing_authors
        )
        raise ValueError(
            f"Rows with missing authors require review and cannot be imported: {accessions}."
        )
    if not baseline_accessions.issubset(source_accessions):
        raise ValueError("The baseline ODS is not a subset of the full accession register.")
    eligible = [
        row
        for row in eligible_source
        if _normalized(row["Barcode Number"]) not in baseline_accessions
    ]
    if len(eligible) != EXPECTED_ELIGIBLE_NEW_COPIES:
        raise ValueError(
            f"Expected {EXPECTED_ELIGIBLE_NEW_COPIES:,} eligible rows; "
            f"found {len(eligible):,}."
        )

    floor_counts = Counter(floor_for_record(row) for row in eligible)
    if dict(floor_counts) != {1: 2162, 2: 8407}:
        raise ValueError(
            f"Source collection codes no longer match the audited floor plan: "
            f"{dict(floor_counts)}."
        )

    return eligible, {
        "source_row_count": len(source_records),
        "source_unique_accessions": len(source_accessions),
        "eligible_new_copy_count": len(eligible),
        "excluded_for_review": [
            {
                "accession_number": row["Barcode Number"].strip(),
                "reason": "missing author; held pending source review",
            }
            for row in review_rows
        ],
        "eligible_copy_counts_by_floor": dict(sorted(floor_counts.items())),
        "source_sha256": _sha256(source_path.read_bytes()),
    }


def _ground_assignment_fingerprint(db: Session) -> str:
    rows = (
        db.query(
            BookCopy.id,
            BookCopy.accession_number,
            BookCopy.book_id,
            BookCopy.library_location_id,
            LibraryLocation.floor_number,
            LibraryLocation.rack_number,
            LibraryLocation.shelf_number,
        )
        .join(LibraryLocation, LibraryLocation.id == BookCopy.library_location_id)
        .filter(LibraryLocation.floor_number == 0)
        .order_by(BookCopy.id)
        .all()
    )
    encoded = json.dumps(
        [list(row) for row in rows],
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    return _sha256(encoded)


def _copy_rows(db: Session) -> list[tuple[BookCopy, LibraryLocation | None]]:
    return (
        db.query(BookCopy, LibraryLocation)
        .outerjoin(
            LibraryLocation,
            LibraryLocation.id == BookCopy.library_location_id,
        )
        .order_by(BookCopy.id)
        .all()
    )


def _location_distribution(
    db: Session,
) -> tuple[dict[int, int], list[dict[str, object]], int, int]:
    copies_by_location = Counter(
        copy.library_location_id
        for copy, _location in _copy_rows(db)
        if copy.library_location_id is not None
    )
    floor_counts: Counter[int] = Counter()
    unassigned = 0
    orphaned = 0
    distribution: list[dict[str, object]] = []
    locations = db.query(LibraryLocation).order_by(
        LibraryLocation.floor_number,
        LibraryLocation.rack_number,
        LibraryLocation.shelf_number,
    ).all()
    known_ids = {location.id for location in locations}

    for copy, location in _copy_rows(db):
        if copy.library_location_id is None:
            unassigned += 1
        elif copy.library_location_id not in known_ids or location is None:
            orphaned += 1
        else:
            floor_counts[location.floor_number] += 1

    for location in locations:
        if location.rack_number == "Unassigned":
            continue
        distribution.append(
            {
                "floor_number": location.floor_number,
                "rack_number": location.rack_number,
                "shelf_number": location.shelf_number,
                "location_id": location.location_id,
                "copy_count": copies_by_location.get(location.id, 0),
            }
        )
    return dict(sorted(floor_counts.items())), distribution, unassigned, orphaned


def _assert_location_coordinate_constraint(db: Session) -> None:
    inspector = inspect(db.get_bind())
    unique_definitions = inspector.get_unique_constraints("library_locations")
    unique_definitions.extend(
        index
        for index in inspector.get_indexes("library_locations")
        if index.get("unique")
    )
    if not any(
        set(definition.get("column_names") or []) == LOCATION_UNIQUE_COLUMNS
        for definition in unique_definitions
    ):
        raise RuntimeError(
            "The unique floor/rack/shelf constraint is not installed. "
            "Apply migration 006 before importing."
        )


def _validate_database_snapshot(
    db: Session,
    eligible: list[dict[str, str]],
    baseline_accessions: set[str],
    expected_ground_fingerprint: str | None = None,
) -> dict[str, object]:
    rows = _copy_rows(db)
    accessions = [_normalized(copy.accession_number) for copy, _ in rows]
    if len(accessions) != len(set(accessions)):
        raise ValueError("The database contains duplicate normalized accession numbers.")
    if any(not accession for accession in accessions):
        raise ValueError("The database contains a blank accession number.")

    copy_set = set(accessions)
    eligible_set = _accession_set(eligible)
    if not baseline_accessions.issubset(copy_set):
        raise ValueError("One or more pre-existing Ground Floor copies are missing.")
    if copy_set - eligible_set - baseline_accessions:
        raise ValueError("The database contains accessions outside the audited source.")

    ground_accessions = {
        _normalized(copy.accession_number)
        for copy, location in rows
        if location is not None and location.floor_number == 0
    }
    if ground_accessions != baseline_accessions:
        raise ValueError("The Ground Floor accession set differs from the original 5,000.")

    floor_counts, distribution, unassigned, orphaned = _location_distribution(db)
    if unassigned or orphaned:
        raise ValueError(
            f"Copy location integrity failed: {unassigned} unassigned, "
            f"{orphaned} orphaned."
        )
    if len(rows) == EXPECTED_BASELINE_COPIES:
        if copy_set != baseline_accessions or floor_counts != {0: 5000}:
            raise ValueError(
                "The database is not at the audited 5,000-copy Ground Floor baseline."
            )
    elif len(rows) == EXPECTED_BASELINE_COPIES + EXPECTED_ELIGIBLE_NEW_COPIES:
        if copy_set != baseline_accessions | eligible_set:
            raise ValueError("The completed copy set does not reconcile with the source.")
        if floor_counts != EXPECTED_FLOOR_COUNTS:
            raise ValueError(
                f"Completed floor counts differ from the approved proposal: {floor_counts}."
            )
    else:
        raise ValueError(
            f"Unexpected database copy count {len(rows)}; expected the audited "
            "5,000-copy baseline or the complete 15,569-copy inventory."
        )

    ground_fingerprint = _ground_assignment_fingerprint(db)
    if (
        expected_ground_fingerprint is not None
        and ground_fingerprint != expected_ground_fingerprint
    ):
        raise ValueError("Ground Floor assignments changed from the saved baseline.")

    return {
        "copy_count": len(rows),
        "floor_copy_counts": floor_counts,
        "shelf_distribution": distribution,
        "unassigned_copy_count": unassigned,
        "orphaned_location_reference_count": orphaned,
        "duplicate_accession_count": len(accessions) - len(copy_set),
        "ground_assignment_sha256": ground_fingerprint,
    }


def _validate_initial_database(
    db: Session,
    baseline_accessions: set[str],
) -> dict[str, object]:
    rows = _copy_rows(db)
    if len(rows) != EXPECTED_BASELINE_COPIES:
        raise ValueError(
            f"Expected the exact 5,000-copy baseline before import; found {len(rows)}."
        )
    current_accessions = [_normalized(copy.accession_number) for copy, _ in rows]
    if len(current_accessions) != len(set(current_accessions)):
        raise ValueError("The database contains duplicate accession numbers.")
    if set(current_accessions) != baseline_accessions:
        raise ValueError(
            "Current database accessions differ from filtered_5000_valid_books.ods."
        )
    if any(
        location is None or location.floor_number != 0
        for _copy, location in rows
    ):
        raise ValueError(
            "Every pre-existing copy must retain its valid Ground Floor location."
        )
    for _copy, location in rows:
        validate_location_values(
            location.floor_number,
            location.rack_number,
            location.shelf_number,
        )
    snapshot = _validate_database_snapshot(
        db,
        [
            {"Barcode Number": accession}
            for accession in baseline_accessions
        ],
        baseline_accessions,
    )
    return snapshot


def _validate_completed_import(
    db: Session,
    eligible: list[dict[str, str]],
    baseline_accessions: set[str],
    ground_fingerprint: str,
) -> dict[str, object]:
    rows = _copy_rows(db)
    if len(rows) != EXPECTED_BASELINE_COPIES + EXPECTED_ELIGIBLE_NEW_COPIES:
        raise ValueError(
            f"Expected 15,569 copies after import; found {len(rows)}."
        )
    if any(copy.library_location_id is None or location is None for copy, location in rows):
        raise ValueError("Every copy must reference exactly one existing location.")
    for _copy, location in rows:
        validate_location_values(
            location.floor_number,
            location.rack_number,
            location.shelf_number,
        )
    snapshot = _validate_database_snapshot(
        db,
        eligible,
        baseline_accessions,
        expected_ground_fingerprint=ground_fingerprint,
    )
    if snapshot["floor_copy_counts"] != EXPECTED_FLOOR_COUNTS:
        raise ValueError("The completed floor totals do not match the approved plan.")
    upper_locations = (
        db.query(LibraryLocation)
        .filter(LibraryLocation.floor_number.in_((1, 2)))
        .all()
    )
    if len(upper_locations) != 64:
        raise ValueError(
            f"Expected exactly 64 upper-floor locations; found {len(upper_locations)}."
        )
    if db.query(LibraryLocation).count() != 97:
        raise ValueError("The completed location table must contain exactly 97 rows.")
    if db.query(Book).count() != 807 or db.query(Category).count() != 20:
        raise ValueError(
            "The completed book/category totals differ from the audited import dry run."
        )
    return snapshot


def _import_and_allocate(
    db: Session,
    eligible: list[dict[str, str]],
) -> dict[str, object]:
    imported = import_and_allocate_records(db, eligible)
    if imported["new_copy_records"] != EXPECTED_ELIGIBLE_NEW_COPIES:
        raise ValueError(
            f"Expected {EXPECTED_ELIGIBLE_NEW_COPIES:,} newly imported copies; "
            f"importer created {imported['new_copy_records']:,}."
        )
    if imported["new_book_records"] != 496:
        raise ValueError(
            "Expected 496 new book records from the audit; importer created "
            f"{imported['new_book_records']}."
        )
    return imported


def _run_transaction(
    db: Session,
    eligible: list[dict[str, str]],
    baseline_accessions: set[str],
    *,
    apply: bool,
    expected_ground_fingerprint: str | None = None,
) -> dict[str, object]:
    transaction = db.begin()
    try:
        _assert_location_coordinate_constraint(db)
        current_copy_count = db.query(BookCopy).count()
        already_complete = (
            current_copy_count
            == EXPECTED_BASELINE_COPIES + EXPECTED_ELIGIBLE_NEW_COPIES
        )
        if already_complete:
            ground_fingerprint = (
                expected_ground_fingerprint
                or _ground_assignment_fingerprint(db)
            )
            verified = _validate_completed_import(
                db,
                eligible,
                baseline_accessions,
                ground_fingerprint,
            )
            imported = {
                "new_book_records": 0,
                "new_copy_records": 0,
                "new_location_records": 0,
            }
        else:
            initial = _validate_initial_database(db, baseline_accessions)
            ground_fingerprint = str(initial["ground_assignment_sha256"])
            imported = _import_and_allocate(db, eligible)
            verified = _validate_completed_import(
                db,
                eligible,
                baseline_accessions,
                ground_fingerprint,
            )
        resulting_counts = {
            "book_record_count": db.query(Book).count(),
            "category_count": db.query(Category).count(),
            "location_count": db.query(LibraryLocation).count(),
        }
        if apply:
            transaction.commit()
        else:
            transaction.rollback()
        return {
            "transaction_committed": apply,
            "new_book_records": imported["new_book_records"],
            "new_copy_records": imported["new_copy_records"],
            "new_location_records": imported["new_location_records"],
            "before_ground_assignment_sha256": ground_fingerprint,
            "after_ground_assignment_sha256": verified["ground_assignment_sha256"],
            "already_applied": already_complete,
            **resulting_counts,
            **verified,
        }
    except Exception:
        transaction.rollback()
        raise


def _write_report(path: Path, report: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False, default=str) + "\n",
        encoding="utf-8",
    )


def _verify_applied_report(
    db: Session,
    eligible: list[dict[str, str]],
    baseline_accessions: set[str],
    report_path: Path,
    source_path: Path,
) -> dict[str, object]:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    if report.get("status") not in {"applied", "already-applied"}:
        raise ValueError("The allocation report does not record a committed import.")
    snapshot = _validate_completed_import(
        db,
        eligible,
        baseline_accessions,
        str(report["before_ground_assignment_sha256"]),
    )
    if report.get("source_sha256") != _sha256(source_path.read_bytes()):
        raise ValueError("The source ODS changed after the recorded import.")
    return {
        "status": "verified",
        "source_sha256": report["source_sha256"],
        **snapshot,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument(
        "--dry-run",
        action="store_true",
        help="run the full transaction and validation, then roll back",
    )
    action.add_argument(
        "--apply",
        action="store_true",
        help="import and allocate in one database transaction",
    )
    action.add_argument(
        "--verify",
        action="store_true",
        help="verify the committed import against its saved report",
    )
    parser.add_argument("--source-ods", type=Path, default=SOURCE_ODS)
    parser.add_argument("--report-json", type=Path, default=DEFAULT_REPORT)
    args = parser.parse_args()

    baseline_records = read_ods_records(BASELINE_ODS)
    baseline_accessions = _accession_set(baseline_records)
    if len(baseline_accessions) != EXPECTED_BASELINE_COPIES:
        raise ValueError("The filtered baseline ODS no longer contains 5,000 unique copies.")
    eligible, source_summary = _load_eligible_source(
        args.source_ods,
        baseline_accessions,
    )

    with SessionLocal() as db:
        if args.verify:
            report = _verify_applied_report(
                db,
                eligible,
                baseline_accessions,
                args.report_json,
                args.source_ods,
            )
        else:
            expected_ground_fingerprint = None
            if args.report_json.exists():
                previous_report = json.loads(
                    args.report_json.read_text(encoding="utf-8")
                )
                if previous_report.get("status") == "applied":
                    expected_ground_fingerprint = previous_report.get(
                        "before_ground_assignment_sha256"
                    )
            report = _run_transaction(
                db,
                eligible,
                baseline_accessions,
                apply=args.apply,
                expected_ground_fingerprint=expected_ground_fingerprint,
            )
            report.update(source_summary)
            report["status"] = (
                "already-applied"
                if report["already_applied"]
                else "applied"
                if args.apply
                else "dry-run"
            )
            report["allocation_type"] = (
                "simulated shelf allocation; physical placement not verified"
            )
            report["allocation_method"] = (
                "classify First Floor by AIT-CS/AIT-IS; assign remaining eligible "
                "copies to Second Floor; group copies by matched book and floor; "
                "greedily balance whole book groups over the existing shelves"
            )
            report["reviewed_accession_excluded"] = sorted(REVIEW_ACCESSIONS)
            report["baseline_accession_count"] = len(baseline_accessions)
            report["total_expected_copies"] = (
                EXPECTED_BASELINE_COPIES + EXPECTED_ELIGIBLE_NEW_COPIES
            )
            _write_report(args.report_json, report)

    print(json.dumps(report, indent=2, ensure_ascii=False, default=str))


if __name__ == "__main__":
    main()
