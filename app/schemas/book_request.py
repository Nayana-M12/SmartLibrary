from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class BookRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    book_id: int = Field(gt=0)
    book_ids: list[int] = Field(default_factory=list, max_length=50)
    note: str | None = Field(default=None, max_length=500)


class BookRequestStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["Declined", "Cancelled"]


class BookRequestBorrowerResponseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    issue_id: int = Field(gt=0)
    status: Literal["Accepted", "Declined"]
    message: str | None = Field(default=None, max_length=500)


class BookRequestBorrowerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    issue_id: int
    borrower_id: int
    borrower_name: str
    copy_id: int
    accession_number: str
    due_date: date
    response_status: str
    message: str | None
    responded_at: datetime | None


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    notification_type: str
    title: str
    message: str
    request_id: int | None
    issue_id: int | None
    created_at: datetime
    read_at: datetime | None


class BookRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_id: int
    book_ids: list[int]
    student_id: int
    student_name: str
    department: str
    book_title: str
    isbn: str | None
    request_date: date
    created_at: datetime
    updated_at: datetime
    note: str | None
    status: str
    assigned_copy_id: int | None
    assigned_borrower_id: int | None
    borrowers: list[BookRequestBorrowerResponse] = Field(default_factory=list)
