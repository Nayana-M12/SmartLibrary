import getpass
import sys

from app.database import SessionLocal
from app.models.student import Student
from app.utils.security import hash_password


def read_new_password() -> str:
    if sys.platform == "win32" and (
        not sys.stdin.isatty() or not sys.stderr.isatty()
    ):
        print(
            "Warning: hidden password input is unavailable in this terminal; "
            "the password will be visible while typing.",
            file=sys.stderr,
        )
        return input("New password (visible): ")

    try:
        return getpass.getpass("New password: ")
    except (EOFError, OSError):
        if sys.platform != "win32":
            raise
        print(
            "Warning: hidden password input failed; "
            "the password will be visible while typing.",
            file=sys.stderr,
        )
        return input("New password (visible): ")


def main() -> int:
    email = input("Student email: ").strip()
    new_password = read_new_password()

    with SessionLocal() as db:
        student = db.query(Student).filter(Student.email == email).first()
        if student is None:
            print("No student account found for that email address.", file=sys.stderr)
            return 1

        student.password_hash = hash_password(new_password)
        db.commit()

    print("Student password updated successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
