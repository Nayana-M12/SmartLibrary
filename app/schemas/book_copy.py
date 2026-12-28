from pydantic import BaseModel, ConfigDict, Field, field_validator


class BookCopyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    book_id: int = Field(gt=0)
    accession_number: str = Field(min_length=1, max_length=50)
    library_location_id: int | None = Field(default=None, gt=0)

    @field_validator("accession_number")
    @classmethod
    def strip_and_validate_accession_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Accession number must not be empty.")
        return value


class BookCopyUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    accession_number: str = Field(min_length=1, max_length=50)
    library_location_id: int | None = Field(default=None, gt=0)

    @field_validator("accession_number")
    @classmethod
    def strip_and_validate_accession_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Accession number must not be empty.")
        return value


class LibraryLocationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    location_id: str
    floor_number: int
    rack_number: str
    shelf_number: str


class BookCopyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    accession_number: str
    status: str
    library_location_id: int | None = None
    location: LibraryLocationSummary | None = None
    source_title: str | None = None
    source_isbn: str | None = None
    source_edition: str | None = None
    source_note: str | None = None


class BookCopyLocationResponse(BookCopyResponse):
    book_title: str
    book_author: str
