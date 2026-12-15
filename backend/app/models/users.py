from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.core.database import Base
from app.models.enums import UserRole, UserStatus, enum_values

if TYPE_CHECKING:
    from app.models.login_codes import LoginCode
    from app.models.runs import Run
    from app.models.sessions import Session


class User(Base):
    """CourierTrack account; status controls eligibility while role controls authorization."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(r"email ~* '^[^@]+@[^@]+\.[^@]+$'", name="users_email_format"),
        CheckConstraint(r"phone ~ '^[6-9][0-9]{9}$'", name="users_phone_format"),
        UniqueConstraint("phone", name="uq_users_phone"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    phone: Mapped[str] = mapped_column(String(10), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role", values_callable=enum_values),
        nullable=False,
    )
    status: Mapped[UserStatus] = mapped_column(
        Enum(UserStatus, name="user_status", values_callable=enum_values),
        nullable=False,
        default=UserStatus.INVITED,
        server_default=UserStatus.INVITED.value,
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    invited_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    runs: Mapped[list["Run"]] = relationship(back_populates="rider")
    inviter: Mapped["User | None"] = relationship(remote_side="User.id", foreign_keys=[invited_by])
    login_codes: Mapped[list["LoginCode"]] = relationship(back_populates="user")
    sessions: Mapped[list["Session"]] = relationship(back_populates="user")

    @validates("email")
    def normalize_email(self, _key: str, value: str) -> str:
        """Normalize before persistence so lookups and case-insensitive uniqueness agree."""
        return value.strip().lower()


Index("uq_users_email_lower", func.lower(User.email), unique=True)
