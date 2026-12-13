"""Physical locations where books are stored in the Smart Library.

Later, a book can reference a location by its unique ``location_id`` so the
backend can tell staff which floor, rack, and shelf to check.
"""

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class LibraryLocation(Base):
    # This model describes rows in the library_locations database table.
    __tablename__ = "library_locations"

    # MySQL assigns the next integer ID when a new location is added.
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # A readable identifier such as LOC001; each location must have its own.
    location_id: Mapped[str] = mapped_column(
        String(50), nullable=False, unique=True
    )

    # Keep the location's floor, rack, and shelf details required for storage.
    floor_number: Mapped[int] = mapped_column(Integer, nullable=False)
    rack_number: Mapped[str] = mapped_column(String(50), nullable=False)
    shelf_number: Mapped[str] = mapped_column(String(50), nullable=False)