import argparse
import sys

from app.database import SessionLocal
from app.models.student import Student
from app.utils.security import hash_password


def main() -> int:
    warning = (
        "Warning: the command-line password may be visible in terminal "
        "history or process listings."
    )
    parser = argparse.ArgumentParser(
        description="Reset the password for an existing librarian account.",
        epilog=warning,
    )
    parser.add_argument("--email", required=True, help="Librarian account email.")
    parser.add_argument("--password", required=True, help="New password.")
    args = parser.parse_args()
    print(warning, file=sys.stderr)

    with SessionLocal() as db:
        librarian = db.query(Student).filter(Student.email == args.email).first()
        if librarian is None:
            print("No account found for that email address.", file=sys.stderr)
            return 1
        if librarian.role != "librarian":
            print("The account for that email is not a librarian.", file=sys.stderr)
            return 1

        librarian.password_hash = hash_password(args.password)
        db.commit()

    print("Librarian password updated successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
