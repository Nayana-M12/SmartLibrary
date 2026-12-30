"""Student book-request coordination endpoints."""

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian, get_current_student
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.book_request import (
    BookRequest,
    BookRequestBook,
    BookRequestBorrowerResponse as BorrowerResponseRecord,
)
from app.models.student import Student
from app.schemas.book_request import (
    BookRequestBorrowerResponse as BorrowerResponseSchema,
    BookRequestBorrowerResponseCreate,
    BookRequestCreate,
    BookRequestResponse,
    BookRequestStatusUpdate,
)
from app.services.book_request_coordination import (
    ACTIVE_REQUEST_STATUSES,
    active_issues_for_book,
    add_borrower_response,
    add_notification,
    notify_current_borrowers,
    notify_librarians,
    request_book_ids,
)


router = APIRouter(prefix="/book-requests", tags=["book requests"])


def _identity_text(value: str | None) -> str:
    return " ".join((value or "").split()).casefold()


def _book_identity(book: Book) -> tuple[str, ...]:
    title = _identity_text(book.title)
    author = _identity_text(book.author)
    edition = _identity_text(book.edition)
    publisher = _identity_text(book.publisher)
    year = _identity_text(book.publication_year)
    place = _identity_text(book.publication_place)
    pages = _identity_text(book.pages)
    identity = (title, author, edition, publisher, year, place, pages)
    if not (title and author and edition and publisher and year):
        isbn = "".join(character for character in (book.isbn or "").upper() if character.isalnum())
        identity += (isbn,)
    if not title or not author:
        identity += (f"record:{book.id}",)
    return identity


def _borrower_responses(
    db: Session,
    request: BookRequest,
) -> list[BorrowerResponseSchema]:
    records = (
        db.query(BorrowerResponseRecord, BookIssue, BookCopy, Student)
        .join(BookIssue, BookIssue.id == BorrowerResponseRecord.issue_id)
        .join(BookCopy, BookCopy.id == BookIssue.book_copy_id)
        .join(Student, Student.student_id == BookIssue.student_id)
        .filter(BorrowerResponseRecord.request_id == request.id)
        .order_by(BookIssue.due_date.asc(), BookIssue.id.asc())
        .all()
    )
    return [
        BorrowerResponseSchema(
            issue_id=issue.id,
            borrower_id=borrower.student_id,
            borrower_name=borrower.name,
            copy_id=copy.id,
            accession_number=copy.accession_number,
            due_date=issue.due_date,
            response_status=response.response_status,
            message=response.message,
            responded_at=response.responded_at,
        )
        for response, issue, copy, borrower in records
    ]


