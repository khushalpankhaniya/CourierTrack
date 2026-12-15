import sys

from sqlalchemy import or_, select

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.enums import UserRole, UserStatus
from app.models.users import User

SEED_USERS = (
    ("Demo Admin", "demo.admin@example.test", "6123456000", UserRole.ADMIN),
    ("Demo Rider", "demo.rider@example.test", "6123456001", UserRole.RIDER),
)


def main() -> int:
    """Create local-only demo accounts idempotently; never seed a production database."""
    if settings.env.lower() == "production":
        print("The seed command is local-only and cannot run in production.", file=sys.stderr)
        return 1

    with SessionLocal() as db:
        for name, email, phone, role in SEED_USERS:
            existing = db.scalar(
                select(User).where(or_(User.email == email, User.phone == phone))
            )
            if existing is None:
                db.add(
                    User(
                        name=name,
                        email=email,
                        phone=phone,
                        role=role,
                        status=UserStatus.ACTIVE,
                    )
                )
        db.commit()
    print("Local demo users are ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
