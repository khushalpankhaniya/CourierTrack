import secrets

from sqlalchemy import text
from sqlalchemy.orm import Session


def next_tracking_id(db: Session) -> str:
    """Use PostgreSQL's non-reusable sequence to allocate the public parcel ID."""
    sequence_value = db.scalar(text("SELECT nextval('parcel_tracking_seq')"))
    if sequence_value is None:
        raise RuntimeError("The parcel tracking sequence did not return an ID.")
    return f"CT-{sequence_value:06d}"


def new_tracking_token() -> str:
    """Generate an unguessable secret distinct from the public tracking ID."""
    return secrets.token_urlsafe(32)
