"""Book request coordination and return-confirmation workflow tests."""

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
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.models.notification import Notification
from app.models.book_request import BookRequest
from app.models.student import Student
from app.routes.book_issues import (
    issue_book_copy,
    return_book_copy,
    staff_return_book_copy,
)
from app.routes.book_requests import (
    create_book_request,
    list_book_requests,
    respond_to_book_request,
)
from app.routes.books import list_catalog_with_copies, search_books
from app.routes.notifications import list_notifications
from app.services.book_request_coordination import add_notification
from app.schemas.book_issue import BookIssueCreate, BookIssueReturnIntent
from app.schemas.book_request import (
    BookRequestBorrowerResponseCreate,
    BookRequestCreate,
)


class BookRequestCoordinationTests(unittest.TestCase):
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
        self.requester = self.make_student("requester@example.test")
        self.borrower_one = self.make_student("borrower-one@example.test")
        self.borrower_two = self.make_student("borrower-two@example.test")
        self.librarian = self.make_student("librarian@example.test", "librarian")
        category = Category(name="Computer Science")
        self.location = LibraryLocation(
            location_id="G-R-01-S-01",
            floor_number=0,
            rack_number="R-01",
            shelf_number="S-01",
        )
        self.db.add_all([category, self.location])
        self.db.flush()
        self.book = Book(
            title="Database Management Systems",
            author="Example Author",
            category_id=category.id,
            library_location_id=self.location.id,
        )
        self.db.add(self.book)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def make_student(self, email, role="student"):
        student = Student(
            name=email.split("@")[0],
            email=email,
            department="Computer Science",
            password_hash="test-hash",
            role=role,
        )
        self.db.add(student)
        self.db.flush()
        return student

    def make_issued_copy(self, accession, borrower, due_date):
        copy = BookCopy(
            book_id=self.book.id,
            accession_number=accession,
            status="Issued",
        )
        self.db.add(copy)
        self.db.flush()
        issue = BookIssue(
            book_copy_id=copy.id,
            student_id=borrower.student_id,
            issue_date=date.today() - timedelta(days=7),
            due_date=due_date,
            status="Issued",
            renewal_count=0,
        )
        self.db.add(issue)
        self.db.commit()
        return copy, issue

    def test_request_uses_active_issue_when_copy_status_is_stale(self):
        copy, _issue = self.make_issued_copy(
            "REQUEST-STALE-STATUS",
            self.borrower_one,
            date.today() + timedelta(days=3),
        )
        copy.status = "Available"
        self.db.commit()

        catalog = list_catalog_with_copies(self.db)
        self.assertEqual(catalog[0]["copies"][0]["status"], "Issued")
        search_result = search_books("Database", self.db)[0]
        self.assertEqual(search_result.available_copies, 0)
        self.assertEqual(search_result.issued_copies, 1)

        with self.assertRaises(HTTPException) as duplicate_issue:
            issue_book_copy(
                BookIssueCreate(book_copy_id=copy.id),
                self.db,
                self.borrower_two,
            )
        self.assertEqual(duplicate_issue.exception.status_code, 409)

        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )

        self.assertEqual(request.status, "Notified Borrower")
        self.assertEqual(
            self.db.query(Notification)
            .filter(
                Notification.recipient_student_id == self.borrower_one.student_id,
                Notification.notification_type == "book_request_received",
            )
            .count(),
            1,
        )

    def test_single_copy_request_accept_staff_return_and_requester_borrow(self):
        copy = BookCopy(
            book_id=self.book.id,
            accession_number="REQUEST-END-TO-END",
            status="Available",
            library_location_id=self.location.id,
        )
        self.db.add(copy)
        self.db.commit()
        issue = issue_book_copy(
            BookIssueCreate(book_copy_id=copy.id),
            self.db,
            self.borrower_one,
        )

        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )
        self.assertEqual(request.status, "Notified Borrower")
        borrower_notices = list_notifications(self.db, self.borrower_one)
        self.assertEqual(borrower_notices[0].notification_type, "book_request_received")
        self.assertIn(self.book.title, borrower_notices[0].message)

        accepted = respond_to_book_request(
            request.id,
            BookRequestBorrowerResponseCreate(
                issue_id=issue.id,
                status="Accepted",
                message="I can return it today.",
            ),
            self.db,
            self.borrower_one,
        )
        self.assertEqual(accepted.status, "Awaiting Physical Return")
        self.db.refresh(copy)
        self.assertEqual(copy.status, "Issued")
        librarian_notices = list_notifications(self.db, self.librarian)
        self.assertTrue(
            any(
                notice.notification_type == "borrower_accepted_return"
                for notice in librarian_notices
            )
        )

        staff_return_book_copy(issue.id, self.db)
        self.db.refresh(copy)
        self.assertEqual(copy.status, "Available")
        self.assertEqual(copy.library_location_id, self.location.id)
        self.assertEqual(
            list_catalog_with_copies(self.db)[0]["copies"][0]["status"],
            "Available",
        )
        available_notices = list_notifications(self.db, self.requester)
        self.assertTrue(
            any(
                notice.notification_type == "book_available_for_requester"
                for notice in available_notices
            )
        )
        self.assertEqual(
            self.db.query(BookIssue)
            .filter(BookIssue.student_id == self.requester.student_id)
            .count(),
            0,
        )

        requester_issue = issue_book_copy(
            BookIssueCreate(book_copy_id=copy.id),
            self.db,
            self.requester,
        )
        self.assertEqual(requester_issue.status, "Issued")
        self.assertEqual(
            list_book_requests(self.db, self.librarian)[0].status,
            "Fulfilled",
        )

    def test_request_notifies_borrowers_and_prioritizes_earliest_due_date(self):
        _copy_one, issue_one = self.make_issued_copy(
            "REQUEST-001", self.borrower_one, date.today() + timedelta(days=6)
        )
        _copy_two, issue_two = self.make_issued_copy(
            "REQUEST-002", self.borrower_two, date.today() + timedelta(days=2)
        )

        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )

        self.assertEqual(request.status, "Notified Borrower")
        stored_request = self.db.get(BookRequest, request.id)
        self.assertEqual(
            stored_request.assigned_borrower_id,
            self.borrower_two.student_id,
        )
        self.assertEqual(
            self.db.query(Notification)
            .filter(Notification.recipient_student_id == self.borrower_one.student_id)
            .count(),
            1,
        )
        librarian_requests = list_book_requests(self.db, self.librarian)
        self.assertEqual(
            [row.issue_id for row in librarian_requests[0].borrowers],
            [issue_two.id, issue_one.id],
        )

        own_notifications = list_notifications(self.db, self.borrower_one)
        self.assertEqual(len(own_notifications), 1)
        self.assertEqual(
            own_notifications[0].recipient_student_id,
            self.borrower_one.student_id,
        )
        add_notification(
            self.db,
            recipient_id=self.borrower_two.student_id,
            notification_type="private_test",
            title="Private",
            message="Not for another borrower.",
        )
        self.db.commit()
        self.assertEqual(len(list_notifications(self.db, self.borrower_one)), 1)

    def test_accept_return_requires_librarian_confirmation_then_requester_borrows(self):
        copy, issue = self.make_issued_copy(
            "REQUEST-003", self.borrower_one, date.today() + timedelta(days=3)
        )
        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )

        response = respond_to_book_request(
            request.id,
            BookRequestBorrowerResponseCreate(
                issue_id=issue.id,
                status="Accepted",
                message="I can return it today.",
            ),
            self.db,
            self.borrower_one,
        )
        self.assertEqual(response.status, "Awaiting Physical Return")
        self.db.refresh(copy)
        self.assertEqual(copy.status, "Issued")

        staff_return_book_copy(issue.id, self.db)
        self.db.refresh(copy)
        self.assertEqual(copy.status, "Available")
        available_request = list_book_requests(self.db, self.librarian)[0]
        self.assertEqual(available_request.status, "Available for Requester")
        self.assertEqual(available_request.assigned_copy_id, copy.id)

        issued = issue_book_copy(
            BookIssueCreate(book_copy_id=copy.id),
            self.db,
            self.requester,
        )
        self.assertEqual(issued.student_id, self.requester.student_id)
        self.assertEqual(
            list_book_requests(self.db, self.librarian)[0].status,
            "Fulfilled",
        )

    def test_declining_notifies_requester_without_returning_the_copy(self):
        copy, issue = self.make_issued_copy(
            "REQUEST-DECLINE", self.borrower_one, date.today() + timedelta(days=3)
        )
        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )

        updated = respond_to_book_request(
            request.id,
            BookRequestBorrowerResponseCreate(
                issue_id=issue.id,
                status="Declined",
                message="I need more time.",
            ),
            self.db,
            self.borrower_one,
        )

        self.db.refresh(copy)
        self.db.refresh(issue)
        self.assertEqual(updated.status, "Declined")
        self.assertEqual(copy.status, "Issued")
        self.assertEqual(issue.status, "Issued")
        requester_notifications = list_notifications(self.db, self.requester)
        self.assertEqual(
            requester_notifications[0].notification_type,
            "borrower_declined_return",
        )

    def test_requester_availability_survives_other_copy_but_revokes_when_assigned_copy_is_taken(self):
        first_copy, first_issue = self.make_issued_copy(
            "REQUEST-RACE-001",
            self.borrower_one,
            date.today() + timedelta(days=2),
        )
        second_copy, second_issue = self.make_issued_copy(
            "REQUEST-RACE-002",
            self.borrower_two,
            date.today() + timedelta(days=4),
        )
        request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )

        staff_return_book_copy(first_issue.id, self.db)
        staff_return_book_copy(second_issue.id, self.db)
        first_ready_copy_id = list_book_requests(self.db, self.librarian)[0].assigned_copy_id
        issue_book_copy(
            BookIssueCreate(book_copy_id=second_copy.id),
            self.db,
            self.borrower_two,
        )
        still_available = list_book_requests(self.db, self.librarian)[0]
        self.assertEqual(still_available.status, "Available for Requester")
        self.assertEqual(still_available.assigned_copy_id, first_ready_copy_id)

        issue_book_copy(
            BookIssueCreate(book_copy_id=first_copy.id),
            self.db,
            self.borrower_two,
        )
        no_longer_available = list_book_requests(self.db, self.librarian)[0]
        self.assertEqual(no_longer_available.status, "Notified Borrower")
        self.assertEqual(no_longer_available.assigned_copy_id, first_copy.id)
        self.assertEqual(request.id, no_longer_available.id)

    def test_multiple_returns_assign_distinct_copies_to_waiting_students(self):
        first_copy, first_issue = self.make_issued_copy(
            "REQUEST-QUEUE-001",
            self.borrower_one,
            date.today() + timedelta(days=2),
        )
        second_copy, second_issue = self.make_issued_copy(
            "REQUEST-QUEUE-002",
            self.borrower_two,
            date.today() + timedelta(days=4),
        )
        first_request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )
        second_requester = self.make_student("second-requester@example.test")
        second_request = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            second_requester,
        )

        staff_return_book_copy(first_issue.id, self.db)
        staff_return_book_copy(second_issue.id, self.db)

        requests = {
            request.id: request
            for request in list_book_requests(self.db, self.librarian)
        }
        self.assertEqual(requests[first_request.id].status, "Available for Requester")
        self.assertEqual(requests[second_request.id].status, "Available for Requester")
        self.assertEqual(
            {
                requests[first_request.id].assigned_copy_id,
                requests[second_request.id].assigned_copy_id,
            },
            {first_copy.id, second_copy.id},
        )
        self.assertEqual(
            self.db.query(Notification)
            .filter(
                Notification.notification_type == "book_available_for_requester",
                Notification.recipient_student_id.in_(
                    [self.requester.student_id, second_requester.student_id]
                ),
            )
            .count(),
            2,
        )

    def test_duplicate_active_request_and_request_while_borrowing_are_rejected(self):
        _copy, _issue = self.make_issued_copy(
            "REQUEST-004", self.borrower_one, date.today() + timedelta(days=3)
        )
        created = create_book_request(
            BookRequestCreate(book_id=self.book.id),
            self.db,
            self.requester,
        )
        notification_count = self.db.query(Notification).count()
        with self.assertRaises(HTTPException) as duplicate:
            create_book_request(
                BookRequestCreate(book_id=self.book.id),
                self.db,
                self.requester,
            )
        self.assertEqual(duplicate.exception.status_code, 409)
        self.assertEqual(self.db.query(Notification).count(), notification_count)

        with self.assertRaises(HTTPException) as borrowed:
            create_book_request(
                BookRequestCreate(book_id=self.book.id),
                self.db,
                self.borrower_one,
            )
        self.assertEqual(borrowed.exception.status_code, 409)
        self.assertEqual(
            self.db.query(BookIssue)
            .filter(BookIssue.status == "Issued")
            .count(),
            1,
        )
        self.assertEqual(created.status, "Notified Borrower")

    def test_repeated_return_intent_does_not_duplicate_librarian_notifications(self):
        copy, issue = self.make_issued_copy(
            "REQUEST-RETURN-INTENT",
            self.borrower_one,
            date.today() + timedelta(days=3),
        )
        intent = BookIssueReturnIntent(message="I can return it today.")

        return_book_copy(issue.id, intent, self.db, self.borrower_one)
        return_book_copy(issue.id, intent, self.db, self.borrower_one)

        self.db.refresh(copy)
        self.db.refresh(issue)
        self.assertEqual(copy.status, "Issued")
        self.assertEqual(issue.status, "Issued")
        self.assertEqual(
            self.db.query(Notification)
            .filter(Notification.notification_type == "return_intent_submitted")
            .count(),
            1,
        )


if __name__ == "__main__":
    unittest.main()
