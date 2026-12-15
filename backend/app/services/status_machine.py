from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.enums import FailureReason, ParcelStatus
from app.models.parcel_events import ParcelEvent
from app.models.parcels import Parcel
from app.models.users import User

ALLOWED: dict[ParcelStatus, set[ParcelStatus]] = {
    ParcelStatus.CREATED: {ParcelStatus.ASSIGNED, ParcelStatus.CANCELLED},
    ParcelStatus.ASSIGNED: {
        ParcelStatus.ASSIGNED,
        ParcelStatus.OUT_FOR_DELIVERY,
        ParcelStatus.CANCELLED,
    },
    ParcelStatus.OUT_FOR_DELIVERY: {ParcelStatus.DELIVERED, ParcelStatus.FAILED},
    ParcelStatus.FAILED: {ParcelStatus.ASSIGNED, ParcelStatus.RETURNED},
    ParcelStatus.DELIVERED: set(),
    ParcelStatus.RETURNED: set(),
    ParcelStatus.CANCELLED: set(),
}

_EXTRA_FIELDS = {
    "rider_id",
    "run_id",
    "stop_order",
    "otp_code",
    "otp_attempts",
    "failure_reason",
    "failure_note",
}


def is_allowed(from_status: ParcelStatus, to_status: ParcelStatus) -> bool:
    """Return whether the business rules permit a parcel status transition."""
    return to_status in ALLOWED[from_status]


def apply_transition(
    db: Session,
    parcel: Parcel,
    to_status: ParcelStatus,
    user: User,
    *,
    rider_id: int | None = None,
    run_id: int | None = None,
    reason: FailureReason | None = None,
    note: str | None = None,
    extra: dict[str, Any] | None = None,
) -> ParcelEvent:
    """Atomically update a parcel and append its immutable status-history event."""
    current = db.scalar(
        select(Parcel)
        .where(Parcel.id == parcel.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if current is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcel not found.")
    if not is_allowed(current.status, to_status):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ILLEGAL_STATUS_MOVE", "message": "That parcel status change is not allowed."},
        )

    from_status = current.status
    updates = dict(extra or {})
    unexpected_fields = updates.keys() - _EXTRA_FIELDS
    if unexpected_fields:
        raise ValueError(f"Unsupported parcel transition fields: {', '.join(sorted(unexpected_fields))}")
    if rider_id is not None:
        updates["rider_id"] = rider_id
    if run_id is not None:
        updates["run_id"] = run_id
    updates["status"] = to_status

    if to_status == ParcelStatus.ASSIGNED:
        updates.update(
            run_id=None,
            otp_code=None,
            otp_attempts=0,
            failure_reason=None,
            failure_note=None,
        )
    elif to_status in {ParcelStatus.DELIVERED, ParcelStatus.FAILED}:
        updates.update(otp_code=None, otp_attempts=0)
    if reason is not None:
        updates["failure_reason"] = reason
    if note is not None:
        updates["failure_note"] = note

    assigned_rider_id = updates.get("rider_id", current.rider_id)
    if to_status == ParcelStatus.ASSIGNED and assigned_rider_id is None:
        raise ValueError("An assigned parcel must have a rider.")
    if to_status == ParcelStatus.OUT_FOR_DELIVERY and not (
        updates.get("run_id", current.run_id) is not None and updates.get("otp_code", current.otp_code) is not None
    ):
        raise ValueError("An out-for-delivery parcel must have a run and delivery OTP.")
    if to_status == ParcelStatus.FAILED and reason is None and updates.get("failure_reason") is None:
        raise ValueError("A failed parcel must have a failure reason.")
    if (reason == FailureReason.OTHER or updates.get("failure_reason") == FailureReason.OTHER) and not (
        note or updates.get("failure_note")
    ):
        raise ValueError("A failure note is required when the reason is other.")

    db.execute(update(Parcel).where(Parcel.id == current.id).values(**updates))
    for field, value in updates.items():
        setattr(current, field, value)
    event_reason = reason or updates.get("failure_reason")
    event_note = note or updates.get("failure_note")
    event = ParcelEvent(
        parcel_id=current.id,
        from_status=from_status,
        to_status=to_status,
        rider_id=assigned_rider_id,
        reason=event_reason,
        user_id=user.id,
        note=event_note,
    )
    db.add(event)
    db.flush()
    return event
