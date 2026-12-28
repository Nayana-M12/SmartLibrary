"""Authentication and role boundary tests using an isolated SQLite database."""

import unittest

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.models.student import Student
from app.routes.auth import LoginRequest, RegisterRequest, login, register
from app.dependencies import get_current_librarian, get_current_student
from app.utils.security import hash_password


class AuthenticationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def configure_sqlite(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_public_registration_ignores_requested_privileged_role(self):
        registration = RegisterRequest(
            name="Test Student",
            email="Student@Test.Local",
            department="Computer Science",
            password="long-test-password",
            role="librarian",
        )
        student = register(registration, self.db)

        self.assertEqual(student.role, "student")
        self.assertNotEqual(student.password_hash, registration.password)
        self.assertEqual(login(LoginRequest(email=registration.email, password=registration.password), self.db)["token_type"], "bearer")

    def test_invalid_credentials_are_rejected(self):
        register(
            RegisterRequest(
                name="Test Student",
                email="student@test.local",
                department="Computer Science",
                password="long-test-password",
            ),
            self.db,
        )

        with self.assertRaises(HTTPException) as caught:
            login(LoginRequest(email="student@test.local", password="wrong-password"), self.db)
        self.assertEqual(caught.exception.status_code, 401)

    def test_role_access_restrictions_and_librarian_login(self):
        student = Student(
            name="Test Student",
            email="student@test.local",
            department="Computer Science",
            password_hash=hash_password("student-test-password"),
            role="student",
        )
        librarian = Student(
            name="Test Librarian",
            email="librarian@test.local",
            department="Circulation",
            password_hash=hash_password("librarian-test-password"),
            role="librarian",
        )
        self.db.add_all([student, librarian])
        self.db.commit()
        self.db.refresh(student)
        self.db.refresh(librarian)

        student_login = login(LoginRequest(email=student.email, password="student-test-password"), self.db)
        librarian_login = login(LoginRequest(email=librarian.email, password="librarian-test-password"), self.db)
        student_auth = get_current_student(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials=student_login["access_token"]),
            self.db,
        )
        librarian_auth = get_current_student(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials=librarian_login["access_token"]),
            self.db,
        )
        self.assertEqual(student_auth.role, "student")
        self.assertEqual(get_current_librarian(librarian_auth).role, "librarian")
        with self.assertRaises(HTTPException) as caught:
            get_current_librarian(student_auth)
        self.assertEqual(caught.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
