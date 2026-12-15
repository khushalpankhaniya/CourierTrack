import argparse
import re
import sys

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.enums import UserRole, UserStatus
from app.models.users import User

PHONE_PATTERN = re.compile(r"^[6-9][0-9]{9}$")


def create_admin_user(
    db: DbSession,
    *,
    name: str,
    email: str,
    phone: str,
) -> User:
    """Validate uniqueness and create an active admin without generating credentials."""
    clean_name = name.strip()
    clean_email = email.strip().lower()
    clean_phone = phone.strip()
    if not clean_name or len(clean_name) > 100:
        raise ValueError("Name must contain 1 to 100 characters.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", clean_email):
        raise ValueError("A valid email address is required.")
    if not PHONE_PATTERN.fullmatch(clean_phone):
        raise ValueError("Phone must be 10 digits and start with 6, 7, 8, or 9.")
    if db.scalar(select(User.id).where(func.lower(User.email) == clean_email)) is not None:
        raise ValueError(f"A user with email {clean_email} already exists.")
    if db.scalar(select(User.id).where(User.phone == clean_phone)) is not None:
        raise ValueError(f"A user with phone {clean_phone} already exists.")

    user = User(
        name=clean_name,
        email=clean_email,
        phone=clean_phone,
        role=UserRole.ADMIN,
        status=UserStatus.ACTIVE,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise ValueError("A user with that email or phone already exists.") from error
    db.refresh(user)
    return user


def main(argv: list[str] | None = None) -> int:
    """CLI entry point; return nonzero with a clear message when creation is refused."""
    parser = argparse.ArgumentParser(description="Create an active CourierTrack administrator.")
    parser.add_argument("--name", required=True)
    parser.add_argument("--email", required=True)
    parser.add_argument("--phone", required=True)
    args = parser.parse_args(argv)

    with SessionLocal() as db:
        try:
            user = create_admin_user(db, name=args.name, email=args.email, phone=args.phone)
        except ValueError as error:
            print(str(error), file=sys.stderr)
            return 1
    print(f"Admin account created for {user.email}.")
    if settings.env == "dev":
        print("Request a sign-in code from the login page; it will be printed by the development email service.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
