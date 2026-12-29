"""SQLite-only tests for transactional upper-floor shelf allocation."""

import unittest
from collections import Counter

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.library_location import LibraryLocation
from app.utils.full_register_import import import_and_allocate_records


def source_record(accession: str, collection: str, title: str) -> dict[str, str]:
    return {
        "Barcode Number": accession,
        "Title": title,
        "Author": "Library Author",
        "Edition": "1",
        "Year": "2020",
        "Publisher": "Library Press",
        "Place": "",
        "Pages": "",
        "ISBN": "9780000000001" if collection == "AIT-CS" else "9780000000002",
        "Callnumber": "",
        "Item Type": "Book",
        "price": "",
        "ccode": collection,
        "Subject": title,
    }


class MultiFloorAllocationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def configure_sqlite(dbapi_connection, _connection_record):
            dbapi_connection.create_collation(
                "utf8mb4_0900_bin",
                lambda left, right: (left > right) - (left < right),
            )
            dbapi_connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_allocates_new_book_copy_groups_to_valid_upper_floor_shelves(self):
        records = []
        for title_number in range(32):
            for copy_number in range(2):
                cs_record = source_record(
                    f"CS-{title_number:02d}-{copy_number}",
                    "AIT-CS",
                    f"Computer Systems {title_number:02d}",
                )
                cs_record["ISBN"] = f"9780000000{title_number:03d}"
                ec_record = source_record(
                    f"EC-{title_number:02d}-{copy_number}",
                    "AIT-EC",
                    f"Circuit Analysis {title_number:02d}",
                )
                ec_record["ISBN"] = f"9790000000{title_number:03d}"
                records.extend((cs_record, ec_record))
        transaction = self.db.begin()
        result = import_and_allocate_records(
            self.db,
            records,
            expected_floor_totals={1: 64, 2: 64},
        )
        transaction.commit()

        copies = self.db.query(BookCopy).order_by(BookCopy.accession_number).all()
        self.assertEqual(result["new_book_records"], 64)
        self.assertEqual(result["new_copy_records"], 128)
        self.assertEqual(result["new_location_records"], 65)
        self.assertEqual(len(copies), 128)
        self.assertTrue(all(copy.location is not None for copy in copies))
        for floor_number, prefix in ((1, "CS-"), (2, "EC-")):
            floor_copies = [
                copy
                for copy in copies
                if copy.accession_number.startswith(prefix)
            ]
            counts_by_location = Counter(
                copy.library_location_id for copy in floor_copies
            )
            self.assertEqual(len(counts_by_location), 32)
            self.assertEqual(set(counts_by_location.values()), {2})
            copies_by_book = {}
            for copy in floor_copies:
                copies_by_book.setdefault(copy.book_id, set()).add(
                    copy.library_location_id
                )
            self.assertTrue(all(len(locations) == 1 for locations in copies_by_book.values()))
            self.assertEqual(
                {
                    self.db.get(LibraryLocation, location_id).floor_number
                    for location_id in counts_by_location
                },
                {floor_number},
            )
        self.assertEqual(self.db.query(LibraryLocation).count(), 65)
        self.assertEqual(self.db.query(Book).count(), 64)

    def test_import_and_locations_roll_back_as_one_unit(self):
        records = [
            source_record("CS-ROLLBACK-001", "AIT-CS", "Rollback Book"),
            source_record("EC-ROLLBACK-001", "AIT-EC", "Rollback Circuit"),
        ]
        transaction = self.db.begin()
        import_and_allocate_records(
            self.db,
            records,
            expected_floor_totals={1: 1, 2: 1},
        )
        transaction.rollback()

        self.assertEqual(self.db.query(BookCopy).count(), 0)
        self.assertEqual(self.db.query(Book).count(), 0)
        self.assertEqual(self.db.query(LibraryLocation).count(), 0)


if __name__ == "__main__":
    unittest.main()
