import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limit import rate_limiter
from app.models.enums import UserStatus
from app.models.login_codes import LoginCode
from app.models.sessions import Session as AuthSession
from app.models.users import User
from app.schemas.auth import CodeRequest, CodeVerifyRequest, MessageResponse, UserRead
from app.services import email as email_service
from app.services.auth import (
    active_user_by_email,
    code_digest,
    create_access_token,
    create_session,
    find_active_login_code,
    hash_refresh_secret,
    revoke_session_chain,
    verify_code,
)

router = APIRouter(prefix="/auth", tags=["auth"])
me_router = APIRouter(tags=["auth"])
LOGIN_CODE_MESSAGE = "If this email has an account, a code was sent."


def _client_ip(request: Request) -> str | None:
    """Return the direct client address for audit metadata and request throttling."""
    return request.client.host if request.client else None


def _as_utc(value: datetime) -> datetime:
    """Make naive database timestamps comparable with UTC-aware request timestamps."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def _raise_auth_error(code: str, message: str, code_status: int) -> None:
    """Raise the API's standard structured authentication error response."""
    raise HTTPException(
        status_code=code_status,
        detail={"code": code, "message": message},
    )


def _set_auth_cookies(
    response: Response,
    user: User,
    refresh_secret: str,
) -> None:
    """Issue a short-lived access JWT and a longer-lived opaque refresh cookie."""
    access_ttl = settings.access_ttl_min * 60
    refresh_ttl = settings.refresh_ttl_days * 24 * 60 * 60
    response.set_cookie(
        "access_token",
        create_access_token(user),
        max_age=access_ttl,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        "refresh_token",
        refresh_secret,
        max_age=refresh_ttl,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/auth",
    )