def _request_response(
    db: Session,
    request: BookRequest,
    book: Book,
    student: Student,
    *,
    include_borrowers: bool,
) -> BookRequestResponse:
    borrowers = _borrower_responses(db, request) if include_borrowers else []
    if include_borrowers and not borrowers and request.status in ACTIVE_REQUEST_STATUSES:
        # Older pending requests may predate borrower-response rows.
        issues = active_issues_for_book(db, book.id)
        for issue in issues:
            copy = db.query(BookCopy).filter(
                BookCopy.id == issue.book_copy_id
            ).first()
            borrower = db.query(Student).filter(
                Student.student_id == issue.student_id
            ).first()
            if copy and borrower:
                borrowers.append(
                    BorrowerResponseSchema(
                        issue_id=issue.id,
                        borrower_id=borrower.student_id,
                        borrower_name=borrower.name,
                        copy_id=copy.id,
                        accession_number=copy.accession_number,
                        due_date=issue.due_date,
                        response_status="Pending",
                        message=None,
                        responded_at=None,
                    )
                )
        borrowers.sort(key=lambda item: (item.due_date, item.issue_id))

    return BookRequestResponse(
        id=request.id,
        book_id=request.book_id,
        book_ids=request_book_ids(db, request),
        student_id=request.student_id,
        student_name=student.name,
        department=student.department,
        book_title=book.title,
        isbn=book.isbn,
        request_date=request.request_date,
        created_at=request.created_at,
        updated_at=request.updated_at,
        note=request.note,
        status=request.status,
        assigned_copy_id=request.assigned_copy_id,
        assigned_borrower_id=(
            request.assigned_borrower_id if include_borrowers else None
        ),
        borrowers=borrowers,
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


def _get_request_context(
    db: Session,
    request: BookRequest,
) -> tuple[Book, Student]:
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
    return book, student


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
    rows = query.order_by(BookRequest.created_at.desc(), BookRequest.id.desc()).all()
    responses = [
        _request_response(
            db,
            request,
            book,
            student,
            include_borrowers=student_id is None,
        )
        for request, book, student in rows
    ]
    if student_id is None:
        responses.sort(
            key=lambda response: (
                not bool(response.borrowers),
                response.borrowers[0].due_date if response.borrowers else date.max,
                response.created_at or datetime.max,
            )
        )
    return responses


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
        student = (
            db.query(Student)
            .filter(Student.student_id == current_student.student_id)
            .with_for_update()
            .first()
        )
        logical_book_ids = list(dict.fromkeys(
            [request_data.book_id, *request_data.book_ids]
        ))
        if any(book_id <= 0 for book_id in logical_book_ids):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Book IDs must be positive integers.",
            )
        books = (
            db.query(Book)
            .filter(Book.id.in_(logical_book_ids))
            .with_for_update()
            .all()
        )
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials.",
            )
        if len(books) != len(logical_book_ids):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="One or more selected book records were not found.",
            )
        book_by_id = {book_record.id: book_record for book_record in books}
        book = book_by_id[request_data.book_id]
        if any(_book_identity(book_by_id[book_id]) != _book_identity(book) for book_id in logical_book_ids):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A request can include only records for the same logical book.",
            )

        already_borrowed = (
            db.query(BookIssue.id)
            .join(BookCopy, BookCopy.id == BookIssue.book_copy_id)
            .filter(
                BookCopy.book_id.in_(logical_book_ids),
                BookIssue.student_id == student.student_id,
                BookIssue.status == "Issued",
            )
            .first()
        )
        if already_borrowed is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have a copy of this book checked out.",
            )

        active_issue_for_copy = (
            db.query(BookIssue.id)
            .filter(
                BookIssue.book_copy_id == BookCopy.id,
                BookIssue.status == "Issued",
            )
            .exists()
        )
        available_copies = (
            db.query(func.count(BookCopy.id))
            .filter(
                BookCopy.book_id.in_(logical_book_ids),
                BookCopy.status == "Available",
                ~active_issue_for_copy,
            )
            .scalar()
            or 0
        )
        if available_copies:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A copy is currently available to borrow; a request is not needed.",
            )

        issues = active_issues_for_book(db, logical_book_ids)
        if not issues:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This book has no currently issued copies to request.",
            )

        existing_request_ids = db.query(BookRequestBook.request_id).filter(
            BookRequestBook.book_id.in_(logical_book_ids)
        )
        duplicate = (
            db.query(BookRequest.id)
            .filter(
                (BookRequest.book_id.in_(logical_book_ids))
                | BookRequest.id.in_(existing_request_ids),
                BookRequest.student_id == student.student_id,
                BookRequest.status.in_(ACTIVE_REQUEST_STATUSES),
            )
            .first()
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have an active request for this book.",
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
        db.flush()
        db.add_all(
            BookRequestBook(request_id=request.id, book_id=book_id)
            for book_id in logical_book_ids
        )
        db.flush()
        notify_current_borrowers(
            db,
            request=request,
            book=book,
            requesting_student=student,
            issues=issues,
        )
        add_notification(
            db,
            recipient_id=student.student_id,
            notification_type="book_request_submitted",
            title="Book request submitted",
            message=f'Your request for "{book.title}" was sent to the library.',
            request_id=request.id,
        )
        notify_librarians(
            db,
            notification_type="book_request_submitted",
            title="New book request",
            message=f'{student.name} requested "{book.title}".',
            request_id=request.id,
        )
        db.commit()
        db.refresh(request)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The request could not be saved because its state changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create the book request because of a database error.",
        ) from error

    return _request_response(
        db, request, book, student, include_borrowers=False
    )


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


