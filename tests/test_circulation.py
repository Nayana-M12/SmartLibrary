"""Circulation rules, borrowing, renewals, and returns using isolated SQLite."""

import unittest
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.book_request import BookRequest
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.models.student import Student
from app.routes.book_issues import (
    issue_book_copy,
    renew_book_issue,
    staff_return_book_copy,
)
from app.schemas.book_issue import BookIssueCreate
from app.schemas.library_rule import LibraryRuleCreate
from app.services.library_rules import ensure_default_library_rules


class CirculationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def configure_sqlite(connection, _record):
            connection.create_collation(
                "utf8mb4_0900_bin",
                lambda left, right: (left > right) - (left < right),
            )
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.rules = ensure_default_library_rules(self.db)
        self.student = self.make_student("student@example.test")
        self.other_student = self.make_student("other@example.test")
        self.category = Category(name="Computer Science")
        self.location = LibraryLocation(
            location_id="G-R-01-S-01",
            floor_number=0,
            rack_number="R-01",
            shelf_number="S-01",
        )
        self.db.add_all([self.category, self.location])
        self.db.flush()
        self.book = Book(
            title="Example Systems",
            author="Example Author",
            category_id=self.category.id,
            library_location_id=self.location.id,
        )
        self.db.add(self.book)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def make_student(self, email):
        student = Student(
            name=email.split("@")[0],
            email=email,
            department="Computer Science",
            password_hash="test-hash",
            role="student",
        )
        self.db.add(student)
        self.db.flush()
        return student

    def make_copy(self, accession):
        copy = BookCopy(
            book_id=self.book.id,
            accession_number=accession,
            status="Available",
        )
        self.db.add(copy)
        self.db.commit()
        self.db.refresh(copy)
        return copy

    def borrow(self, copy, student=None):
        return issue_book_copy(
            BookIssueCreate(book_copy_id=copy.id),
            self.db,
            student or self.student,
        )

    def test_defaults_are_demonstration_values_and_seed_is_idempotent(self):
        self.assertEqual(self.rules.max_books_per_student, 3)
        self.assertEqual(self.rules.borrowing_period_days, 14)
        self.assertEqual(self.rules.max_renewals, 1)
        self.assertEqual(self.rules.renewal_period_days, 14)
        self.assertEqual(str(self.rules.overdue_fine_per_day), "0.00")
        self.assertEqual(ensure_default_library_rules(self.db).id, self.rules.id)
        self.assertEqual(self.db.query(type(self.rules)).count(), 1)
        with self.assertRaises(ValueError):
            LibraryRuleCreate(overdue_fine_per_day="1.00")

    def test_borrow_sets_issue_status_and_14_day_due_date(self):
        copy = self.make_copy("CIRC-001")
        issue = self.borrow(copy)
        self.db.refresh(copy)
        self.assertEqual(issue.issue_date, date.today())
        self.assertEqual(issue.due_date, date.today() + timedelta(days=14))
        self.assertEqual(issue.status, "Issued")
        self.assertEqual(copy.status, "Issued")

    def test_student_cannot_exceed_three_active_loans(self):
        for number in range(3):
            self.borrow(self.make_copy(f"LIMIT-{number}"))
        with self.assertRaises(HTTPException) as caught:
            self.borrow(self.make_copy("LIMIT-FOUR"))
        self.assertEqual(caught.exception.status_code, 409)
        self.assertIn("maximum", caught.exception.detail)

    def test_unavailable_copy_is_rejected(self):
        copy = self.make_copy("UNAVAILABLE-001")
        copy.status = "Issued"
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            self.borrow(copy)
        self.assertEqual(caught.exception.status_code, 409)

    def test_same_physical_copy_cannot_be_issued_twice(self):
        copy = self.make_copy("DUPLICATE-001")
        self.borrow(copy)
        with self.assertRaises(HTTPException) as caught:
            self.borrow(copy, self.other_student)
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(
            self.db.query(BookIssue)
            .filter(BookIssue.book_copy_id == copy.id, BookIssue.status == "Issued")
            .count(),
            1,
        )

    def test_librarian_return_releases_copy(self):
        copy = self.make_copy("RETURN-001")
        issue = self.borrow(copy)
        returned = staff_return_book_copy(issue.id, self.db)
        self.db.refresh(copy)
        self.assertEqual(returned.status, "Returned")
        self.assertEqual(returned.return_date, date.today())
        self.assertEqual(str(returned.overdue_fine), "0.00")
        self.assertEqual(copy.status, "Available")

    def test_renewal_works_once_and_is_blocked_by_pending_request(self):
        copy = self.make_copy("RENEW-001")
        issue = self.borrow(copy)
        request = BookRequest(
            book_id=self.book.id,
            student_id=self.other_student.student_id,
            request_date=date.today(),
            status="Pending",
        )
        self.db.add(request)
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            renew_book_issue(issue.id, self.db, self.student)
        self.assertEqual(caught.exception.status_code, 409)

        request.status = "Rejected"
        self.db.commit()
        renewed = renew_book_issue(issue.id, self.db, self.student)
        self.assertEqual(renewed.renewal_count, 1)
        self.assertEqual(date.today() + timedelta(days=28), renewed.due_date)
        with self.assertRaises(HTTPException) as caught:
            renew_book_issue(issue.id, self.db, self.student)
        self.assertEqual(caught.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
