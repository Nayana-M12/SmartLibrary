from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.student import Student
from app.utils.security import decode_access_token


bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_student(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Student:
    """Return the authenticated student for a valid Bearer token."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized_error()

    claims = decode_access_token(credentials.credentials)
    if claims is None:
        raise _unauthorized_error()

    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject.isascii() or not subject.isdecimal():
        raise _unauthorized_error()

    try:
        student_id = int(subject)
    except ValueError:
        raise _unauthorized_error() from None

    if student_id <= 0:
        raise _unauthorized_error()

    student = db.query(Student).filter(Student.student_id == student_id).first()
    if student is None:
        raise _unauthorized_error()

    return student


def get_current_librarian(
    current_student: Student = Depends(get_current_student),
) -> Student:
    """Require the authenticated account to have the librarian role."""
    if current_student.role != "librarian":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Librarian access is required.",
        )
    return current_student