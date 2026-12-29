"""Physical locations where catalog books and physical copies are stored.

Books retain a catalog-level location for compatibility. Each physical copy
can also reference its own location when copies of one title are shelved apart.
"""

from sqlalchemy import Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class LibraryLocation(Base):
    # This model describes rows in the library_locations database table.
    __tablename__ = "library_locations"
    __table_args__ = (
        UniqueConstraint(
            "floor_number",
            "rack_number",
            "shelf_number",
            name="uq_library_locations_floor_rack_shelf",
        ),
    )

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
