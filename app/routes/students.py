"""Student registration endpoints for the Smart Library API."""

# APIRouter groups student endpoints; Depends asks FastAPI to provide dependencies.
# HTTPException returns an API error response; status provides named HTTP codes.
from fastapi import APIRouter, Depends, HTTPException, status
# IntegrityError covers database constraint failures such as duplicate emails.
# SQLAlchemyError covers other database-related failures.
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
# Session is the type of SQLAlchemy database session used by this endpoint.
from sqlalchemy.orm import Session

# get_db creates and reliably closes the request's database session.
from app.database import get_db
from app.dependencies import get_current_librarian
# Student is the SQLAlchemy model that represents a row in the students table.
from app.models.student import Student
# These schemas validate incoming JSON and format the response from the ORM model.
from app.schemas.student import StudentCreate, StudentResponse


# Group student routes under /students and label them in the generated API docs.
router = APIRouter(prefix="/students", tags=["students"])


# Return 201 Created when registration succeeds, formatted as StudentResponse.
@router.post(
    "",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_librarian)],
)
def create_student(
    # FastAPI validates the request body against StudentCreate before this runs.
    student_data: StudentCreate,
    # Depends calls get_db and supplies its yielded session for this request.
    db: Session = Depends(get_db),
) -> Student:
    # Build a new ORM object from the validated registration form fields.
    student = Student(
        name=student_data.name,
        email=student_data.email,
        department=student_data.department,
    )

    # Stage the new student in the session; it is not saved until commit().
    db.add(student)

    try:
        # Commit sends the insert to MySQL and makes the registration permanent.
        db.commit()
        # Refresh loads database-generated values, including student_id.
        db.refresh(student)
    except IntegrityError as error:
        # Undo the failed transaction so this session can be safely closed.
        db.rollback()
        # A duplicate email violates the table's unique constraint: return 409.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student with this email already exists.",
        ) from error
    except SQLAlchemyError as error:
        # Roll back other failed database operations before reporting the error.
        db.rollback()
        # Return a generic 500 response without exposing database internals.
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not register the student because of a database error.",
        ) from error

    # FastAPI converts this ORM object to StudentResponse using from_attributes.
    return student
