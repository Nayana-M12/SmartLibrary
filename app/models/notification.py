"""Persistent, recipient-scoped in-app notifications."""

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    recipient_student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("students.student_id"), nullable=False, index=True
    )
    request_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("book_requests.id"), nullable=True, index=True
    )
    issue_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("book_issues.id"), nullable=True, index=True
    )
    notification_type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
