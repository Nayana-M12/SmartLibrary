"""Transactional notification and circulation coordination for book requests."""

from datetime import datetime

from sqlalchemy.orm import Session

from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.book_request import (
    BookRequest,
    BookRequestBook,
    BookRequestBorrowerResponse,
)
from app.models.notification import Notification
from app.models.student import Student


ACTIVE_REQUEST_STATUSES = (
    "Pending",
    "Notified Borrower",
    "Accepted Return",
    "Awaiting Physical Return",
    "Available for Requester",
)


def add_notification(
    db: Session,
    *,
    recipient_id: int,
    notification_type: str,
    title: str,
    message: str,
    request_id: int | None = None,
    issue_id: int | None = None,
) -> None:
    db.add(
        Notification(
            recipient_student_id=recipient_id,
            notification_type=notification_type,
            title=title,
            message=message,
            request_id=request_id,
            issue_id=issue_id,
        )
    )


def notify_librarians(
    db: Session,
    *,
    notification_type: str,
    title: str,
    message: str,
    request_id: int | None = None,
    issue_id: int | None = None,
) -> None:
    librarian_ids = db.query(Student.student_id).filter(
        Student.role == "librarian"
    )
    for (librarian_id,) in librarian_ids.all():
        add_notification(
            db,
            recipient_id=librarian_id,
            notification_type=notification_type,
            title=title,
            message=message,
            request_id=request_id,
            issue_id=issue_id,
        )


def request_book_ids(db: Session, request: BookRequest) -> list[int]:
    book_ids = [
        book_id
        for (book_id,) in db.query(BookRequestBook.book_id)
        .filter(BookRequestBook.request_id == request.id)
        .all()
    ]
    return book_ids or [request.book_id]


def active_issues_for_book(db: Session, book_id: int | list[int]) -> list[BookIssue]:
    book_ids = book_id if isinstance(book_id, list) else [book_id]
    return (
        db.query(BookIssue)
        .join(BookCopy, BookCopy.id == BookIssue.book_copy_id)
        .filter(
            BookCopy.book_id.in_(book_ids),
            BookIssue.status == "Issued",
        )
        .order_by(BookIssue.due_date.asc(), BookIssue.id.asc())
        .all()
    )


def _copy_has_active_issue(db: Session, copy_id: int) -> bool:
    return (
        db.query(BookIssue.id)
        .filter(
            BookIssue.book_copy_id == copy_id,
            BookIssue.status == "Issued",
        )
        .first()
        is not None
    )


def _available_unassigned_copy(
    db: Session,
    request: BookRequest,
    *,
    preferred_copy_id: int | None = None,
) -> BookCopy | None:
    active_issue = (
        db.query(BookIssue.id)
        .filter(
            BookIssue.book_copy_id == BookCopy.id,
            BookIssue.status == "Issued",
        )
        .exists()
    )
    assigned_to_another_request = (
        db.query(BookRequest.assigned_copy_id)
        .filter(
            BookRequest.id != request.id,
            BookRequest.status == "Available for Requester",
            BookRequest.assigned_copy_id.isnot(None),
        )
    )
    query = (
        db.query(BookCopy)
        .filter(
            BookCopy.book_id.in_(request_book_ids(db, request)),
            BookCopy.status == "Available",
            ~active_issue,
            ~BookCopy.id.in_(assigned_to_another_request),
        )
    )
    if preferred_copy_id is not None:
        query = query.order_by(
            (BookCopy.id != preferred_copy_id).asc(),
            BookCopy.id.asc(),
        )
    else:
        query = query.order_by(BookCopy.id.asc())
    return query.first()


def add_borrower_response(
    db: Session,
    *,
    request: BookRequest,
    issue: BookIssue,
    book: Book,
    requesting_student: Student,
) -> bool:
    existing = (
        db.query(BookRequestBorrowerResponse.id)
        .filter(
            BookRequestBorrowerResponse.request_id == request.id,
            BookRequestBorrowerResponse.issue_id == issue.id,
        )
        .first()
    )
    if existing is not None:
        return False

    db.add(
        BookRequestBorrowerResponse(
            request_id=request.id,
            issue_id=issue.id,
            response_status="Pending",
        )
    )
    add_notification(
        db,
        recipient_id=issue.student_id,
        notification_type="book_request_received",
        title="A book you borrowed has been requested",
        message=(
            f"{requesting_student.name} has requested the book "
            f"'{book.title}' that you currently have borrowed. "
            f"It is due {issue.due_date.isoformat()}. Please consider "
            "returning it when you finish reading."
        ),
        request_id=request.id,
        issue_id=issue.id,
    )
    return True


def notify_current_borrowers(
    db: Session,
    *,
    request: BookRequest,
    book: Book,
    requesting_student: Student,
    issues: list[BookIssue],
) -> None:
    ordered_issues = sorted(issues, key=lambda issue: (issue.due_date, issue.id))
    for issue in ordered_issues:
        add_borrower_response(
            db,
            request=request,
            issue=issue,
            book=book,
            requesting_student=requesting_student,
        )

    if ordered_issues:
        priority_issue = ordered_issues[0]
        copy = db.query(BookCopy).filter(
            BookCopy.id == priority_issue.book_copy_id
        ).first()
        request.status = "Notified Borrower"
        request.assigned_copy_id = copy.id if copy else None
        request.assigned_borrower_id = priority_issue.student_id


