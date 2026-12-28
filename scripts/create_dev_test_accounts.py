"""Create one local development student and librarian account.

This tool is intentionally guarded and prompts for passwords without echoing
them. It never writes or prints plaintext passwords.
"""

from __future__ import annotations

import getpass
import os
import sys

from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.database import SessionLocal
from app.models.student import Student
from app.utils.security import hash_password


REQUIRED_ENABLE_VALUE = "I_UNDERSTAND_THIS_IS_DEVELOPMENT_ONLY"
LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def require_development_guard() -> None:
    if os.environ.get("SMART_LIBRARY_ENV") != "development":
        raise SystemExit("Refusing: SMART_LIBRARY_ENV must be development.")
    if os.environ.get("SMART_LIBRARY_ENABLE_DEV_ACCOUNT_CREATION") != REQUIRED_ENABLE_VALUE:
        raise SystemExit("Refusing: explicit development account creation guard is missing.")
    if os.environ.get("DB_HOST", "").strip().lower() not in LOOPBACK_HOSTS:
        raise SystemExit("Refusing: development account creation requires a loopback database host.")
    if os.environ.get("DB_NAME") != "smart_library":
        raise SystemExit("Refusing: this tool only targets the smart_library database.")


def prompt_profile(role: str) -> dict[str, str]:
    print(f"\nTest {role} account (password input is hidden)")
    name = input("Name: ").strip()
    email = input("Email: ").strip().lower()
    department_prompt = "Department" if role == "student" else "Staff section"
    department = input(f"{department_prompt}: ").strip()
    if len(name) < 2 or len(email) < 5 or "@" not in email or len(department) < 2:
        raise SystemExit("Refusing: name, email, or department is invalid.")

    password = getpass.getpass("Password (minimum 12 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if len(password) < 12 or password != confirmation:
        raise SystemExit("Refusing: password confirmation failed or password is too short.")
    return {
        "name": name,
        "email": email,
        "department": department,
        "password_hash": hash_password(password),
        "role": role,
    }


def create_accounts() -> None:
    require_development_guard()
    account_data = [prompt_profile("student"), prompt_profile("librarian")]
    emails = [account["email"] for account in account_data]
    if len(set(emails)) != len(emails):
        raise SystemExit("Refusing: the two test accounts must use different emails.")

    try:
        with SessionLocal() as db:
            existing = db.query(Student.email).filter(Student.email.in_(emails)).all()
            if existing:
                raise SystemExit("Refusing: one or more email addresses already exist.")
            db.add_all(Student(**account) for account in account_data)
            db.commit()
    except IntegrityError as error:
        raise SystemExit("Account creation stopped because an email already exists.") from error
    except SQLAlchemyError as error:
        raise SystemExit("Account creation stopped because the database operation failed.") from error

    print("Created one development student and one development librarian account.")
    print("Passwords were not displayed or stored in plaintext.")


if __name__ == "__main__":
    try:
        create_accounts()
    except (EOFError, KeyboardInterrupt):
        print("Account creation cancelled.", file=sys.stderr)
        raise SystemExit(1) from None
