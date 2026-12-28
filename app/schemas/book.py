from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.book_copy import LibraryLocationSummary


class BookCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    author: str = Field(min_length=1, max_length=255)
    isbn: str | None = Field(default=None, max_length=20)
    edition: str | None = Field(default=None, max_length=50)
    category_id: int = Field(gt=0)
    library_location_id: int = Field(gt=0)

    @field_validator("title", "author")
    @classmethod
    def strip_and_validate_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field must not be empty.")
        return value


class BookResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    author: str
    isbn: str | None
    edition: str | None
    publication_year: str | None = None
    publisher: str | None = None
    publication_place: str | None = None
    pages: str | None = None
    call_number: str | None = None
    item_type: str | None = None
    price: str | None = None
    collection_code: str | None = None
    subject: str | None = None
    category_id: int
    library_location_id: int


class BookSearchResponse(BookResponse):
    total_copies: int
    available_copies: int
    issued_copies: int


class CatalogCopyLocation(BaseModel):
    id: int
    book_id: int
    accession_number: str
    status: str
    library_location_id: int | None = None
    location: LibraryLocationSummary | None = None


class CatalogBookResponse(BookResponse):
    category_name: str
    copies: list[CatalogCopyLocation]
