from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session as DbSession

from app.core.config import settings
from app.core.database import get_db
from app.models.enums import UserRole, UserStatus
from app.models.users import User


def _unauthenticated() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": "UNAUTHENTICATED", "message": "Authentication required."},
    )


def get_current_user(
    request: Request,
    db: Annotated[DbSession, Depends(get_db)],
) -> User:
    """Validate the access cookie and load current account state for this request."""
    token = request.cookies.get("access_token")
    if not token:
        raise _unauthenticated()
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, TypeError, ValueError):
        raise _unauthenticated() from None

    # Re-read status on every request so deactivation takes effect immediately.
    user = db.get(User, user_id)
    if user is None or user.status != UserStatus.ACTIVE:
        raise _unauthenticated()
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Restrict a route to authenticated administrator accounts."""
    if user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Admin role required."},
        )
    return user


def require_rider(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Restrict a route to authenticated rider accounts."""
    if user.role != UserRole.RIDER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Rider role required."},
        )
    return user