def _clear_auth_cookies(response: Response) -> None:
    """Expire both cookies using the same paths and security flags used to set them."""
    response.delete_cookie(
        "access_token",
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    response.delete_cookie(
        "refresh_token",
        path="/auth",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def _user_read(user: User) -> UserRead:
    """Expose only the public account fields used by the frontend auth context."""
    return UserRead(id=user.id, name=user.name, email=user.email, role=user.role)


@router.post("/code/request", response_model=MessageResponse)
def request_code(
    data: CodeRequest,
    request: Request,
    db: Annotated[DbSession, Depends(get_db)],
) -> MessageResponse:
    """Send a one-time sign-in code when eligible without revealing account existence."""
    email_allowed = rate_limiter.allow(f"request:email:{data.email}", limit=5, window_seconds=60)
    ip = _client_ip(request)
    ip_allowed = rate_limiter.allow(f"request:ip:{ip or 'unknown'}", limit=20, window_seconds=60)
    if not email_allowed or not ip_allowed:
        return MessageResponse(message=LOGIN_CODE_MESSAGE)

    # Keep account lookup outcomes identical so callers cannot discover registered emails.
    user = active_user_by_email(db, str(data.email))
    if user is None:
        return MessageResponse(message=LOGIN_CODE_MESSAGE)

    now = datetime.now(UTC)
    latest = db.scalar(
        select(LoginCode)
        .where(LoginCode.user_id == user.id)
        .order_by(LoginCode.created_at.desc(), LoginCode.id.desc())
        .limit(1)
    )
    if latest is not None and now - _as_utc(latest.created_at) < timedelta(seconds=60):
        return MessageResponse(message=LOGIN_CODE_MESSAGE)

    # Mark older codes consumed so only the newest issued code can ever authenticate.
    for previous in db.scalars(
        select(LoginCode).where(LoginCode.user_id == user.id, LoginCode.used_at.is_(None))
    ):
        previous.used_at = now

    code = (
        settings.dev_fixed_code
        if settings.env == "dev" and settings.dev_fixed_code
        else f"{secrets.randbelow(1_000_000):06d}"
    )
    login_code = LoginCode(
        user_id=user.id,
        code_hash=code_digest(code),
        expires_at=now + timedelta(minutes=settings.code_ttl_min),
        created_at=now,
    )
    db.add(login_code)
    email_service.send_email(
        user.email,
        "Your CourierTrack sign-in code",
        f"Your sign-in code is {code}. It expires in {settings.code_ttl_min} minutes.",
    )
    db.commit()
    return MessageResponse(message=LOGIN_CODE_MESSAGE)


@router.post("/code/verify", response_model=UserRead)
def verify_login_code(
    data: CodeVerifyRequest,
    request: Request,
    response: Response,
    db: Annotated[DbSession, Depends(get_db)],
) -> UserRead:
    """Validate a one-time code, record login time, and establish cookie-backed session."""
    ip = _client_ip(request)
    email_allowed = rate_limiter.allow(f"verify:email:{data.email}", limit=10, window_seconds=60)
    ip_allowed = rate_limiter.allow(f"verify:ip:{ip or 'unknown'}", limit=30, window_seconds=60)
    if not email_allowed or not ip_allowed:
        _raise_auth_error("RATE_LIMITED", "Too many attempts. Try again later.", status.HTTP_429_TOO_MANY_REQUESTS)

    user = active_user_by_email(db, str(data.email))
    now = datetime.now(UTC)
    login_code = find_active_login_code(db, user.id, now) if user is not None else None
    if user is None or login_code is None:
        _raise_auth_error("INVALID_CODE", "The code is invalid or expired.", status.HTTP_400_BAD_REQUEST)

    if not verify_code(data.code, login_code.code_hash):
        # Persist every failure; the shared lookup excludes codes after five attempts.
        login_code.attempts += 1
        db.commit()
        _raise_auth_error("INVALID_CODE", "The code is invalid or expired.", status.HTTP_400_BAD_REQUEST)

    login_code.used_at = now
    user.last_login_at = now
    _, refresh_secret = create_session(
        db,
        user,
        ip=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
        now=now,
    )
    db.commit()
    _set_auth_cookies(response, user, refresh_secret)
    return _user_read(user)


@router.post("/refresh", response_model=MessageResponse)
def refresh_session(
    request: Request,
    response: Response,
    db: Annotated[DbSession, Depends(get_db)],
) -> MessageResponse:
    """Rotate a valid refresh secret and detect replay of a previously rotated secret."""
    refresh_secret = request.cookies.get("refresh_token")
    if not refresh_secret:
        _raise_auth_error("UNAUTHENTICATED", "Authentication required.", status.HTTP_401_UNAUTHORIZED)

    old_session = db.scalar(
        select(AuthSession)
        .where(AuthSession.refresh_hash == hash_refresh_secret(refresh_secret))
        .with_for_update()
    )
    if old_session is None:
        _raise_auth_error("UNAUTHENTICATED", "Authentication required.", status.HTTP_401_UNAUTHORIZED)

    now = datetime.now(UTC)
    if old_session.revoked_at is not None:
        # A revoked refresh credential may have been stolen; invalidate its full lineage.
        revoke_session_chain(db, old_session, now)
        db.commit()
        _raise_auth_error("UNAUTHENTICATED", "Authentication required.", status.HTTP_401_UNAUTHORIZED)

    user = db.get(User, old_session.user_id)
    if _as_utc(old_session.expires_at) <= now or user is None or user.status != UserStatus.ACTIVE:
        old_session.revoked_at = now
        db.commit()
        _raise_auth_error("UNAUTHENTICATED", "Authentication required.", status.HTTP_401_UNAUTHORIZED)

    new_session, new_refresh_secret = create_session(
        db,
        user,
        ip=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
        now=now,
    )
    old_session.replaced_by = new_session.id
    old_session.revoked_at = now
    old_session.last_used_at = now
    db.commit()
    _set_auth_cookies(response, user, new_refresh_secret)
    return MessageResponse(message="Session refreshed.")


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    db: Annotated[DbSession, Depends(get_db)],
) -> MessageResponse:
    """Revoke the browser's refresh session and remove its auth cookies."""
    refresh_secret = request.cookies.get("refresh_token")
    if refresh_secret:
        auth_session = db.scalar(
            select(AuthSession).where(AuthSession.refresh_hash == hash_refresh_secret(refresh_secret))
        )
        if auth_session is not None and auth_session.revoked_at is None:
            auth_session.revoked_at = datetime.now(UTC)
            auth_session.last_used_at = auth_session.revoked_at
            db.commit()
    _clear_auth_cookies(response)
    return MessageResponse(message="Logged out.")


@me_router.get("/me", response_model=UserRead)
def me(user: Annotated[User, Depends(get_current_user)]) -> UserRead:
    """Return the authenticated user's safe profile for initial page-load restoration."""
    return _user_read(user)
