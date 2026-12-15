from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Sequence,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import FailureReason, ParcelStatus, enum_values

if TYPE_CHECKING:
    from app.models.parcel_events import ParcelEvent
    from app.models.runs import Run
    from app.models.users import User

parcel_tracking_seq = Sequence("parcel_tracking_seq", metadata=Base.metadata)


class Parcel(Base):
    __tablename__ = "parcels"
    __table_args__ = (
        CheckConstraint(r"tracking_id ~ '^CT-[0-9]{6,}$'", name="parcels_tracking_id_format"),
        CheckConstraint(
            r"sender_phone ~ '^[6-9][0-9]{9}$' and receiver_phone ~ '^[6-9][0-9]{9}$'",
            name="parcels_phone_format",
        ),
        CheckConstraint("weight_kg > 0 and weight_kg <= 50", name="parcels_weight_range"),
        CheckConstraint("price_paise >= 0", name="parcels_price_non_negative"),
        CheckConstraint(
            "(dest_lat is null and dest_lng is null) or "
            "(dest_lat between -90 and 90 and dest_lng between -180 and 180)",
            name="parcels_dest_range",
        ),
        CheckConstraint("otp_attempts between 0 and 3", name="parcels_otp_attempts_range"),
        CheckConstraint("otp_code is null or otp_code ~ '^[0-9]{4}$'", name="parcels_otp_format"),
        CheckConstraint(
            "status not in ('assigned','out_for_delivery') or rider_id is not null",
            name="parcels_rider_required",
        ),
        CheckConstraint(
            "status <> 'out_for_delivery' or (run_id is not null and otp_code is not null)",
            name="parcels_out_needs_run_and_otp",
        ),
        CheckConstraint(
            "status not in ('created','assigned') or (run_id is null and otp_code is null)",
            name="parcels_before_run_clean",
        ),
        CheckConstraint(
            "status not in ('delivered','failed') or otp_code is null",
            name="parcels_otp_cleared_when_done",
        ),
        CheckConstraint("status <> 'failed' or failure_reason is not null", name="parcels_failed_needs_reason"),
        CheckConstraint(
            "status in ('failed','returned','cancelled') or failure_reason is null",
            name="parcels_reason_only_after_failure",
        ),
        CheckConstraint(
            "failure_reason is distinct from 'other' or failure_note is not null",
            name="parcels_other_needs_note",
        ),
        UniqueConstraint("tracking_id", name="uq_parcels_tracking_id"),
        UniqueConstraint("tracking_token", name="uq_parcels_tracking_token"),
        Index("ix_parcels_rider_status", "rider_id", "status"),
        Index("ix_parcels_rider_stop_order", "rider_id", "stop_order"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tracking_id: Mapped[str] = mapped_column(String(20), nullable=False)
    tracking_token: Mapped[str] = mapped_column(String(128), nullable=False)
    sender_name: Mapped[str] = mapped_column(String(100), nullable=False)
    sender_phone: Mapped[str] = mapped_column(String(10), nullable=False)
    receiver_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    receiver_phone: Mapped[str] = mapped_column(String(10), nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    dest_lat: Mapped[float | None] = mapped_column(nullable=True)
    dest_lng: Mapped[float | None] = mapped_column(nullable=True)
    weight_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), nullable=False)
    price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[ParcelStatus] = mapped_column(
        Enum(ParcelStatus, name="parcel_status", values_callable=enum_values),
        nullable=False,
        default=ParcelStatus.CREATED,
        server_default=ParcelStatus.CREATED.value,
        index=True,
    )
    rider_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    run_id: Mapped[int | None] = mapped_column(ForeignKey("runs.id", ondelete="RESTRICT"), index=True)
    stop_order: Mapped[int | None] = mapped_column(Integer)
    otp_code: Mapped[str | None] = mapped_column(String(4))
    otp_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    failure_reason: Mapped[FailureReason | None] = mapped_column(
        Enum(FailureReason, name="failure_reason", values_callable=enum_values)
    )
    failure_note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    rider: Mapped["User | None"] = relationship(foreign_keys=[rider_id])
    creator: Mapped["User"] = relationship(foreign_keys=[created_by])
    run: Mapped["Run | None"] = relationship()
    events: Mapped[list["ParcelEvent"]] = relationship(back_populates="parcel")
