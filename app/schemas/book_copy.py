from pydantic import BaseModel, ConfigDict, Field, field_validator


class BookCopyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    book_id: int = Field(gt=0)
    accession_number: str = Field(min_length=1, max_length=50)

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

    @field_validator("accession_number")
    @classmethod
    def strip_and_validate_accession_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Accession number must not be empty.")
        return value


class BookCopyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    accession_number: str
    status: str
