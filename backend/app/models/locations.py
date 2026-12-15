from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    REAL,
    BigInteger,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.runs import Run


class Location(Base):
    __tablename__ = "locations"
    __table_args__ = (
        CheckConstraint("lat between -90 and 90 and lng between -180 and 180", name="locations_range"),
        CheckConstraint("accuracy_m is null or accuracy_m >= 0", name="locations_accuracy_non_negative"),
        Index("ix_locations_run_recorded", "run_id", "recorded_at"),
        Index("ix_locations_recorded_at", "recorded_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id", ondelete="RESTRICT"), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy_m: Mapped[float | None] = mapped_column(REAL)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    run: Mapped["Run"] = relationship(back_populates="locations")
