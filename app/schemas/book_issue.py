from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BookIssueCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    book_copy_id: int = Field(gt=0)


class BookIssueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    book_copy_id: int
    student_id: int
    issue_date: date
    due_date: date
    return_date: date | None
    status: str
    renewal_count: int


class BookIssueReturnResponse(BookIssueResponse):
    overdue_fine: Decimal