def on_issue_created(
    db: Session,
    *,
    issue: BookIssue,
    book: Book,
    borrower: Student,
) -> None:
    request_ids = (
        db.query(BookRequestBook.request_id)
        .filter(BookRequestBook.book_id == book.id)
    )
    requests = (
        db.query(BookRequest)
        .filter(
            (BookRequest.book_id == book.id)
            | BookRequest.id.in_(request_ids),
            BookRequest.status.in_(ACTIVE_REQUEST_STATUSES),
        )
        .order_by(BookRequest.created_at.asc(), BookRequest.id.asc())
        .with_for_update()
        .all()
    )

    for request in requests:
        if request.student_id == borrower.student_id:
            request.status = "Fulfilled"
            request.assigned_copy_id = issue.book_copy_id
            request.assigned_borrower_id = borrower.student_id
            add_notification(
                db,
                recipient_id=request.student_id,
                notification_type="book_request_fulfilled",
                title="Your book request was fulfilled",
                message=f'You borrowed "{book.title}". Your request is complete.',
                request_id=request.id,
                issue_id=issue.id,
            )
            notify_librarians(
                db,
                notification_type="book_request_fulfilled",
                title="Book request fulfilled",
                message=f'{borrower.name} borrowed "{book.title}" for request {request.id}.',
                request_id=request.id,
                issue_id=issue.id,
            )
            continue

        if request.status == "Available for Requester":
            assigned_copy_is_available = False
            if request.assigned_copy_id != issue.book_copy_id:
                assigned_copy = (
                    db.query(BookCopy)
                    .filter(BookCopy.id == request.assigned_copy_id)
                    .first()
                    if request.assigned_copy_id
                    else None
                )
                assigned_copy_is_available = bool(
                    assigned_copy
                    and assigned_copy.status == "Available"
                    and not _copy_has_active_issue(db, assigned_copy.id)
                )
            if assigned_copy_is_available:
                continue
            replacement_copy = _available_unassigned_copy(db, request)
            if replacement_copy is not None:
                request.assigned_copy_id = replacement_copy.id
                continue
            request.status = "Notified Borrower"
            request.assigned_copy_id = issue.book_copy_id
            request.assigned_borrower_id = borrower.student_id
            add_notification(
                db,
                recipient_id=request.student_id,
                notification_type="requester_copy_no_longer_available",
                title="Your requested copy was borrowed",
                message=(
                    f'The available copy of "{book.title}" was borrowed before '
                    "you completed checkout. Your request remains active while "
                    "the library coordinates another copy."
                ),
                request_id=request.id,
                issue_id=issue.id,
            )

        if request.status == "Available for Requester":
            continue
        if request.status == "Pending":
            request.status = "Notified Borrower"
            request.assigned_copy_id = issue.book_copy_id
            request.assigned_borrower_id = borrower.student_id

        requesting_student = db.query(Student).filter(
            Student.student_id == request.student_id
        ).first()
        if requesting_student is None:
            continue
        add_borrower_response(
            db,
            request=request,
            issue=issue,
            book=book,
            requesting_student=requesting_student,
        )


def on_issue_returned(
    db: Session,
    *,
    issue: BookIssue,
    book: Book,
    copy: BookCopy,
) -> None:
    response_rows = (
        db.query(BookRequestBorrowerResponse)
        .filter(BookRequestBorrowerResponse.issue_id == issue.id)
        .all()
    )
    for response in response_rows:
        response.response_status = "Returned"
        response.responded_at = datetime.now()

    request_ids = (
        db.query(BookRequestBook.request_id)
        .filter(BookRequestBook.book_id == book.id)
    )
    requests = (
        db.query(BookRequest)
        .filter(
            (BookRequest.book_id == book.id)
            | BookRequest.id.in_(request_ids),
            BookRequest.status.in_(ACTIVE_REQUEST_STATUSES),
        )
        .order_by(BookRequest.created_at.asc(), BookRequest.id.asc())
        .with_for_update()
        .all()
    )
    for request in requests:
        if request.status == "Available for Requester":
            assigned_copy = (
                db.query(BookCopy)
                .filter(BookCopy.id == request.assigned_copy_id)
                .first()
                if request.assigned_copy_id
                else None
            )
            if (
                assigned_copy is not None
                and assigned_copy.status == "Available"
                and not _copy_has_active_issue(db, assigned_copy.id)
            ):
                continue

        available_copy = _available_unassigned_copy(
            db,
            request,
            preferred_copy_id=copy.id,
        )
        if available_copy is None:
            continue

        request.status = "Available for Requester"
        request.assigned_copy_id = available_copy.id
        request.assigned_borrower_id = None
        add_notification(
            db,
            recipient_id=request.student_id,
            notification_type="book_available_for_requester",
            title="Your requested book is now available",
            message=(
                f'Good news! The book "{book.title}" has been returned and is '
                "available for you to borrow from the library."
            ),
            request_id=request.id,
            issue_id=issue.id,
        )
        notify_librarians(
            db,
            notification_type="book_available_for_requester",
            title="Requested book returned",
            message=f'"{book.title}" is available for requester {request.student_id}.',
            request_id=request.id,
            issue_id=issue.id,
        )
        break
