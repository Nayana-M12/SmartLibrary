
# Import the Base and engine configured for our MySQL database.
from app.database import Base, engine

# Import Student so SQLAlchemy registers its table with Base.metadata.
from app.models.student import Student
from app.models.library_location import LibraryLocation
from app.models.category import Category
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.book_issue import BookIssue
from app.models.book_request import BookRequest
from app.models.notification import Notification
from app.models.library_rule import LibraryRule

# Create all registered tables that do not already exist.
Base.metadata.create_all(bind=engine)

# Display a success message after the operation completes.
print("Database tables created successfully!")
