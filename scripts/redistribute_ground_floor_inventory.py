"""Back up, redistribute, and verify Ground Floor physical-copy locations."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import datetime
from pathlib import Path

from sqlalchemy import inspect
from sqlalchemy.orm import Session

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.library_location import LibraryLocation
from app.utils.ground_floor_allocation import plan_ground_floor_assignments


BACKUP_DIRECTORY = PROJECT_ROOT / "backups"
REPORT_DIRECTORY = PROJECT_ROOT / "reports"
EXPECTED_FLOOR_COUNTS = {0: 5000, 1: 2162, 2: 8407}
EXPECTED_TABLES = {
    "book_copies",
    "book_issues",
    "book_requests",
    "books",
    "categories",
    "library_locations",
    "library_rules",
    "students",
}


def _sha256_rows(rows: list[tuple[object, ...]]) -> str:
    encoded = json.dumps(
        [list(row) for row in rows],
        ensure_ascii=False,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _table_fingerprint(db: Session, model, excluded_columns: set[str] | None = None) -> str:
    excluded_columns = excluded_columns or set()
    columns = [
        column
        for column in model.__table__.columns
        if column.name not in excluded_columns
    ]
    rows = (
        db.query(*columns)
        .order_by(model.id)
        .all()
    )
    return _sha256_rows([tuple(row) for row in rows])


def _upper_floor_assignment_fingerprint(db: Session) -> str:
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
        .filter(LibraryLocation.floor_number.in_((1, 2)))
        .order_by(BookCopy.id)
        .all()
    )
    return _sha256_rows([tuple(row) for row in rows])


def _distribution(db: Session) -> tuple[dict[int, int], list[dict[str, object]]]:
    floor_counts: Counter[int] = Counter()
    shelf_counts: Counter[int] = Counter()
    locations = (
        db.query(LibraryLocation)
        .filter(LibraryLocation.floor_number.in_((0, 1, 2)))
        .order_by(
            LibraryLocation.floor_number,
            LibraryLocation.rack_number,
            LibraryLocation.shelf_number,
        )
        .all()
    )
    location_by_id = {location.id: location for location in locations}
    copies = (
        db.query(BookCopy, LibraryLocation)
        .outerjoin(
            LibraryLocation,
            LibraryLocation.id == BookCopy.library_location_id,
        )
        .order_by(BookCopy.id)
        .all()
    )
    unassigned = 0
    orphaned = 0
    accessions: set[str] = set()
    for copy, location in copies:
        accession = copy.accession_number.strip().casefold()
        if not accession or accession in accessions:
            raise ValueError("The database contains a blank or duplicate accession.")
        accessions.add(accession)
        if copy.library_location_id is None:
            unassigned += 1
        elif location is None or location.id not in location_by_id:
            orphaned += 1
        else:
            floor_counts[location.floor_number] += 1
            shelf_counts[location.id] += 1

    if unassigned or orphaned:
        raise ValueError(
            f"Location integrity failed: {unassigned} unassigned, {orphaned} orphaned."
        )

    distribution = [
        {
            "floor_number": location.floor_number,
            "rack_number": location.rack_number,
            "shelf_number": location.shelf_number,
            "location_id": location.location_id,
            "copy_count": shelf_counts[location.id],
        }
        for location in locations
        if location.rack_number != "Unassigned"
    ]
    return dict(sorted(floor_counts.items())), distribution


def _preflight(db: Session) -> dict[str, object]:
    floor_counts, distribution = _distribution(db)
    if floor_counts != EXPECTED_FLOOR_COUNTS:
        raise ValueError(f"Unexpected floor counts before redistribution: {floor_counts}.")
    ground_locations = (
        db.query(LibraryLocation)
        .filter(
            LibraryLocation.floor_number == 0,
            LibraryLocation.rack_number != "Unassigned",
        )
        .order_by(LibraryLocation.rack_number, LibraryLocation.shelf_number)
        .all()
    )
    expected_coordinates = {
        (f"R-{rack:02d}", f"S-{shelf:02d}")
        for rack in range(1, 9)
        for shelf in range(1, 5)
    }
    actual_coordinates = {
        (location.rack_number, location.shelf_number)
        for location in ground_locations
    }
    if len(ground_locations) != 32 or actual_coordinates != expected_coordinates:
        raise ValueError("All 32 valid Ground Floor shelf locations are required.")

    copies = (
        db.query(BookCopy)
        .join(LibraryLocation, LibraryLocation.id == BookCopy.library_location_id)
        .filter(LibraryLocation.floor_number == 0)
        .order_by(BookCopy.id)
        .all()
    )
    if len(copies) != EXPECTED_FLOOR_COUNTS[0]:
        raise ValueError("Ground Floor must contain exactly 5,000 copies.")

    return {
        "copy_count": sum(floor_counts.values()),
        "floor_copy_counts": floor_counts,
        "shelf_distribution": distribution,
        "copy_metadata_sha256": _table_fingerprint(
            db, BookCopy, {"library_location_id"}
        ),
        "book_metadata_sha256": _table_fingerprint(db, Book),
        "upper_floor_assignment_sha256": _upper_floor_assignment_fingerprint(db),
        "ground_copy_ids_sha256": _sha256_rows(
            [
                (copy.id, copy.accession_number, copy.book_id)
                for copy in copies
            ]
        ),
        "ground_copy_count": len(copies),
    }


def _mysql_dump_executable() -> Path:
    discovered = shutil.which("mysqldump")
    candidates = [
        Path(discovered) if discovered else None,
        Path(r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"),
    ]
    for candidate in candidates:
        if candidate is not None and candidate.is_file():
            return candidate
    raise RuntimeError("mysqldump was not found; no database changes were made.")


def _option_value(value: str) -> str:
    escaped = (
        value.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\n", "\\n")
        .replace("\r", "\\r")
        .replace("\t", "\\t")
    )
    return f'"{escaped}"'


def _take_backup(database_name: str, table_names: set[str]) -> Path:
    executable = _mysql_dump_executable()
    BACKUP_DIRECTORY.mkdir(parents=True, exist_ok=True)
    backup_path = BACKUP_DIRECTORY / (
        "smart_library_pre_ground_redistribution_"
        f"{datetime.now().strftime('%Y%m%d_%H%M%S')}.sql"
    )
    if backup_path.exists():
        raise FileExistsError(f"Refusing to overwrite backup {backup_path}.")

    settings = {
        "host": os.environ["DB_HOST"],
        "port": os.environ["DB_PORT"],
        "user": os.environ["DB_USER"],
        "password": os.environ["DB_PASSWORD"],
    }
    options_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            suffix=".cnf",
            prefix="smart-library-dump-",
            delete=False,
        ) as options_file:
            options_path = Path(options_file.name)
            options_file.write("[client]\n")
            for key, value in settings.items():
                options_file.write(f"{key}={_option_value(value)}\n")
        try:
            os.chmod(options_path, 0o600)
        except OSError:
            pass

        result = subprocess.run(
            [
                str(executable),
                f"--defaults-extra-file={options_path}",
                "--single-transaction",
                "--skip-lock-tables",
                "--hex-blob",
                "--routines",
                "--triggers",
                "--events",
                "--no-tablespaces",
                "--set-gtid-purged=OFF",
                f"--result-file={backup_path}",
                "--databases",
                database_name,
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode != 0:
            raise RuntimeError(
                f"mysqldump failed with exit code {result.returncode}: "
                f"{result.stderr.strip()}"
            )
        if not backup_path.is_file() or backup_path.stat().st_size == 0:
            raise RuntimeError("mysqldump produced no backup file.")

        dump_text = backup_path.read_text(encoding="utf-8", errors="replace")
        missing_tables = [
            table
            for table in sorted(table_names)
            if f"CREATE TABLE `{table}`" not in dump_text
        ]
        if missing_tables or "Dump completed" not in dump_text:
            raise RuntimeError(
                f"Backup validation failed; missing tables: {missing_tables}."
            )
        return backup_path
    except Exception:
        if backup_path.exists():
            backup_path.unlink()
        raise
    finally:
        if options_path is not None and options_path.exists():
            options_path.unlink()


def _validate_table_set(db: Session) -> set[str]:
    table_names = set(inspect(db.get_bind()).get_table_names())
    if table_names != EXPECTED_TABLES:
        raise ValueError(
            "Unexpected database table set; refusing to create an incomplete backup."
        )
    return table_names


def main() -> None:
    REPORT_DIRECTORY.mkdir(parents=True, exist_ok=True)
    with SessionLocal() as db:
        table_names = _validate_table_set(db)
        before = _preflight(db)
        database_name = db.get_bind().url.database
        if not database_name:
            raise RuntimeError("Database name is unavailable; no changes were made.")

    backup_path = _take_backup(database_name, table_names)
    backup_sha256 = hashlib.sha256(backup_path.read_bytes()).hexdigest()

    with SessionLocal() as db:
        transaction = db.begin()
        try:
            copies = (
                db.query(BookCopy)
                .join(LibraryLocation, LibraryLocation.id == BookCopy.library_location_id)
                .filter(LibraryLocation.floor_number == 0)
                .order_by(BookCopy.id)
                .with_for_update()
                .all()
            )
            current = _preflight(db)
            if current["ground_copy_ids_sha256"] != before["ground_copy_ids_sha256"]:
                raise ValueError("Ground Floor copy identities changed after the backup.")
            if current["copy_metadata_sha256"] != before["copy_metadata_sha256"]:
                raise ValueError("Copy metadata changed after the backup.")
            if current["book_metadata_sha256"] != before["book_metadata_sha256"]:
                raise ValueError("Book metadata changed after the backup.")
            if current["upper_floor_assignment_sha256"] != before["upper_floor_assignment_sha256"]:
                raise ValueError("Upper-floor assignments changed after the backup.")

            locations = (
                db.query(LibraryLocation)
                .filter(
                    LibraryLocation.floor_number == 0,
                    LibraryLocation.rack_number != "Unassigned",
                )
                .order_by(LibraryLocation.rack_number, LibraryLocation.shelf_number)
                .all()
            )
            assignments = plan_ground_floor_assignments(copies, locations)
            location_by_id = {location.id: location for location in locations}
            for copy in copies:
                location_id = assignments[copy.id]
                copy.library_location_id = location_id
                copy.location = location_by_id[location_id]
            db.flush()

            verified = _preflight(db)
            if verified["floor_copy_counts"] != EXPECTED_FLOOR_COUNTS:
                raise ValueError("Floor totals changed during Ground Floor allocation.")
            if verified["ground_copy_ids_sha256"] != before["ground_copy_ids_sha256"]:
                raise ValueError("Ground Floor copy IDs or book relationships changed.")
            if verified["copy_metadata_sha256"] != before["copy_metadata_sha256"]:
                raise ValueError("Copy metadata changed during Ground Floor allocation.")
            if verified["book_metadata_sha256"] != before["book_metadata_sha256"]:
                raise ValueError("Book metadata changed during Ground Floor allocation.")
            if verified["upper_floor_assignment_sha256"] != before["upper_floor_assignment_sha256"]:
                raise ValueError("Upper-floor assignments changed during allocation.")
            ground_counts = [
                item["copy_count"]
                for item in verified["shelf_distribution"]
                if item["floor_number"] == 0
            ]
            if len(ground_counts) != 32 or set(ground_counts) != {156, 157}:
                raise ValueError("Ground Floor shelf totals do not match the approved balance.")
            transaction.commit()
        except Exception:
            transaction.rollback()
            raise

    with SessionLocal() as db:
        post_commit = _preflight(db)
        ground_distribution = [
            item
            for item in post_commit["shelf_distribution"]
            if item["floor_number"] == 0
        ]
        if post_commit["ground_copy_ids_sha256"] != before["ground_copy_ids_sha256"]:
            raise ValueError("Post-commit copy identity verification failed.")
        if post_commit["upper_floor_assignment_sha256"] != before["upper_floor_assignment_sha256"]:
            raise ValueError("Post-commit upper-floor verification failed.")
        if post_commit["copy_metadata_sha256"] != before["copy_metadata_sha256"]:
            raise ValueError("Post-commit copy metadata verification failed.")
        if post_commit["book_metadata_sha256"] != before["book_metadata_sha256"]:
            raise ValueError("Post-commit book metadata verification failed.")

    report = {
        "status": "verified",
        "allocation_type": "simulated placement; physical shelf capacity unverified",
        "capacity_basis": "user-approved 156-157 copies per shelf",
        "backup_path": str(backup_path),
        "backup_sha256": backup_sha256,
        "backup_size_bytes": backup_path.stat().st_size,
        "copy_count": post_commit["copy_count"],
        "ground_floor_copy_count": post_commit["floor_copy_counts"][0],
        "first_floor_copy_count": post_commit["floor_copy_counts"][1],
        "second_floor_copy_count": post_commit["floor_copy_counts"][2],
        "floor_copy_counts": post_commit["floor_copy_counts"],
        "ground_floor_shelf_distribution": ground_distribution,
        "ground_copy_ids_sha256": post_commit["ground_copy_ids_sha256"],
        "copy_metadata_sha256": post_commit["copy_metadata_sha256"],
        "book_metadata_sha256": post_commit["book_metadata_sha256"],
        "upper_floor_assignment_sha256_unchanged": (
            post_commit["upper_floor_assignment_sha256"]
            == before["upper_floor_assignment_sha256"]
        ),
        "accession_duplicates": 0,
        "unassigned_copies": 0,
        "orphaned_location_references": 0,
    }
    report_path = REPORT_DIRECTORY / "ground_floor_redistribution_20261229.json"
    report_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False, default=str) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(report, indent=2, ensure_ascii=False, default=str))


if __name__ == "__main__":
    main()
