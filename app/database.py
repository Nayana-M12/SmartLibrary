import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

env_file = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(dotenv_path=env_file)

required_settings = ("DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME")
missing_settings = [name for name in required_settings if not os.getenv(name)]
if missing_settings:
    raise RuntimeError(
        f"Missing required database settings: {', '.join(missing_settings)}. "
        f"Add them to {env_file}."
    )

database_url = URL.create(
    drivername="mysql+pymysql",
    username=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    host=os.environ["DB_HOST"],
    port=int(os.environ["DB_PORT"]),
    database=os.environ["DB_NAME"],
)

engine = create_engine(database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    # Create one database session for the request that depends on this function.
    db = SessionLocal()
    try:
        # Yield the session so FastAPI can inject it into the endpoint.
        yield db
    finally:
        # Always release the session, even if the request or endpoint raises an error.
        db.close()