@router.post(
    "/{request_id}/borrower-response",
    response_model=BookRequestResponse,
)
def respond_to_book_request(
    request_id: int,
    response_data: BookRequestBorrowerResponseCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> BookRequestResponse:
    try:
        request = _get_request(db, request_id)
        if request.status not in ACTIVE_REQUEST_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This book request is no longer active.",
            )
        book, requesting_student = _get_request_context(db, request)
        issue = (
            db.query(BookIssue)
            .join(BookCopy, BookCopy.id == BookIssue.book_copy_id)
            .filter(
                BookIssue.id == response_data.issue_id,
                BookIssue.student_id == current_student.student_id,
                BookIssue.status == "Issued",
                BookCopy.book_id.in_(request_book_ids(db, request)),
            )
            .with_for_update()
            .first()
        )
        if issue is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No active matching loan was found for this borrower.",
            )

        response = (
            db.query(BorrowerResponseRecord)
            .filter(
                BorrowerResponseRecord.request_id == request.id,
                BorrowerResponseRecord.issue_id == issue.id,
            )
            .with_for_update()
            .first()
        )
        if response is None:
            created = add_borrower_response(
                db,
                request=request,
                issue=issue,
                book=book,
                requesting_student=requesting_student,
            )
            if not created:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A response for this loan already exists.",
                )
            db.flush()
            response = (
                db.query(BorrowerResponseRecord)
                .filter(
                    BorrowerResponseRecord.request_id == request.id,
                    BorrowerResponseRecord.issue_id == issue.id,
                )
                .with_for_update()
                .first()
            )
        if response.response_status != "Pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already responded to this request.",
            )

        response.response_status = response_data.status
        response.message = response_data.message.strip() if response_data.message else None
        response.responded_at = datetime.now()
        if response_data.status == "Accepted":
            if request.status == "Available for Requester":
                requester_message = (
                    f'A borrower has agreed to return another copy of '
                    f'"{book.title}". The copy already marked available for '
                    "you remains ready to borrow."
                )
            else:
                request.status = "Awaiting Physical Return"
                request.assigned_copy_id = issue.book_copy_id
                request.assigned_borrower_id = current_student.student_id
                requester_message = (
                    f'A borrower has agreed to return "{book.title}". '
                    "The library is waiting to confirm physical receipt."
                )
        else:
            other_pending = (
                db.query(BorrowerResponseRecord.id)
                .filter(
                    BorrowerResponseRecord.request_id == request.id,
                    BorrowerResponseRecord.response_status == "Pending",
                    BorrowerResponseRecord.issue_id != issue.id,
                )
                .first()
            )
            if other_pending is None and request.status != "Available for Requester":
                request.status = "Declined"
            requester_message = (
                f'A current borrower is not ready to return "{book.title}". '
                "Your request remains visible to the library."
            )

        add_notification(
            db,
            recipient_id=request.student_id,
            notification_type=(
                "borrower_accepted_return"
                if response_data.status == "Accepted"
                else "borrower_declined_return"
            ),
            title=(
                "A borrower agreed to return the book"
                if response_data.status == "Accepted"
                else "A borrower is not ready to return the book"
            ),
            message=requester_message,
            request_id=request.id,
            issue_id=issue.id,
        )
        notify_librarians(
            db,
            notification_type=f"borrower_{response_data.status.lower()}_return",
            title=(
                "Borrower accepted return request"
                if response_data.status == "Accepted"
                else "Borrower declined return request"
            ),
            message=(
                f'{current_student.name} {response_data.status.lower()} the '
                f'return request for "{book.title}".'
                + (f" Message: {response.message}" if response.message else "")
            ),
            request_id=request.id,
            issue_id=issue.id,
        )
        db.commit()
        db.refresh(request)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The response could not be saved because the request changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save your response because of a database error.",
        ) from error

    return _request_response(
        db, request, book, requesting_student, include_borrowers=False
    )


@router.patch("/{request_id}/status", response_model=BookRequestResponse)
def update_book_request_status(
    request_id: int,
    status_data: BookRequestStatusUpdate,
    db: Session = Depends(get_db),
    current_librarian: Student = Depends(get_current_librarian),
) -> BookRequestResponse:
    try:
        request = _get_request(db, request_id)
        if request.status not in ACTIVE_REQUEST_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only active requests can be updated.",
            )
        book, student = _get_request_context(db, request)
        request.status = status_data.status
        request.assigned_copy_id = None
        request.assigned_borrower_id = None
        notification_text = (
            f'The library cancelled your request for "{book.title}".'
            if status_data.status == "Cancelled"
            else f'The library declined your request for "{book.title}".'
        )
        add_notification(
            db,
            recipient_id=student.student_id,
            notification_type=f"book_request_{status_data.status.lower()}",
            title=f"Book request {status_data.status.lower()}",
            message=notification_text,
            request_id=request.id,
        )
        notify_librarians(
            db,
            notification_type=f"book_request_{status_data.status.lower()}",
            title=f"Book request {status_data.status.lower()}",
            message=(
                f'{current_librarian.name} {status_data.status.lower()} '
                f'request {request.id} for "{book.title}".'
            ),
            request_id=request.id,
        )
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

    return _request_response(
        db, request, book, student, include_borrowers=True
    )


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
        if request.status not in ACTIVE_REQUEST_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only active requests can be cancelled.",
            )
        book, _student = _get_request_context(db, request)
        request.status = "Cancelled"
        request.assigned_copy_id = None
        request.assigned_borrower_id = None
        add_notification(
            db,
            recipient_id=request.student_id,
            notification_type="book_request_cancelled",
            title="Book request cancelled",
            message=f'Your request for "{book.title}" was cancelled.',
            request_id=request.id,
        )
        notify_librarians(
            db,
            notification_type="book_request_cancelled",
            title="Book request cancelled",
            message=f'{current_student.name} cancelled request {request.id} for "{book.title}".',
            request_id=request.id,
        )
        db.commit()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not cancel the book request because of a database error.",
        ) from error
