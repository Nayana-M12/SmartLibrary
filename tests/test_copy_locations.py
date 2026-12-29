"""Isolated SQLite coverage for physical copy locations; never connects to MySQL."""

import unittest
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.routes.book_copies import (
    create_book_copy,
    list_book_copies_by_location,
    list_book_copies_for_book,
    update_book_copy,
)
from app.routes.books import list_catalog_with_copies
from app.routes.library_locations import create_library_location
from app.schemas.book_copy import (
    BookCopyCreate,
    BookCopyLocationResponse,
    BookCopyResponse,
    BookCopyUpdate,
)
from app.schemas.book import CatalogBookResponse
from app.schemas.library_location import LibraryLocationCreate
from import_dataset import DEFAULT_ODS_PATH, UNASSIGNED_LOCATION_ID, import_records


class CopyLocationTests(unittest.TestCase):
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

    def create_location(self):
        return create_library_location(
            LibraryLocationCreate(
                location_id="G-R03-S02",
                floor_number=0,
                rack_number="R-03",
                shelf_number="S-02",
            ),
            self.db,
        )

    def create_book(self, location):
        category = Category(name="Computer Science")
        self.db.add(category)
        self.db.flush()
        book = Book(
            title="Example Book",
            author="Example Author",
            category_id=category.id,
            library_location_id=location.id,
        )
        self.db.add(book)
        self.db.commit()
        self.db.refresh(book)
        return book

    def test_create_assign_search_by_location_and_fetch_by_book(self):
        location = self.create_location()
        book = self.create_book(location)
        copy = create_book_copy(
            BookCopyCreate(
                book_id=book.id,
                accession_number="ACC-001",
                library_location_id=location.id,
            ),
            self.db,
        )

        self.assertEqual(copy.library_location_id, location.id)
        self.assertEqual(copy.location.rack_number, "R-03")
        by_book = list_book_copies_for_book(book.id, self.db)
        self.assertEqual(by_book[0].location.shelf_number, "S-02")
        by_location = list_book_copies_by_location(
            floor_number=0,
            rack_number="R3",
            shelf_number="S-02",
            db=self.db,
        )
        self.assertEqual(len(by_location), 1)
        self.assertEqual(by_location[0]["book_title"], "Example Book")
        self.assertEqual(by_location[0]["location"]["shelf_number"], "S-02")
        response = BookCopyLocationResponse.model_validate(by_location[0])
        self.assertEqual(response.location.rack_number, "R-03")

    def test_catalog_endpoint_returns_categories_and_each_copy_location(self):
        location = self.create_location()
        book = self.create_book(location)
        create_book_copy(
            BookCopyCreate(
                book_id=book.id,
                accession_number="ACC-CATALOG-001",
                library_location_id=location.id,
            ),
            self.db,
        )
        create_book_copy(
            BookCopyCreate(
                book_id=book.id,
                accession_number="ACC-CATALOG-002",
            ),
            self.db,
        )

        catalog = list_catalog_with_copies(self.db)

        self.assertEqual(len(catalog), 1)
        self.assertEqual(catalog[0]["category_name"], "Computer Science")
        self.assertEqual(len(catalog[0]["copies"]), 2)
        self.assertEqual(
            catalog[0]["copies"][0]["location"]["shelf_number"], "S-02"
        )
        self.assertIsNone(catalog[0]["copies"][1]["location"])
        response = CatalogBookResponse.model_validate(catalog[0])
        self.assertEqual(response.copies[0].location.rack_number, "R-03")

    def test_updating_and_clearing_copy_location_updates_response(self):
        original_location = self.create_location()
        book = self.create_book(original_location)
        copy = create_book_copy(
            BookCopyCreate(
                book_id=book.id,
                accession_number="ACC-UPDATE-001",
                library_location_id=original_location.id,
            ),
            self.db,
        )
        second_location = create_library_location(
            LibraryLocationCreate(
                location_id="G-R03-S03",
                floor_number=0,
                rack_number="R-03",
                shelf_number="S-03",
            ),
            self.db,
        )

        updated = update_book_copy(
            copy.id,
            BookCopyUpdate(
                accession_number=copy.accession_number,
                library_location_id=second_location.id,
            ),
            self.db,
        )
        self.assertEqual(updated.library_location_id, second_location.id)
        self.assertEqual(updated.location.location_id, "G-R03-S03")

        cleared = update_book_copy(
            copy.id,
            BookCopyUpdate(
                accession_number=copy.accession_number,
                library_location_id=None,
            ),
            self.db,
        )
        self.assertIsNone(cleared.library_location_id)
        self.assertIsNone(cleared.location)

    def test_unassigned_copy_and_legacy_update_keep_location(self):
        location = self.create_location()
        book = self.create_book(location)
        unassigned = create_book_copy(
            BookCopyCreate(book_id=book.id, accession_number="ACC-002"),
            self.db,
        )
        self.assertIsNone(unassigned.library_location_id)
        self.assertIsNone(BookCopyResponse.model_validate(unassigned).location)

        assigned = create_book_copy(
            BookCopyCreate(
                book_id=book.id,
                accession_number="ACC-003",
                library_location_id=location.id,
            ),
            self.db,
        )
        update_book_copy(
            assigned.id,
            BookCopyUpdate(accession_number="ACC-003-UPDATED"),
            self.db,
        )
        self.db.refresh(assigned)
        self.assertEqual(assigned.library_location_id, location.id)

        update_book_copy(
            assigned.id,
            BookCopyUpdate(
                accession_number="ACC-003-UPDATED",
                library_location_id=None,
            ),
            self.db,
        )
        self.db.refresh(assigned)
        self.assertIsNone(assigned.library_location_id)

    def test_importer_default_provenance_unassigned_and_rerun_preservation(self):
        expected_path = (
            Path(__file__).resolve().parents[1]
            / "dataset"
            / "filtered_5000_valid_books.ods"
        )
        self.assertEqual(DEFAULT_ODS_PATH, expected_path)
        records = [
            {
                "Barcode Number": "IMP-001",
                "Title": "Alpha Systems",
                "Author": "Ada Example",
                "Edition": "1st",
                "Year": "2020",
                "Publisher": "Example Press",
                "Place": "",
                "Pages": "",
                "ISBN": "978-0000000011",
                "Callnumber": "",
                "Item Type": "Book",
                "price": "",
                "ccode": "CS",
                "Subject": "Systems",
            },
            {
                "Barcode Number": "IMP-002",
                "Title": "Alpha-Systems",
                "Author": "Ada Example",
                "Edition": "1st",
                "Year": "2020",
                "Publisher": "Example Press",
                "Place": "",
                "Pages": "",
                "ISBN": "978-0000000011",
                "Callnumber": "",
                "Item Type": "Book",
                "price": "",
                "ccode": "CS",
                "Subject": "Systems",
            },
            {
                "Barcode Number": "IMP-003",
                "Title": "Beta Systems",
                "Author": "Ada Example",
                "Edition": "1st",
                "Year": "2020",
                "Publisher": "Example Press",
                "Place": "",
                "Pages": "",
                "ISBN": "978-0000000011",
                "Callnumber": "",
                "Item Type": "Book",
                "price": "",
                "ccode": "CS",
                "Subject": "Systems",
            },
        ]
        self.assertEqual(import_records(self.db, records), (2, 3))
        copies = self.db.query(BookCopy).order_by(BookCopy.accession_number).all()
        self.assertEqual(len(copies), 3)
        unassigned = (
            self.db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == UNASSIGNED_LOCATION_ID)
            .one()
        )
        self.assertTrue(all(copy.library_location_id is None for copy in copies))
        imported_books = self.db.query(Book).all()
        self.assertTrue(
            all(book.library_location_id == unassigned.id for book in imported_books)
        )
        variant = next(copy for copy in copies if copy.accession_number == "IMP-002")
        self.assertEqual(variant.source_title, "Alpha-Systems")
        self.assertEqual(variant.source_note, "source_title_differs")

        confirmed_location = self.create_location()
        manually_assigned = next(
            copy for copy in copies if copy.accession_number == "IMP-001"
        )
        manually_assigned.library_location_id = confirmed_location.id
        self.db.commit()
        self.assertEqual(import_records(self.db, records), (0, 0))
        self.db.refresh(manually_assigned)
        self.assertEqual(manually_assigned.library_location_id, confirmed_location.id)

    def test_reject_invalid_location_assignments(self):
        invalid_locations = [
            {"location_id": "bad-floor", "floor_number": 3, "rack_number": "R-01", "shelf_number": "S-01"},
            {"location_id": "bad-rack", "floor_number": 0, "rack_number": "rack 1", "shelf_number": "S-01"},
            {"location_id": "unconfigured-rack", "floor_number": 0, "rack_number": "R-09", "shelf_number": "S-01"},
            {"location_id": "bad-shelf", "floor_number": 0, "rack_number": "R-01", "shelf_number": "S-05"},
            {"location_id": "partial-unassigned", "floor_number": 0, "rack_number": "Unassigned", "shelf_number": "S-01"},
        ]
        for data in invalid_locations:
            with self.subTest(location=data["location_id"]):
                with self.assertRaises(ValueError):
                    LibraryLocationCreate(**data)

    def test_accepts_upper_floor_locations_and_rejects_duplicate_coordinates(self):
        first_floor = LibraryLocationCreate(
            location_id="F1-R-01-S-01",
            floor_number=1,
            rack_number="R1",
            shelf_number="S1",
        )
        second_floor = LibraryLocationCreate(
            location_id="F2-R-01-S-01",
            floor_number=2,
            rack_number="R-01",
            shelf_number="S-01",
        )

        self.assertEqual(first_floor.floor_number, 1)
        self.assertEqual(first_floor.rack_number, "R-01")
        self.assertEqual(second_floor.floor_number, 2)

        self.create_location()
        self.db.add(
            LibraryLocation(
                location_id="duplicate-ground-shelf",
                floor_number=0,
                rack_number="R-03",
                shelf_number="S-02",
            )
        )
        with self.assertRaises(IntegrityError):
            self.db.commit()
        self.db.rollback()

    def test_importer_rejects_missing_author_without_fabricating_one(self):
        record = {
            "Barcode Number": "REVIEW-001",
            "Title": "Author Review Book",
            "Author": "",
            "Edition": "",
            "Year": "",
            "Publisher": "",
            "Place": "",
            "Pages": "",
            "ISBN": "",
            "Callnumber": "",
            "Item Type": "Book",
            "price": "",
            "ccode": "AIT-CS",
            "Subject": "",
        }

        with self.assertRaisesRegex(ValueError, "Author is missing"):
            import_records(self.db, [record])

        self.assertEqual(self.db.query(Book).count(), 0)
        self.assertEqual(self.db.query(BookCopy).count(), 0)


if __name__ == "__main__":
    unittest.main()
