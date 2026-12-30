"""Borrowing transactions for the Smart Library.

Each row records one student's loan of one physical book copy. Keeping each
loan as a separate row preserves the borrowing history when a copy is reused.
"""

from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


# Store the borrowing details for one student and one physical book copy.
class BookIssue(Base):
    __tablename__ = "book_issues"
    __table_args__ = (
        CheckConstraint(
            "due_date >= issue_date",
            name="ck_book_issues_due_date_order",
        ),
        CheckConstraint(
            "return_date IS NULL OR return_date >= issue_date",
            name="ck_book_issues_return_date_order",
        ),
        CheckConstraint(
            "status COLLATE utf8mb4_0900_bin IN ('Issued', 'Returned')",
            name="ck_book_issues_status_valid",
        ),
    )

    # MySQL assigns the next integer ID to each borrowing transaction.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Link this transaction to the specific physical copy being borrowed.
    book_copy_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("book_copies.id"), nullable=False
    )

    # Link to the student's integer primary key in the students table.
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("students.student_id"), nullable=False
    )

    # Record when the copy was borrowed and when it is due back.
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)

    # Persist how many times this loan has been renewed.
    renewal_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )

    # Leave this empty until the copy is returned.
    return_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)

    return_intent_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, nullable=True
    )
    return_intent_message: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True
    )

    # New borrowing transactions start with the Issued status.
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="Issued",
        server_default=text("'Issued'")
    )
