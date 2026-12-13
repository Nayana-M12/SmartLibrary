"""Physical book copy endpoints for the Smart Library API."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.schemas.book_copy import (
    BookCopyCreate,
    BookCopyResponse,
    BookCopyUpdate,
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
        _ensure_unique_accession_number(db, copy_data.accession_number)

        book_copy = BookCopy(
            book_id=copy_data.book_id,
            accession_number=copy_data.accession_number,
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
        return db.query(BookCopy).order_by(BookCopy.id).all()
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


@router.get("/{copy_id}", response_model=BookCopyResponse)
def get_book_copy(copy_id: int, db: Session = Depends(get_db)) -> BookCopy:
    try:
        book_copy = db.query(BookCopy).filter(BookCopy.id == copy_id).first()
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
        book_copy = db.query(BookCopy).filter(BookCopy.id == copy_id).first()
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
        book_copy.accession_number = copy_data.accession_number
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
