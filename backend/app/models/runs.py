from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.locations import Location
    from app.models.users import User


class Run(Base):
    __tablename__ = "runs"
    __table_args__ = (
        CheckConstraint(
            "(is_active and ended_at is null) or (not is_active and ended_at is not null)",
            name="runs_active_matches_ended",
        ),
        CheckConstraint("last_lat is null or last_lat between -90 and 90", name="runs_last_lat_range"),
        CheckConstraint("last_lng is null or last_lng between -180 and 180", name="runs_last_lng_range"),
        Index("ix_runs_rider_active", "rider_id", "is_active"),
        Index(
            "uq_runs_one_active_per_rider",
            "rider_id",
            unique=True,
            postgresql_where=text("is_active"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    rider_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    last_lat: Mapped[float | None] = mapped_column()
    last_lng: Mapped[float | None] = mapped_column()
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    rider: Mapped["User"] = relationship(back_populates="runs")
    locations: Mapped[list["Location"]] = relationship(back_populates="run")
