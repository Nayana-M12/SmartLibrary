"""Student records for the Smart Library.

Think of this model as the design for a library registration form and its
record card: it describes the fields, but does not create the MySQL table.
"""

# Integer and String describe the kinds of values stored in the columns.
from sqlalchemy import Integer, String, text
# Mapped types each model attribute; mapped_column configures its database column.
from sqlalchemy.orm import Mapped, mapped_column

# Reuse the declarative base defined by the application's database setup.
from app.database import Base


# Define a student record that SQLAlchemy maps to a database table.
class Student(Base):
    # Use this exact table name in the database when the table is created later.
    __tablename__ = "students"

    # Mapped[int] means this attribute holds an integer student number.
    # mapped_column defines its column; primary_key makes it the unique record ID.
    # autoincrement lets MySQL assign the next ID when a student is registered.
    student_id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Mapped[str] means a text value; mapped_column sets its database type.
    # nullable=False means every registration must provide a name.
    name: Mapped[str] = mapped_column(String(100), nullable=False)

    # The email is required, and unique=True prevents duplicate registrations.
    # String(255) sets a practical maximum length for the email column.
    email: Mapped[str] = mapped_column(
        String(255), nullable=False, unique=True
    )

    # Store the Argon2 hash, never the student's plain-text password.
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Every student must provide a department, stored as text up to 100 chars.
    department: Mapped[str] = mapped_column(String(100), nullable=False)

    # Public registration always creates a student; librarian promotion is administrative.
    role: Mapped[str] = mapped_column(
        String(20), nullable=False, default="student", server_default=text("'student'")
    )
