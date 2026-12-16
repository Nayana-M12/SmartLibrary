"""Student reservation requests for the Smart Library."""

from datetime import date

from sqlalchemy import CheckConstraint, Date, ForeignKey, Index, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class BookRequest(Base):
    __tablename__ = "book_requests"
    __table_args__ = (
        CheckConstraint(
            "status COLLATE utf8mb4_0900_bin IN "
            "('Pending', 'Approved', 'Rejected', 'Cancelled')",
            name="ck_book_requests_status_valid",
        ),
        Index("ix_book_requests_student_status", "student_id", "status"),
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
        String(20), nullable=False, default="Pending",
        server_default=text("'Pending'")
    )
