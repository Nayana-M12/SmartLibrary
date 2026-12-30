"""Student book requests and their borrower responses."""

from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class BookRequest(Base):
    __tablename__ = "book_requests"
    __table_args__ = (
        CheckConstraint(
            "status COLLATE utf8mb4_0900_bin IN "
            "('Pending', 'Notified Borrower', 'Accepted Return', "
            "'Declined', 'Rejected', 'Approved', 'Awaiting Physical Return', "
            "'Available for Requester', 'Fulfilled', 'Cancelled', 'Expired')",
            name="ck_book_requests_status_valid",
        ),
        Index("ix_book_requests_student_status", "student_id", "status"),
        Index("ix_book_requests_book_status_created", "book_id", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("books.id"), nullable=False
    )
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("students.student_id"), nullable=False
    )
    request_date: Mapped[date] = mapped_column(Date, nullable=False)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="Pending",
        server_default=text("'Pending'")
    )
    assigned_copy_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("book_copies.id"), nullable=True
    )
    assigned_borrower_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("students.student_id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )


class BookRequestBook(Base):
    __tablename__ = "book_request_books"
    __table_args__ = (
        Index("ix_book_request_books_book_id", "book_id"),
    )

    request_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("book_requests.id"), primary_key=True
    )
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("books.id"), primary_key=True
    )


class BookRequestBorrowerResponse(Base):
    __tablename__ = "book_request_borrower_responses"
    __table_args__ = (
        UniqueConstraint(
            "request_id",
            "issue_id",
            name="uq_request_borrower_response_issue",
        ),
        CheckConstraint(
            "response_status COLLATE utf8mb4_0900_bin IN "
            "('Pending', 'Accepted', 'Declined', 'Returned')",
            name="ck_book_request_borrower_response_status_valid",
        ),
        Index(
            "ix_request_borrower_responses_issue_status",
            "issue_id",
            "response_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    request_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("book_requests.id"), nullable=False
    )
    issue_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("book_issues.id"), nullable=False
    )
    response_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="Pending",
        server_default=text("'Pending'")
    )
    message: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
