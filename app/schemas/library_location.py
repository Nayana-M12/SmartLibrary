from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils.location_validation import (
    normalize_rack_number,
    normalize_shelf_number,
    validate_floor_number,
)


class LibraryLocationCreate(BaseModel):
    location_id: str = Field(min_length=1, max_length=50)
    floor_number: int = Field(ge=0)
    rack_number: str = Field(min_length=1, max_length=50)
    shelf_number: str = Field(min_length=1, max_length=50)

    @field_validator("location_id", "rack_number", "shelf_number")
    @classmethod
    def strip_and_validate_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field must not be empty.")
        return value

    @field_validator("floor_number")
    @classmethod
    def validate_floor(cls, value: int) -> int:
        return validate_floor_number(value)

    @field_validator("rack_number")
    @classmethod
    def validate_rack(cls, value: str) -> str:
        if value.strip().casefold() == "unassigned":
            return "Unassigned"
        return normalize_rack_number(value)

    @field_validator("shelf_number")
    @classmethod
    def validate_shelf(cls, value: str) -> str:
        if value.strip().casefold() == "unassigned":
            return "Unassigned"
        return normalize_shelf_number(value)

    @model_validator(mode="after")
    def validate_unassigned_pair(self):
        if (self.rack_number == "Unassigned") != (self.shelf_number == "Unassigned"):
            raise ValueError("Rack and shelf must both be Unassigned or both be assigned.")
        return self


class LibraryLocationUpdate(BaseModel):
    floor_number: int = Field(ge=0)
    rack_number: str = Field(min_length=1, max_length=50)
    shelf_number: str = Field(min_length=1, max_length=50)

    @field_validator("rack_number", "shelf_number")
    @classmethod
    def strip_and_validate_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field must not be empty.")
        return value

    @field_validator("floor_number")
    @classmethod
    def validate_floor(cls, value: int) -> int:
        return validate_floor_number(value)

    @field_validator("rack_number")
    @classmethod
    def validate_rack(cls, value: str) -> str:
        if value.strip().casefold() == "unassigned":
            return "Unassigned"
        return normalize_rack_number(value)

    @field_validator("shelf_number")
    @classmethod
    def validate_shelf(cls, value: str) -> str:
        if value.strip().casefold() == "unassigned":
            return "Unassigned"
        return normalize_shelf_number(value)

    @model_validator(mode="after")
    def validate_unassigned_pair(self):
        if (self.rack_number == "Unassigned") != (self.shelf_number == "Unassigned"):
            raise ValueError("Rack and shelf must both be Unassigned or both be assigned.")
        return self


class LibraryLocationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    location_id: str
    floor_number: int
    rack_number: str
    shelf_number: str


class LibraryLocationMapResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    location_id: str
    floor_number: int
    rack_number: str
    shelf_number: str
