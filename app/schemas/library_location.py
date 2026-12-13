from pydantic import BaseModel, ConfigDict, Field, field_validator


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
