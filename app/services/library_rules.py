"""Default demonstration circulation settings and idempotent initialization."""

from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.library_rule import LibraryRule


DEFAULT_LIBRARY_RULES = {
    "borrowing_period_days": 14,
    "max_books_per_student": 3,
    "overdue_fine_per_day": Decimal("0.00"),
    "max_renewals": 1,
    "renewal_period_days": 14,
}


def ensure_default_library_rules(db: Session) -> LibraryRule:
    """Return the configured rules, creating the demo row if none exists.

    The fixed primary key makes concurrent first-start inserts safe: only one
    process can create the initial row, and a racing process reads that row.
    Existing librarian-managed settings are never overwritten.
    """
    current = db.query(LibraryRule).order_by(LibraryRule.id).first()
    if current is not None:
        return current

    default_row = LibraryRule(id=1, **DEFAULT_LIBRARY_RULES)
    db.add(default_row)
    try:
        db.commit()
        db.refresh(default_row)
        return default_row
    except IntegrityError:
        db.rollback()
        current = db.query(LibraryRule).order_by(LibraryRule.id).first()
        if current is not None:
            return current
        raise
