"""Book catalog endpoints for the Smart Library API."""

import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import and_, case, func, or_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.category import Category
from app.models.library_location import LibraryLocation
from app.schemas.book import (
    BookCreate,
    BookResponse,
    BookSearchResponse,
    CatalogBookResponse,
)
from app.utils.qr_generator import (
    build_location_page_url,
    generate_qr_code,
)


router = APIRouter(prefix="/books", tags=["books"])


def _validate_references(
    db: Session,
    category_id: int,
    library_location_id: int,
) -> None:
    category = db.query(Category).filter(Category.id == category_id).first()
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )

    location = (
        db.query(LibraryLocation)
        .filter(LibraryLocation.id == library_location_id)
        .first()
    )
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library location not found.",
        )


def _canonical_isbn(isbn: str | None) -> str:
    return re.sub(r"[\s\-]+", "", isbn or "").upper()


def _normalized_text(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


def _ensure_unique_book_record(
    db: Session,
    *,
    title: str,
    author: str,
    isbn: str | None,
    edition: str | None,
    exclude_book_id: int | None = None,
) -> None:
    """Allow distinct books sharing a source ISBN; block exact duplicate entries."""
    query = db.query(Book)
    if exclude_book_id is not None:
        query = query.filter(Book.id != exclude_book_id)

    target = (
        _canonical_isbn(isbn),
        _normalized_text(title),
        _normalized_text(author),
        _normalized_text(edition),
    )
    for existing in query.all():
        candidate = (
            _canonical_isbn(existing.isbn),
            _normalized_text(existing.title),
            _normalized_text(existing.author),
            _normalized_text(existing.edition),
        )
        if candidate == target:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An identical book record (title, author, edition, and ISBN) already exists.",
            )


@router.post(
    "/",
    response_model=BookResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_librarian)],
)
def create_book(
    book_data: BookCreate,
    db: Session = Depends(get_db),
) -> Book:
    try:
        _validate_references(
            db, book_data.category_id, book_data.library_location_id
        )
        _ensure_unique_book_record(
            db,
            title=book_data.title,
            author=book_data.author,
            isbn=book_data.isbn,
            edition=book_data.edition,
        )

        book = Book(**book_data.model_dump())
        db.add(book)
        db.commit()
        db.refresh(book)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Could not create the book because a referenced record changed or conflicts.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create the book because of a database error.",
        ) from error

    return book


@router.get("/", response_model=list[BookResponse])
def list_books(db: Session = Depends(get_db)) -> list[Book]:
    try:
        return db.query(Book).order_by(Book.id).all()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve books because of a database error.",
        ) from error


@router.get("/search", response_model=list[BookSearchResponse])
def search_books(
    q: str = Query(min_length=1),
    db: Session = Depends(get_db),
) -> list[BookSearchResponse]:
    search_term = q.strip()
    if not search_term:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Search query must not be empty.",
        )

    pattern = f"%{search_term}%"
    try:
        active_issue_for_copy = (
            db.query(BookIssue.id)
            .filter(
                BookIssue.book_copy_id == BookCopy.id,
                BookIssue.status == "Issued",
            )
            .exists()
        )
        copy_counts = (
            db.query(
                BookCopy.book_id.label("book_id"),
                func.count(BookCopy.id).label("total_copies"),
                func.sum(
                    case(
                        (
                            and_(
                                BookCopy.status == "Available",
                                ~active_issue_for_copy,
                            ),
                            1,
                        ),
                        else_=0,
                    )
                ).label("available_copies"),
                func.sum(
                    case(
                        (
                            or_(
                                BookCopy.status == "Issued",
                                active_issue_for_copy,
                            ),
                            1,
                        ),
                        else_=0,
                    )
                ).label("issued_copies"),
            )
            .group_by(BookCopy.book_id)
            .subquery()
        )
        rows = (
            db.query(
                Book,
                func.coalesce(copy_counts.c.total_copies, 0).label("total_copies"),
                func.coalesce(
                    copy_counts.c.available_copies, 0
                ).label("available_copies"),
                func.coalesce(
                    copy_counts.c.issued_copies, 0
                ).label("issued_copies"),
            )
            .outerjoin(copy_counts, Book.id == copy_counts.c.book_id)
            .filter(
                or_(
                    Book.title.ilike(pattern),
                    Book.author.ilike(pattern),
                    Book.isbn.ilike(pattern),
                    Book.subject.ilike(pattern),
                )
            )
            .order_by(Book.id)
            .all()
        )
        return [
            BookSearchResponse(
                **BookResponse.model_validate(book).model_dump(),
                total_copies=total_copies,
                available_copies=available_copies,
                issued_copies=issued_copies,
            )
            for book, total_copies, available_copies, issued_copies in rows
        ]
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not search books because of a database error.",
        ) from error


