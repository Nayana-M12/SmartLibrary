from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class LibraryRuleCreate(BaseModel):
    borrowing_period_days: int = Field(gt=0)
    max_books_per_student: int = Field(gt=0)
    overdue_fine_per_day: Decimal = Field(ge=0)
    max_renewals: int = Field(ge=0)
    renewal_period_days: int = Field(gt=0)


class LibraryRuleResponse(LibraryRuleCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int