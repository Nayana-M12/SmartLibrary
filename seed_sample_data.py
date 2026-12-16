"""Add demonstration catalog data without modifying existing library records."""

from app.database import SessionLocal
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.category import Category
from app.models.library_location import LibraryLocation


SAMPLE_BOOKS = (
    {
        "title": "Data Structures and Algorithms",
        "author": "Thomas H. Cormen",
        "isbn": "978-0262033848",
        "category": "Computer Science",
        "floor": 0,
        "rack": "R3",
        "shelf": "S2",
    },
    {
        "title": "Operating System Concepts",
        "author": "Abraham Silberschatz",
        "isbn": "978-1119800361",
        "category": "Computer Science",
        "floor": 0,
        "rack": "R6",
        "shelf": "S1",
    },
    {
        "title": "Clean Code: A Handbook of Agile Software Craftsmanship",
        "author": "Robert C. Martin",
        "isbn": "978-0132350884",
        "category": "Engineering",
        "floor": 1,
        "rack": "R2",
        "shelf": "S3",
    },
    {
        "title": "Linear Algebra and Its Applications",
        "author": "Gilbert Strang",
        "isbn": "978-0030105678",
        "category": "Mathematics",
        "floor": 2,
        "rack": "R5",
        "shelf": "S4",
    },
    {
        "title": "Computer Networks",
        "author": "Andrew S. Tanenbaum",
        "isbn": "978-0132126953",
        "category": "Computer Science",
        "floor": 1,
        "rack": "R7",
        "shelf": "S2",
    },
    {
        "title": "Software Engineering",
        "author": "Ian Sommerville",
        "isbn": "978-0133943030",
        "category": "Engineering",
        "floor": 0,
        "rack": "R4",
        "shelf": "S3",
    },
    {
        "title": "Database System Concepts",
        "author": "Abraham Silberschatz",
        "isbn": "978-0078022159",
        "category": "Computer Science",
        "floor": 2,
        "rack": "R2",
        "shelf": "S1",
    },
    {
        "title": "Artificial Intelligence: A Modern Approach",
        "author": "Stuart Russell",
        "isbn": "978-0134610993",
        "category": "Reference",
        "floor": 2,
        "rack": "R1",
        "shelf": "S1",
    },
)


def seed_sample_data() -> int:
    """Create missing sample catalog records and return the number of books added."""
    added_books = 0
    with SessionLocal() as db:
        for sample in SAMPLE_BOOKS:
            category_name = sample["category"]
            category = (
                db.query(Category).filter(Category.name == category_name).first()
            )
            if category is None:
                category = Category(name=category_name)
                db.add(category)
                db.flush()

            location_id = (
                f"DEMO-F{sample['floor']}-{sample['rack']}-{sample['shelf']}"
            )
            location = (
                db.query(LibraryLocation)
                .filter(LibraryLocation.location_id == location_id)
                .first()
            )
            if location is None:
                location = LibraryLocation(
                    location_id=location_id,
                    floor_number=sample["floor"],
                    rack_number=sample["rack"],
                    shelf_number=sample["shelf"],
                )
                db.add(location)
                db.flush()

            book = db.query(Book).filter(Book.isbn == sample["isbn"]).first()
            if book is None:
                book = Book(
                    title=sample["title"],
                    author=sample["author"],
                    isbn=sample["isbn"],
                    category_id=category.id,
                    library_location_id=location.id,
                )
                db.add(book)
                db.flush()
                added_books += 1

            accession_number = f"DEMO-{sample['isbn'].replace('-', '')}"
            existing_copy = (
                db.query(BookCopy)
                .filter(BookCopy.accession_number == accession_number)
                .first()
            )
            if existing_copy is None:
                db.add(
                    BookCopy(
                        book_id=book.id,
                        accession_number=accession_number,
                        status="Available",
                    )
                )

        db.commit()
    return added_books


if __name__ == "__main__":
    print(f"Added {seed_sample_data()} sample book(s) to the live catalog.")
