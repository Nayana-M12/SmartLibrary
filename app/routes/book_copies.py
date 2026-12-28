"""Physical book copy endpoints for the Smart Library API."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import get_current_librarian
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.library_location import LibraryLocation
from app.schemas.book_copy import (
    BookCopyCreate,
    BookCopyLocationResponse,
    BookCopyResponse,
    BookCopyUpdate,
)
from app.utils.location_validation import (
    normalize_rack_number,
    normalize_shelf_number,
    validate_floor_number,
    validate_location_values,
)


router = APIRouter(prefix="/book-copies", tags=["book copies"])


def _get_book_or_404(db: Session, book_id: int) -> Book:
    book = db.query(Book).filter(Book.id == book_id).first()
    if book is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found.",
        )
    return book


def _get_location_or_404(
    db: Session, location_id: int | None
) -> LibraryLocation | None:
    if location_id is None:
        return None
    location = db.query(LibraryLocation).filter(LibraryLocation.id == location_id).first()
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library location not found.",
        )
    try:
        validate_location_values(
            location.floor_number, location.rack_number, location.shelf_number
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"The selected location is not valid: {error}",
        ) from error
    return location


def _ensure_unique_accession_number(
    db: Session,
    accession_number: str,
    *,
    exclude_copy_id: int | None = None,
) -> None:
    query = db.query(BookCopy).filter(
        BookCopy.accession_number == accession_number
    )
    if exclude_copy_id is not None:
        query = query.filter(BookCopy.id != exclude_copy_id)

    if query.first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A book copy with this accession number already exists.",
        )


@router.post(
    "/",
    response_model=BookCopyResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_librarian)],
)
def create_book_copy(
    copy_data: BookCopyCreate,
    db: Session = Depends(get_db),
) -> BookCopy:
    try:
        _get_book_or_404(db, copy_data.book_id)
        location = _get_location_or_404(db, copy_data.library_location_id)
        _ensure_unique_accession_number(db, copy_data.accession_number)

        book_copy = BookCopy(
            book_id=copy_data.book_id,
            accession_number=copy_data.accession_number,
            library_location_id=location.id if location else None,
        )
        db.add(book_copy)
        db.commit()
        db.refresh(book_copy)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A book copy with this accession number already exists or its book changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create the book copy because of a database error.",
        ) from error

    return book_copy


@router.get("/", response_model=list[BookCopyResponse])
def list_book_copies(db: Session = Depends(get_db)) -> list[BookCopy]:
    try:
        return (
            db.query(BookCopy)
            .options(joinedload(BookCopy.location))
            .order_by(BookCopy.id)
            .all()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve book copies because of a database error.",
        ) from error


@router.get("/book/{book_id}", response_model=list[BookCopyResponse])
def list_book_copies_for_book(
    book_id: int,
    db: Session = Depends(get_db),
) -> list[BookCopy]:
    try:
        _get_book_or_404(db, book_id)
        return (
            db.query(BookCopy)
            .options(joinedload(BookCopy.location))
            .filter(BookCopy.book_id == book_id)
            .order_by(BookCopy.id)
            .all()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the book copies because of a database error.",
        ) from error


@router.get("/location", response_model=list[BookCopyLocationResponse])
def list_book_copies_by_location(
    floor_number: int = Query(ge=0),
    rack_number: str | None = Query(default=None, min_length=1, max_length=50),
    shelf_number: str | None = Query(default=None, min_length=1, max_length=50),
    db: Session = Depends(get_db),
) -> list[dict[str, object]]:
    """List physical copies at a registered floor/rack/shelf location."""
    if rack_number is None and shelf_number is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide a rack_number, shelf_number, or both.",
        )

    try:
        floor_number = validate_floor_number(floor_number)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error

    query = (
        db.query(BookCopy)
        .join(Book, Book.id == BookCopy.book_id)
        .join(LibraryLocation, LibraryLocation.id == BookCopy.library_location_id)
        .options(joinedload(BookCopy.location))
        .filter(LibraryLocation.floor_number == floor_number)
    )
    try:
        if rack_number is not None:
            canonical_rack = normalize_rack_number(rack_number)
            rack_number_value = int(canonical_rack[2:])
            rack_aliases = [
                canonical_rack.upper(),
                f"R{rack_number_value:02d}",
                f"R{rack_number_value}",
            ]
            query = query.filter(
                func.upper(LibraryLocation.rack_number).in_(
                    rack_aliases
                )
            )
        if shelf_number is not None:
            canonical_shelf = normalize_shelf_number(shelf_number)
            shelf_number_value = int(canonical_shelf[2:])
            shelf_aliases = [
                canonical_shelf.upper(),
                f"S0{shelf_number_value}",
                f"S{shelf_number_value}",
            ]
            query = query.filter(
                func.upper(LibraryLocation.shelf_number).in_(
                    shelf_aliases
                )
            )
        rows = (
            query.with_entities(BookCopy, Book.title, Book.author)
            .order_by(BookCopy.id)
            .all()
        )
        results = []
        for copy, title, author in rows:
            item = BookCopyResponse.model_validate(copy).model_dump()
            item.update(book_title=title, book_author=author)
            results.append(item)
        return results
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve copies for this location because of a database error.",
        ) from error


@router.get("/{copy_id}", response_model=BookCopyResponse)
def get_book_copy(copy_id: int, db: Session = Depends(get_db)) -> BookCopy:
    try:
        book_copy = (
            db.query(BookCopy)
            .options(joinedload(BookCopy.location))
            .filter(BookCopy.id == copy_id)
            .first()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the book copy because of a database error.",
        ) from error

    if book_copy is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book copy not found.",
        )

    return book_copy


@router.put(
    "/{copy_id}",
    response_model=BookCopyResponse,
    dependencies=[Depends(get_current_librarian)],
)
def update_book_copy(
    copy_id: int,
    copy_data: BookCopyUpdate,
    db: Session = Depends(get_db),
) -> BookCopy:
    try:
        book_copy = (
            db.query(BookCopy)
            .options(joinedload(BookCopy.location))
            .filter(BookCopy.id == copy_id)
            .first()
        )
        if book_copy is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book copy not found.",
            )

        _ensure_unique_accession_number(
            db,
            copy_data.accession_number,
            exclude_copy_id=copy_id,
        )
        updates = copy_data.model_dump(exclude_unset=True)
        book_copy.accession_number = updates["accession_number"]
        if "library_location_id" in updates:
            location = _get_location_or_404(db, updates["library_location_id"])
            book_copy.library_location_id = location.id if location else None
            # Keep the already-loaded ORM relationship in sync with the FK so
            # the mutation response immediately reflects the selected shelf.
            book_copy.location = location
        db.commit()
        db.refresh(book_copy)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A book copy with this accession number already exists.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update the book copy because of a database error.",
        ) from error

    return book_copy


@router.delete(
    "/{copy_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(get_current_librarian)],
)
def delete_book_copy(copy_id: int, db: Session = Depends(get_db)) -> None:
    try:
        book_copy = db.query(BookCopy).filter(BookCopy.id == copy_id).first()
        if book_copy is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book copy not found.",
            )

        existing_issue = (
            db.query(BookIssue)
            .filter(BookIssue.book_copy_id == copy_id)
            .first()
        )
        if existing_issue is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a book copy with issue history.",
            )

        db.delete(book_copy)
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a book copy with issue history.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not delete the book copy because of a database error.",
        ) from error
