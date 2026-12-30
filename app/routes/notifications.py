"""Authenticated in-app notifications."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_student
from app.models.notification import Notification
from app.models.student import Student
from app.schemas.book_request import NotificationResponse


router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/", response_model=list[NotificationResponse])
def list_notifications(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> list[Notification]:
    try:
        return (
            db.query(Notification)
            .filter(
                Notification.recipient_student_id == current_student.student_id
            )
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .limit(100)
            .all()
        )
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not retrieve notifications because of a database error.",
        ) from error


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> Notification:
    try:
        notification = (
            db.query(Notification)
            .filter(
                Notification.id == notification_id,
                Notification.recipient_student_id == current_student.student_id,
            )
            .with_for_update()
            .first()
        )
        if notification is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found.",
            )
        if notification.read_at is None:
            notification.read_at = datetime.now()
            db.commit()
            db.refresh(notification)
        return notification
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not mark the notification as read because of a database error.",
        ) from error


@router.patch("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
) -> None:
    try:
        (
            db.query(Notification)
            .filter(
                Notification.recipient_student_id == current_student.student_id,
                Notification.read_at.is_(None),
            )
            .update(
                {Notification.read_at: datetime.now()},
                synchronize_session=False,
            )
        )
        db.commit()
    except SQLAlchemyError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not mark notifications as read because of a database error.",
        ) from error
