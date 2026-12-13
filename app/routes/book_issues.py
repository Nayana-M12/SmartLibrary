"""Book issue and return endpoints for the Smart Library API."""

from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian, get_current_student
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.library_rule import LibraryRule
from app.models.student import Student
from app.schemas.book_issue import (
    BookIssueCreate,
    BookIssueResponse,
    BookIssueReturnResponse,
)


router = APIRouter(prefix="/book-issues", tags=["book issues"])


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


def _get_library_rules(db: Session) -> LibraryRule:
    rules = db.query(LibraryRule).order_by(LibraryRule.id).first()
    if rules is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library rules have not been configured.",
        )
    return rules


def _get_owned_issue(
    db: Session,
    issue_id: int,
    student_id: int,
) -> BookIssue:
    issue = (
        db.query(BookIssue)
        .filter(BookIssue.id == issue_id)
        .with_for_update()
        .first()
    )
    if issue is None or issue.student_id != student_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Book issue not found.",
        )
    return issue


@router.post(
    "/",
    response_model=BookIssueResponse,
    status_code=status.HTTP_201_CREATED,
)
def issue_book_copy(
    issue_data: BookIssueCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> BookIssue:
    try:
        student = _lock_student(db, current_student.student_id)
        rules = _get_library_rules(db)

        active_issues = (
            db.query(BookIssue.id)
            .filter(
                BookIssue.student_id == student.student_id,
                BookIssue.status == "Issued",
            )
            .with_for_update()
            .all()
        )
        if len(active_issues) >= rules.max_books_per_student:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The student has reached the maximum number of borrowed books.",
            )

        book_copy = (
            db.query(BookCopy)
            .filter(BookCopy.id == issue_data.book_copy_id)
            .with_for_update()
            .first()
        )
        if book_copy is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book copy not found.",
            )
        if book_copy.status != "Available":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The book copy is not available.",
            )

        issue_date = date.today()
        issue = BookIssue(
            book_copy_id=book_copy.id,
            student_id=student.student_id,
            issue_date=issue_date,
            due_date=issue_date + timedelta(days=rules.borrowing_period_days),
            status="Issued",
            renewal_count=0,
        )
        book_copy.status = "Issued"
        db.add(issue)
        db.commit()
        db.refresh(issue)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The book copy could not be issued because its state changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not issue the book because of a database error.",
        ) from error

    return issue


@router.get("/my", response_model=list[BookIssueResponse])
def list_my_book_issues(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> list[BookIssue]:
    try:
        return (
            db.query(BookIssue)
            .filter(BookIssue.student_id == current_student.student_id)
            .order_by(BookIssue.issue_date.desc(), BookIssue.id.desc())
            .all()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the student's issue history because of a database error.",
        ) from error


@router.get("/", response_model=list[BookIssueResponse])
def list_all_book_issues(
    db: Session = Depends(get_db),
    _current_librarian: Student = Depends(get_current_librarian),
) -> list[BookIssue]:
    try:
        return db.query(BookIssue).order_by(BookIssue.id.desc()).all()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve issue records because of a database error.",
        ) from error


@router.post(
    "/{issue_id}/return",
    response_model=BookIssueReturnResponse,
)
def return_book_copy(
    issue_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> BookIssueReturnResponse:
    try:
        student = _lock_student(db, current_student.student_id)
        issue = _get_owned_issue(db, issue_id, student.student_id)
        if issue.status != "Issued":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This book issue has already been returned.",
            )

        book_copy = (
            db.query(BookCopy)
            .filter(BookCopy.id == issue.book_copy_id)
            .with_for_update()
            .first()
        )
        if book_copy is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Book copy not found.",
            )

        rules = _get_library_rules(db)
        return_date = date.today()
        overdue_days = max((return_date - issue.due_date).days, 0)
        overdue_fine = rules.overdue_fine_per_day * overdue_days

        issue.return_date = return_date
        issue.status = "Returned"
        book_copy.status = "Available"
        db.commit()
        db.refresh(issue)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The book issue could not be returned because its state changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not return the book because of a database error.",
        ) from error

    return BookIssueReturnResponse(
        **BookIssueResponse.model_validate(issue).model_dump(),
        overdue_fine=overdue_fine,
    )


@router.post("/{issue_id}/renew", response_model=BookIssueResponse)
def renew_book_issue(
    issue_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> BookIssue:
    try:
        student = _lock_student(db, current_student.student_id)
        issue = _get_owned_issue(db, issue_id, student.student_id)
        if issue.status != "Issued":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only an active book issue can be renewed.",
            )

        rules = _get_library_rules(db)
        if issue.renewal_count >= rules.max_renewals:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The maximum number of renewals has been reached.",
            )

        issue.due_date += timedelta(days=rules.renewal_period_days)
        issue.renewal_count += 1
        db.commit()
        db.refresh(issue)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The book issue could not be renewed because its state changed.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not renew the book because of a database error.",
        ) from error

    return issue
