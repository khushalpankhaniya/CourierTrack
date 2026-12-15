import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core.config import settings
from app.models.enums import UserStatus
from app.models.login_codes import LoginCode
from app.models.sessions import Session
from app.models.users import User


def code_digest(code: str) -> str:
    """HMAC the short code so a database leak does not expose usable login codes."""
    return hmac.new(
        settings.code_hash_secret.encode(),
        code.encode(),
        hashlib.sha256,
    ).hexdigest()


def verify_code(code: str, expected_digest: str) -> bool:
    """Compare code digests in constant time to avoid timing-based guesses."""
    return hmac.compare_digest(code_digest(code), expected_digest)


def create_access_token(user: User, *, now: datetime | None = None) -> str:
    """Sign the short-lived access credential; the database remains authoritative for role/status."""
    issued_at = now or datetime.now(UTC)
    expires_at = issued_at + timedelta(minutes=settings.access_ttl_min)
    return jwt.encode(
        {"sub": str(user.id), "role": user.role.value, "iat": issued_at, "exp": expires_at},
        settings.jwt_secret,
        algorithm="HS256",
    )


def create_session(
    db: DbSession,
    user: User,
    *,
    ip: str | None,
    user_agent: str | None,
    now: datetime | None = None,
) -> tuple[Session, str]:
    """Persist only a hash of the random refresh secret and return the secret once for its cookie."""
    issued_at = now or datetime.now(UTC)
    refresh_secret = secrets.token_urlsafe(48)
    auth_session = Session(
        user_id=user.id,
        refresh_hash=hashlib.sha256(refresh_secret.encode()).hexdigest(),
        expires_at=issued_at + timedelta(days=settings.refresh_ttl_days),
        ip=ip,
        user_agent=user_agent,
    )
    db.add(auth_session)
    db.flush()
    return auth_session, refresh_secret


def hash_refresh_secret(secret: str) -> str:
    """Derive the lookup key stored for an opaque refresh-cookie secret."""
    return hashlib.sha256(secret.encode()).hexdigest()


def revoke_session_chain(db: DbSession, starting_session: Session, now: datetime) -> None:
    """Revoke every rotated session connected to a refresh credential that was replayed."""
    sessions = list(
        db.scalars(select(Session).where(Session.user_id == starting_session.user_id).with_for_update())
    )
    # Traverse replacement links both ways to revoke the entire rotation chain.
    linked: dict[int, set[int]] = {}
    for auth_session in sessions:
        linked.setdefault(auth_session.id, set())
        if auth_session.replaced_by is not None:
            linked[auth_session.id].add(auth_session.replaced_by)
            linked.setdefault(auth_session.replaced_by, set()).add(auth_session.id)

    chain_ids = {starting_session.id}
    pending = [starting_session.id]
    while pending:
        current_id = pending.pop()
        for related_id in linked.get(current_id, ()):
            if related_id not in chain_ids:
                chain_ids.add(related_id)
                pending.append(related_id)

    for auth_session in sessions:
        if auth_session.id in chain_ids and auth_session.revoked_at is None:
            auth_session.revoked_at = now


def find_active_login_code(db: DbSession, user_id: int, now: datetime) -> LoginCode | None:
    """Lock and return the newest code that is unused, unexpired, and below its attempt limit."""
    return db.scalar(
        select(LoginCode)
        .where(
            LoginCode.user_id == user_id,
            LoginCode.used_at.is_(None),
            LoginCode.expires_at > now,
            LoginCode.attempts < 5,
        )
        .order_by(LoginCode.created_at.desc(), LoginCode.id.desc())
        .with_for_update()
        .limit(1)
    )


def active_user_by_email(db: DbSession, email: str) -> User | None:
    """Lock a matching account during auth changes and return it only when active."""
    user = db.scalar(select(User).where(User.email == email.lower()).with_for_update())
    if user is None or user.status != UserStatus.ACTIVE:
        return None
    return user
