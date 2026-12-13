"""Configurable borrowing rules for the Smart Library.

This model stores the policy values librarians can manage in the application,
such as loan lengths, borrowing limits, and overdue fines.
"""

from decimal import Decimal

from sqlalchemy import CheckConstraint, Integer, Numeric
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


# Define the database structure for librarian-managed borrowing policies.
class LibraryRule(Base):
    __tablename__ = "library_rules"
    __table_args__ = (
        CheckConstraint(
            "borrowing_period_days > 0",
            name="ck_library_rules_borrowing_period_positive",
        ),
        CheckConstraint(
            "max_books_per_student > 0",
            name="ck_library_rules_max_books_positive",
        ),
        CheckConstraint(
            "overdue_fine_per_day >= 0",
            name="ck_library_rules_overdue_fine_nonnegative",
        ),
        CheckConstraint(
            "max_renewals >= 0",
            name="ck_library_rules_max_renewals_nonnegative",
        ),
        CheckConstraint(
            "renewal_period_days > 0",
            name="ck_library_rules_renewal_period_positive",
        ),
    )

    # MySQL assigns an integer ID to each set of library rules.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Set how many days a student may keep a borrowed book.
    borrowing_period_days: Mapped[int] = mapped_column(Integer, nullable=False)

    # Set the maximum number of books one student may borrow at a time.
    max_books_per_student: Mapped[int] = mapped_column(Integer, nullable=False)

    # Store the daily overdue fine as a decimal amount with two decimal places.
    overdue_fine_per_day: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False
    )

    # Set how many times a student may renew a borrowed book.
    max_renewals: Mapped[int] = mapped_column(Integer, nullable=False)

    # Set the number of extra borrowing days granted by each renewal.
    renewal_period_days: Mapped[int] = mapped_column(Integer, nullable=False)
