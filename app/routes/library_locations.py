"""Physical library location management endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_librarian
from app.models.book import Book
from app.models.book_copy import BookCopy
from app.models.library_location import LibraryLocation
from app.schemas.library_location import (
    LibraryLocationCreate,
    LibraryLocationMapResponse,
    LibraryLocationResponse,
    LibraryLocationUpdate,
)
from app.utils.qr_generator import (
    build_location_page_url,
    generate_qr_code,
)


router = APIRouter(prefix="/library-locations", tags=["library locations"])


@router.get("/", response_model=list[LibraryLocationResponse])
def list_library_locations(
    db: Session = Depends(get_db),
) -> list[LibraryLocation]:
    try:
        return db.query(LibraryLocation).order_by(LibraryLocation.id).all()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve library locations because of a database error.",
        ) from error


@router.post(
    "/",
    response_model=LibraryLocationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(get_current_librarian)],
)
def create_library_location(
    location_data: LibraryLocationCreate,
    db: Session = Depends(get_db),
) -> LibraryLocation:
    try:
        existing_location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_data.location_id)
            .first()
        )
        if existing_location is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A library location with this ID already exists.",
            )

        location = LibraryLocation(**location_data.model_dump())
        db.add(location)
        db.commit()
        db.refresh(location)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A library location with this ID already exists.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create the library location because of a database error.",
        ) from error

    return location


@router.get("/{location_id}", response_model=LibraryLocationResponse)
def get_library_location(
    location_id: str,
    db: Session = Depends(get_db),
) -> LibraryLocation:
    try:
        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_id)
            .first()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the library location because of a database error.",
        ) from error

    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library location not found.",
        )

    return location


@router.get(
    "/{location_id}/map",
    response_model=LibraryLocationMapResponse,
)
def get_library_location_map(
    location_id: str,
    db: Session = Depends(get_db),
) -> LibraryLocation:
    try:
        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_id)
            .first()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the library location because of a database error.",
        ) from error

    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library location not found.",
        )

    return location


@router.get("/{location_id}/qr")
def get_library_location_qr(
    location_id: str,
    db: Session = Depends(get_db),
) -> Response:
    try:
        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_id)
            .first()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve the library location because of a database error.",
        ) from error

    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Library location not found.",
        )

    try:
        location_url = build_location_page_url(location.location_id)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(error),
        ) from error

    image_bytes = generate_qr_code(location_url)
    return Response(content=image_bytes, media_type="image/png")


@router.put(
    "/{location_id}",
    response_model=LibraryLocationResponse,
    dependencies=[Depends(get_current_librarian)],
)
def update_library_location(
    location_id: str,
    location_data: LibraryLocationUpdate,
    db: Session = Depends(get_db),
) -> LibraryLocation:
    try:
        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_id)
            .first()
        )
        if location is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Library location not found.",
            )

        location.floor_number = location_data.floor_number
        location.rack_number = location_data.rack_number
        location.shelf_number = location_data.shelf_number
        db.commit()
        db.refresh(location)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A library location with this ID already exists.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update the library location because of a database error.",
        ) from error

    return location


@router.delete(
    "/{location_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(get_current_librarian)],
)
def delete_library_location(
    location_id: str,
    db: Session = Depends(get_db),
) -> None:
    try:
        location = (
            db.query(LibraryLocation)
            .filter(LibraryLocation.location_id == location_id)
            .first()
        )
        if location is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Library location not found.",
            )

        referencing_book = (
            db.query(Book)
            .filter(Book.library_location_id == location.id)
            .first()
        )
        if referencing_book is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a library location that is referenced by books.",
            )

        referencing_copy = (
            db.query(BookCopy)
            .filter(BookCopy.library_location_id == location.id)
            .first()
        )
        if referencing_copy is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a library location that is assigned to physical copies.",
            )

        db.delete(location)
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete a library location that is referenced by books or copies.",
        ) from error
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not delete the library location because of a database error.",
        ) from error