@router.get("/catalog", response_model=list[CatalogBookResponse])
def list_catalog_with_copies(db: Session = Depends(get_db)) -> list[dict[str, object]]:
    """Return the student catalog and copy/location data in two bounded queries.

    This avoids making the browser wait on separate book and 5,000-copy
    requests, and avoids per-book queries while keeping every copy available
    for grouped search cards and copy-level actions.
    """
    try:
        books = (
            db.query(Book, Category.name)
            .join(Category, Category.id == Book.category_id)
            .order_by(Book.id)
            .all()
        )
        active_issue_copy_ids = (
            db.query(BookIssue.book_copy_id.label("copy_id"))
            .filter(BookIssue.status == "Issued")
            .distinct()
            .subquery()
        )
        copies = (
            db.query(
                BookCopy,
                LibraryLocation,
                active_issue_copy_ids.c.copy_id,
            )
            .outerjoin(
                LibraryLocation,
                LibraryLocation.id == BookCopy.library_location_id,
            )
            .outerjoin(
                active_issue_copy_ids,
                active_issue_copy_ids.c.copy_id == BookCopy.id,
            )
            .order_by(BookCopy.id)
            .all()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the catalog and physical copies because of a database error.",
        ) from error

    copies_by_book: dict[int, list[dict[str, object]]] = {}
    for copy, location, active_issue_copy_id in copies:
        copy_payload: dict[str, object] = {
            "id": copy.id,
            "book_id": copy.book_id,
            "accession_number": copy.accession_number,
            "status": "Issued" if active_issue_copy_id is not None else copy.status,
            "library_location_id": copy.library_location_id,
            "location": (
                {
                    "location_id": location.location_id,
                    "floor_number": location.floor_number,
                    "rack_number": location.rack_number,
                    "shelf_number": location.shelf_number,
                }
                if location is not None
                else None
            ),
        }
        copies_by_book.setdefault(copy.book_id, []).append(copy_payload)

    return [
        {
            **BookResponse.model_validate(book).model_dump(),
            "category_name": category_name,
            "copies": copies_by_book.get(book.id, []),
        }
        for book, category_name in books
    ]


@router.get("/{book_id}", response_model=BookResponse)
def get_book(book_id: int, db: Session = Depends(get_db)) -> Book:
    try:
        book = db.query(Book).filter(Book.id == book_id).first()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the book because of a database error.",
        ) from error

    if book is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book not found.",
        )

    return book


@router.get("/{book_id}/qr")
def get_book_location_qr(
    book_id: int,
    db: Session = Depends(get_db),
) -> Response:
    try:
        book = db.query(Book).filter(Book.id == book_id).first()
        if book is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book not found.",
            )

        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.id == book.library_location_id)
            .first()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the book location because of a database error.",
        ) from error

    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The book's library location was not found.",
        )

    try:
        location_url = build_location_page_url(location.location_id)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(error),
        ) from error

    image_bytes = generate_qr_code(location_url)
    return Response(content=image_bytes, media_type="image/png")


@router.put(
    "/{book_id}",
    response_model=BookResponse,
    dependencies=[Depends(get_current_librarian)],
)
def update_book(
    book_id: int,
    book_data: BookCreate,
    db: Session = Depends(get_db),
) -> Book:
    try:
        book = db.query(Book).filter(Book.id == book_id).first()
        if book is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book not found.",
            )

        _validate_references(
            db, book_data.category_id, book_data.library_location_id
        )
        _ensure_unique_book_record(
            db,
            title=book_data.title,
            author=book_data.author,
            isbn=book_data.isbn,
            edition=book_data.edition,
            exclude_book_id=book_id,
        )

        for field, value in book_data.model_dump().items():
            setattr(book, field, value)

        db.commit()
        db.refresh(book)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Could not update the book because a referenced record changed or conflicts.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update the book because of a database error.",
        ) from error

    return book


@router.delete(
    "/{book_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(get_current_librarian)],
)
def delete_book(book_id: int, db: Session = Depends(get_db)) -> None:
    try:
        book = db.query(Book).filter(Book.id == book_id).first()
        if book is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book not found.",
            )

        existing_copy = (
            db.query(BookCopy).filter(BookCopy.book_id == book_id).first()
        )
        if existing_copy is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a book that has copies or issue history.",
            )

        existing_issue = (
            db.query(BookIssue)
            .join(BookCopy, BookIssue.book_copy_id == BookCopy.id)
            .filter(BookCopy.book_id == book_id)
            .first()
        )
        if existing_issue is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a book that has copies or issue history.",
            )

        db.delete(book)
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a book that has copies or issue history.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not delete the book because of a database error.",
        ) from error
