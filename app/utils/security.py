import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash

env_file = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=env_file)

required_jwt_settings = (
    "JWT_SECRET_KEY",
    "JWT_ALGORITHM",
    "ACCESS_TOKEN_EXPIRE_MINUTES",
)
missing_jwt_settings = [
    setting for setting in required_jwt_settings if not os.getenv(setting)
]
if missing_jwt_settings:
    raise RuntimeError(
        f"Missing required JWT settings: {', '.join(missing_jwt_settings)}. "
        f"Add them to {env_file}."
    )

JWT_SECRET_KEY = os.environ["JWT_SECRET_KEY"]
JWT_ALGORITHM = os.environ["JWT_ALGORITHM"]
try:
    ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ["ACCESS_TOKEN_EXPIRE_MINUTES"])
except ValueError as error:
    raise RuntimeError("ACCESS_TOKEN_EXPIRE_MINUTES must be an integer.") from error

if ACCESS_TOKEN_EXPIRE_MINUTES <= 0:
    raise RuntimeError("ACCESS_TOKEN_EXPIRE_MINUTES must be greater than zero.")

# pwdlib's recommended hasher currently uses Argon2.
password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Return a secure hash of a plain-text password."""
    # pwdlib creates a unique salt as part of the password hash.
    return password_hash.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Check whether a plain-text password matches an existing hash."""
    return password_hash.verify(plain_password, hashed_password)


def create_access_token(student_id: int) -> str:
    """Create a signed JWT access token for a student's ID."""
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )
    claims = {"sub": str(student_id), "exp": expires_at}
    return jwt.encode(claims, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any] | None:
    """Return a token's claims, or None when the token is expired or invalid."""
    try:
        return jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
    except jwt.InvalidTokenError:
        # Do not use claims from tokens that fail signature or expiry validation.
        return None