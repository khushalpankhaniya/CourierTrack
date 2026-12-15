from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import FailureReason, ParcelStatus, enum_values

if TYPE_CHECKING:
    from app.models.parcels import Parcel


class ParcelEvent(Base):
    __tablename__ = "parcel_events"
    __table_args__ = (
        CheckConstraint("to_status <> 'failed' or reason is not null", name="events_failed_needs_reason"),
        CheckConstraint("reason is distinct from 'other' or note is not null", name="events_other_needs_note"),
        Index("ix_parcel_events_parcel_created", "parcel_id", "created_at"),
        Index("ix_parcel_events_status_created", "to_status", "created_at"),
        Index("ix_parcel_events_user_id", "user_id"),
        Index("ix_parcel_events_rider_id", "rider_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    parcel_id: Mapped[int] = mapped_column(ForeignKey("parcels.id", ondelete="RESTRICT"), nullable=False)
    from_status: Mapped[ParcelStatus | None] = mapped_column(
        Enum(ParcelStatus, name="parcel_status", values_callable=enum_values)
    )
    to_status: Mapped[ParcelStatus] = mapped_column(
        Enum(ParcelStatus, name="parcel_status", values_callable=enum_values),
        nullable=False,
    )
    rider_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    reason: Mapped[FailureReason | None] = mapped_column(
        Enum(FailureReason, name="failure_reason", values_callable=enum_values)
    )
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    parcel: Mapped["Parcel"] = relationship(back_populates="events")
