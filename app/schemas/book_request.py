from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class BookRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    book_id: int = Field(gt=0)
    note: str | None = Field(default=None, max_length=500)


class BookRequestStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["Approved", "Rejected"]


class BookRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    student_id: int
    student_name: str
    department: str
    book_title: str
    isbn: str | None
    request_date: date
    note: str | None
    status: str
