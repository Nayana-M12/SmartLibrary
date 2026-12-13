from fastapi import FastAPI

from app.routes.auth import router as auth_router
from app.routes.books import router as books_router
from app.routes.book_copies import router as book_copies_router
from app.routes.book_issues import router as book_issues_router
from app.routes.categories import router as categories_router
from app.routes.library_locations import router as library_locations_router
from app.routes.library_rules import router as library_rules_router
from app.routes.students import router as students_router

app = FastAPI(title="Smart Library API")

# Register the authentication routes so they become part of this FastAPI application.
app.include_router(auth_router)

# Register the book catalog endpoints.
app.include_router(books_router)

# Register the physical book copy endpoints.
app.include_router(book_copies_router)

# Register the borrowing and return endpoints.
app.include_router(book_issues_router)

# Register the category management endpoints.
app.include_router(categories_router)

# Register the physical library location endpoints.
app.include_router(library_locations_router)

# Register the librarian-managed borrowing rules endpoints.
app.include_router(library_rules_router)

# Register the student routes so they become part of this FastAPI application.
app.include_router(students_router)


@app.get("/")
def home():
    return {"message": "Smart Library Backend is running!"}