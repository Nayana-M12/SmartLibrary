"""Student reservation request endpoints for the Smart Library API."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian, get_current_student
from app.models.book import Book
from app.models.book_request import BookRequest
from app.models.student import Student
from app.schemas.book_request import (
    BookRequestCreate,
    BookRequestResponse,
    BookRequestStatusUpdate,
)


router = APIRouter(prefix="/book-requests", tags=["book requests"])


def _request_response(
    request: BookRequest,
    book: Book,
    student: Student,
) -> BookRequestResponse:
    return BookRequestResponse(
        id=request.id,
        book_id=request.book_id,
        student_id=request.student_id,
        student_name=student.name,
        department=student.department,
        book_title=book.title,
        isbn=book.isbn,
        request_date=request.request_date,
        note=request.note,
        status=request.status,
    )


def _get_request(db: Session, request_id: int) -> BookRequest:
    request = (
        db.query(BookRequest)
        .filter(BookRequest.id == request_id)
        .with_for_update()
        .first()
    )
    if request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book request not found.",
        )
    return request


def _lock_student(db: Session, student_id: int) -> Student:
    student = (
        db.query(Student)
        .filter(Student.student_id == student_id)
        .with_for_update()
        .first()
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return student


def _load_responses(
    db: Session,
    *,
    student_id: int | None = None,
) -> list[BookRequestResponse]:
    query = (
        db.query(BookRequest, Book, Student)
        .join(Book, Book.id == BookRequest.book_id)
        .join(Student, Student.student_id == BookRequest.student_id)
    )
    if student_id is not None:
        query = query.filter(BookRequest.student_id == student_id)
    rows = query.order_by(BookRequest.id.desc()).all()
    return [_request_response(request, book, student) for request, book, student in rows]


@router.post(
    "/",
    response_model=BookRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_book_request(
    request_data: BookRequestCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> BookRequestResponse:
    try:
        student = _lock_student(db, current_student.student_id)
        book = (
            db.query(Book)
            .filter(Book.id == request_data.book_id)
            .with_for_update()
            .first()
        )
        if book is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book not found.",
            )

        pending_request = (
            db.query(BookRequest)
            .filter(
                BookRequest.book_id == book.id,
                BookRequest.student_id == student.student_id,
                BookRequest.status == "Pending",
            )
            .first()
        )
        if pending_request is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A pending request for this book already exists.",
            )

        note = request_data.note.strip() if request_data.note else None
        request = BookRequest(
            book_id=book.id,
            student_id=student.student_id,
            request_date=date.today(),
            note=note or None,
            status="Pending",
        )
        db.add(request)
        db.commit()
        db.refresh(request)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The book request could not be saved because its data changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create the book request because of a database error.",
        ) from error

    return _request_response(request, book, student)


@router.get("/my", response_model=list[BookRequestResponse])
def list_my_book_requests(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> list[BookRequestResponse]:
    try:
        return _load_responses(db, student_id=current_student.student_id)
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve your book requests because of a database error.",
        ) from error


@router.get("/", response_model=list[BookRequestResponse])
def list_book_requests(
    db: Session = Depends(get_db),
    _current_librarian: Student = Depends(get_current_librarian),
) -> list[BookRequestResponse]:
    try:
        return _load_responses(db)
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve book requests because of a database error.",
        ) from error


@router.patch("/{request_id}/status", response_model=BookRequestResponse)
def update_book_request_status(
    request_id: int,
    status_data: BookRequestStatusUpdate,
    db: Session = Depends(get_db),
    _current_librarian: Student = Depends(get_current_librarian),
) -> BookRequestResponse:
    try:
        request = _get_request(db, request_id)
        if request.status != "Pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only pending book requests can be reviewed.",
            )
        book = db.query(Book).filter(Book.id == request.book_id).first()
        student = (
            db.query(Student)
            .filter(Student.student_id == request.student_id)
            .first()
        )
        if book is None or student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="The book or student for this request was not found.",
            )
        request.status = status_data.status
        db.commit()
        db.refresh(request)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The request status could not be updated because its state changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update the book request because of a database error.",
        ) from error

    return _request_response(request, book, student)


@router.delete("/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_book_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> None:
    try:
        request = _get_request(db, request_id)
        if request.student_id != current_student.student_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book request not found.",
            )
        if request.status != "Pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only pending book requests can be cancelled.",
            )
        request.status = "Cancelled"
        db.commit()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not cancel the book request because of a database error.",
        ) from error
