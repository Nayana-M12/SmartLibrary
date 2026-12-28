"""Book records for the Smart Library.

Each book stores its basic details and the IDs of its category and physical
library location so the database can connect those records.
"""

from typing import Optional

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


# Define the database structure used to keep track of library books.
class Book(Base):
    __tablename__ = "books"

    # MySQL assigns the next integer ID when a book is added.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Store the book's required title and author.
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    author: Mapped[str] = mapped_column(String(255), nullable=False)

    # ISBN is optional and non-unique so distinct books sharing a misprinted
    # source-register ISBN can remain separate catalog records.
    isbn: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True, index=True
    )

    # A book may not have an edition recorded.
    edition: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True
    )

    publication_year: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )
    publisher: Mapped[Optional[str]] = mapped_column(
        String(255), nullable=True
    )
    publication_place: Mapped[Optional[str]] = mapped_column(
        String(100), nullable=True
    )
    pages: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True
    )
    call_number: Mapped[Optional[str]] = mapped_column(
        String(100), nullable=True
    )
    item_type: Mapped[Optional[str]] = mapped_column(
        String(100), nullable=True
    )
    price: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )
    collection_code: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True
    )
    subject: Mapped[Optional[str]] = mapped_column(
        String(500), nullable=True
    )

    # Link this book to a category using the category's integer primary key.
    category_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("categories.id"), nullable=False
    )

    # Link to the physical location's integer ID, not its readable location_id.
    library_location_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("library_locations.id"), nullable=False
    )
