"""Library borrowing rules endpoints for the Smart Library API."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian
from app.models.library_rule import LibraryRule
from app.schemas.library_rule import LibraryRuleCreate, LibraryRuleResponse


router = APIRouter(prefix="/library-rules", tags=["library rules"])


@router.get("/", response_model=LibraryRuleResponse)
def get_library_rules(db: Session = Depends(get_db)) -> LibraryRule:
    try:
        library_rules = db.query(LibraryRule).first()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve library rules because of a database error.",
        ) from error

    if library_rules is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library rules have not been configured.",
        )

    return library_rules


@router.post(
    "/",
    response_model=LibraryRuleResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_librarian)],
)
def create_library_rules(
    rules_data: LibraryRuleCreate,
    db: Session = Depends(get_db),
) -> LibraryRule:
    try:
        existing_rules = db.query(LibraryRule).first()
        if existing_rules is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Library rules have already been configured.",
            )

        library_rules = LibraryRule(**rules_data.model_dump())
        db.add(library_rules)
        db.commit()
        db.refresh(library_rules)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Library rules have already been configured.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create library rules because of a database error.",
        ) from error

    return library_rules


@router.put(
    "/",
    response_model=LibraryRuleResponse,
    dependencies=[Depends(get_current_librarian)],
)
def update_library_rules(
    rules_data: LibraryRuleCreate,
    db: Session = Depends(get_db),
) -> LibraryRule:
    try:
        library_rules = db.query(LibraryRule).first()
        if library_rules is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Library rules have not been configured.",
            )

        for field, value in rules_data.model_dump().items():
            setattr(library_rules, field, value)

        db.commit()
        db.refresh(library_rules)
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update library rules because of a database error.",
        ) from error

    return library_rules
