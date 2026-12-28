"""Individual physical copies of books in the Smart Library.

Each row represents one copy of a book title, so a title can have several
copies with separate accession numbers and availability statuses.
"""

from typing import Optional

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


# Track each physical copy separately from the book title it belongs to.
class BookCopy(Base):
    __tablename__ = "book_copies"
    __table_args__ = (
        CheckConstraint(
            "status COLLATE utf8mb4_0900_bin IN ('Available', 'Issued')",
            name="ck_book_copies_status_valid",
        ),
    )

    # MySQL assigns the next integer ID when a physical copy is added.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Connect this copy to its book title using the book's integer primary key.
    book_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("books.id"), nullable=False
    )

    # A physical copy may be unassigned until staff confirm its shelf.
    library_location_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("library_locations.id"), nullable=True, index=True
    )
    location = relationship("LibraryLocation")

    # Every physical copy must have its own unique accession number.
    accession_number: Mapped[str] = mapped_column(
        String(50), nullable=False, unique=True
    )

    # New copies are marked available unless another status is supplied.
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="Available",
        server_default=text("'Available'")
    )

    # Optional verbatim source metadata preserved when a copy's accession row
    # differs from its matched parent Book record (e.g., title typos or ISBN hyphens).
    source_title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source_isbn: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    source_edition: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    source_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
