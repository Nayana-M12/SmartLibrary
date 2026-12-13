"""Book categories for the Smart Library.

This model describes a category row, such as Fiction or History. A book can
later reference a category by its unique ``id`` to group related books.
"""

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


# Define the database structure used to organize books into categories.
class Category(Base):
    __tablename__ = "categories"

    # MySQL assigns the next integer ID when a category is added.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Each category needs a name, and names must not be repeated.
    name: Mapped[str] = mapped_column(
        String(100), nullable=False, unique=True
    )