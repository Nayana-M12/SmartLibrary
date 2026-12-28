"""Authentication endpoints for the Smart Library API."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_student
from app.models.student import Student
from app.schemas.student import StudentResponse
from app.utils.security import create_access_token, hash_password, verify_password


router = APIRouter(prefix="/auth", tags=["authentication"])


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=255)
    department: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=8, max_length=255)


class LoginRequest(BaseModel):
    email: str
    password: str


class UpdateProfileRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=255)
    department: str = Field(min_length=2, max_length=100)


@router.post(
    "/register",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    registration: RegisterRequest,
    db: Session = Depends(get_db),
) -> Student:
    normalized_email = registration.email.strip().lower()
    if "@" not in normalized_email or "." not in normalized_email.rsplit("@", 1)[-1]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid email address.",
        )

    existing_student = (
        db.query(Student).filter(Student.email == normalized_email).first()
    )
    if existing_student is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    student = Student(
        name=registration.name.strip(),
        email=normalized_email,
        department=registration.department.strip(),
        password_hash=hash_password(registration.password),
        # Public registration never grants privileged roles. Librarian accounts
        # are provisioned only through the guarded development tool or an
        # authenticated administrative process.
        role="student",
    )
    db.add(student)

    try:
        db.commit()
        db.refresh(student)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student with this email already exists.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not register the student because of a database error.",
        ) from error

    return student


@router.post("/login")
def login(
    credentials: LoginRequest,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    normalized_email = credentials.email.strip().lower()
    student = db.query(Student).filter(Student.email == normalized_email).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )

    if student.password_hash is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This account does not have a password set. Please set a password before logging in.",
        )

    if not verify_password(credentials.password, student.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )

    access_token = create_access_token(student.student_id)
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me", response_model=StudentResponse)
def read_current_student(
    current_student: Student = Depends(get_current_student),
) -> Student:
    """Return the student authenticated by the request's Bearer token."""
    return current_student


@router.put("/me", response_model=StudentResponse)
def update_current_student(
    profile: UpdateProfileRequest,
    current_student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> Student:
    normalized_email = profile.email.strip().lower()
    if "@" not in normalized_email or "." not in normalized_email.rsplit("@", 1)[-1]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid email address.",
        )

    existing = (
        db.query(Student)
        .filter(Student.email == normalized_email, Student.student_id != current_student.student_id)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    current_student.name = profile.name.strip()
    current_student.email = normalized_email
    current_student.department = profile.department.strip()

    try:
        db.commit()
        db.refresh(current_student)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update your profile.",
        ) from error

    return current_student
