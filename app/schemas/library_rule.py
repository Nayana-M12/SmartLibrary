from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class LibraryRuleCreate(BaseModel):
    borrowing_period_days: int = Field(default=14, gt=0)
    max_books_per_student: int = Field(default=3, gt=0)
    overdue_fine_per_day: Decimal = Field(
        default=Decimal("0.00"), ge=0, le=Decimal("0.00")
    )
    max_renewals: int = Field(default=1, ge=0)
    renewal_period_days: int = Field(default=14, gt=0)


class LibraryRuleResponse(LibraryRuleCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
