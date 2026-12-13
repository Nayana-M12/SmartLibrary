"""A small check that the app can reach MySQL and read its version.

Real-world analogy: the engine is a library's phone line, connecting is placing
a call, SELECT VERSION() asks the server which edition it is, and the result is
the answer. The with-block hangs up automatically, even if the request fails.
"""

# Import the database engine that the FastAPI application already configured.
from app.database import engine
# Import text() to safely represent a literal SQL statement for SQLAlchemy.
from sqlalchemy import text
# Import SQLAlchemy's database error base class for connection/query failures.
from sqlalchemy.exc import SQLAlchemyError

# Try to call the database and handle the expected database-related failures.
try:
    # Open a connection; the with-block will close it when the block ends.
    with engine.connect() as connection:
        # Ask MySQL for its version and execute that statement on this connection.
        result = connection.execute(text("SELECT VERSION()"))
        # Read the single value returned by SELECT VERSION().
        version = result.scalar_one()
        # Show the server's version only after the query succeeds.
        print(f"Connected to MySQL. Version: {version}")
# Report a useful message if SQLAlchemy cannot connect or execute the query.
except SQLAlchemyError as error:
    # Print the underlying database error to help diagnose the connection issue.
    print(f"Could not connect to MySQL or run the version query: {error}")
