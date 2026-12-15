from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.models.enums import UserRole
from app.models.login_codes import LoginCode
from app.models.sessions import Session as UserSession


def _request_code(client, email: str, headers: dict[str, str]):
    return client.post("/auth/code/request", json={"email": email}, headers=headers)


def _verify(client, email: str, code: str, headers: dict[str, str]):
    return client.post("/auth/code/verify", json={"email": email, "code": code}, headers=headers)


def test_code_request_has_same_response_for_all_account_statuses(
    client, db_session, make_user, monkeypatch, origin_headers
):
    sent = []
    monkeypatch.setattr("app.services.email.send_email", lambda *args: sent.append(args))
    active = make_user(email="active@example.com", status="active")
    make_user(email="invited@example.com", status="invited", phone="6123456780")
    make_user(email="deactivated@example.com", status="deactivated", phone="6123456781")

    responses = [
        _request_code(client, "unknown@example.com", origin_headers),
        _request_code(client, active.email, origin_headers),
        _request_code(client, "invited@example.com", origin_headers),
        _request_code(client, "deactivated@example.com", origin_headers),
    ]

    assert [response.status_code for response in responses] == [200] * 4
    assert all(response.json() == responses[0].json() for response in responses)
    assert len(sent) == 1
    assert db_session.scalar(select(LoginCode).where(LoginCode.user_id == active.id)) is not None
    assert db_session.scalar(select(LoginCode).where(LoginCode.user_id != active.id)) is None


def test_code_verification_tracks_failures_expires_and_consumes_codes(
    client, db_session, make_user, monkeypatch, origin_headers
):
    unknown = _verify(client, "unknown@example.com", "000000", origin_headers)
    assert unknown.status_code == 400
    assert unknown.json()["detail"]["code"] == "INVALID_CODE"

    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "123456")
    user = make_user(email="verify@example.com")
    _request_code(client, user.email, origin_headers)

    for _ in range(4):
        response = _verify(client, user.email, "000000", origin_headers)
        assert response.status_code == 400
        assert response.json()["detail"]["code"] == "INVALID_CODE"
    code = db_session.scalar(select(LoginCode).where(LoginCode.user_id == user.id))
    assert code is not None and code.attempts == 4

    fifth = _verify(client, user.email, "000000", origin_headers)
    assert fifth.status_code == 400
    assert code.attempts == 5
    assert _verify(client, user.email, "123456", origin_headers).status_code == 400


def test_correct_code_sets_cookies_and_used_or_expired_codes_fail(
    client, db_session, make_user, monkeypatch, origin_headers
):
    assert client.get("/me").status_code == 401
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "246810")
    user = make_user(email="login@example.com")
    _request_code(client, user.email, origin_headers)

    response = _verify(client, user.email, "246810", origin_headers)
    assert response.status_code == 200
    assert "access_token" in response.cookies
    assert "refresh_token" in response.cookies
    assert response.cookies["access_token"]
    assert response.cookies["refresh_token"]
    set_cookies = response.headers.get_list("set-cookie")
    assert any("access_token=" in value and "HttpOnly" in value and "SameSite=lax" in value for value in set_cookies)
    assert any("refresh_token=" in value and "Path=/auth" in value for value in set_cookies)
    assert client.get("/me").json() == {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role.value,
    }
    assert _verify(client, user.email, "246810", origin_headers).status_code == 400

    expired_user = make_user(email="expired@example.com", phone="6123456782")
    _request_code(client, expired_user.email, origin_headers)
    code = db_session.scalar(select(LoginCode).where(LoginCode.user_id == expired_user.id))
    assert code is not None
    code.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.flush()
    assert _verify(client, expired_user.email, "246810", origin_headers).status_code == 400


def test_new_code_invalidates_old_and_resend_is_suppressed(
    client, db_session, make_user, monkeypatch, origin_headers
):
    sent = []
    monkeypatch.setattr("app.services.email.send_email", lambda *args: sent.append(args))
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "135790")
    user = make_user(email="resend@example.com")

    _request_code(client, user.email, origin_headers)
    first = db_session.scalar(select(LoginCode).where(LoginCode.user_id == user.id))
    assert first is not None
    first.created_at -= timedelta(seconds=61)
    db_session.flush()
    _request_code(client, user.email, origin_headers)
    codes = list(db_session.scalars(select(LoginCode).where(LoginCode.user_id == user.id)))
    assert len(codes) == 2
    assert codes[0].used_at is not None

    response = _request_code(client, user.email, origin_headers)
    assert response.status_code == 200
    assert len(sent) == 2
    assert len(list(db_session.scalars(select(LoginCode).where(LoginCode.user_id == user.id)))) == 2


def test_me_reloads_user_status_on_every_request(client, make_user, origin_headers, monkeypatch):
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "112233")
    user = make_user(email="deactivate@example.com")
    _request_code(client, user.email, origin_headers)
    assert _verify(client, user.email, "112233", origin_headers).status_code == 200
    assert client.get("/me").status_code == 200
    user.status = "deactivated"
    assert client.get("/me").status_code == 401
    assert client.get("/me", cookies={}).status_code == 401


def test_refresh_rotates_and_replay_revokes_the_session_chain(
    client, db_session, make_user, origin_headers, monkeypatch
):
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "998877")
    user = make_user(email="refresh@example.com")
    _request_code(client, user.email, origin_headers)
    _verify(client, user.email, "998877", origin_headers)
    old_refresh = client.cookies.get("refresh_token")
    rotated = client.post("/auth/refresh", headers=origin_headers)
    assert rotated.status_code == 200
    new_refresh = client.cookies.get("refresh_token")
    assert new_refresh and new_refresh != old_refresh

    replay = client.post("/auth/refresh", headers=origin_headers, cookies={"refresh_token": old_refresh})
    assert replay.status_code == 401
    assert client.post("/auth/refresh", headers=origin_headers, cookies={"refresh_token": new_refresh}).status_code == 401
    sessions = list(db_session.scalars(select(UserSession).where(UserSession.user_id == user.id)))
    assert all(session.revoked_at is not None for session in sessions)


def test_expired_refresh_fails_and_logout_revokes_and_clears_cookies(
    client, db_session, make_user, origin_headers, monkeypatch
):
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "776655")
    user = make_user(email="logout@example.com")
    _request_code(client, user.email, origin_headers)
    _verify(client, user.email, "776655", origin_headers)
    refresh = client.cookies.get("refresh_token")
    session = db_session.scalar(select(UserSession).where(UserSession.user_id == user.id))
    assert session is not None

    session.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.flush()
    assert client.post("/auth/refresh", headers=origin_headers, cookies={"refresh_token": refresh}).status_code == 401
    session.expires_at = datetime.now(UTC) + timedelta(days=1)
    db_session.flush()
    logout = client.post("/auth/logout", headers=origin_headers)
    assert logout.status_code == 200
    assert client.cookies.get("access_token") is None
    assert client.cookies.get("refresh_token") is None
    assert session.revoked_at is not None


def test_role_dependencies_reject_the_other_role(client, make_user, origin_headers, monkeypatch):
    monkeypatch.setattr(settings, "env", "dev")
    monkeypatch.setattr(settings, "dev_fixed_code", "445566")
    rider = make_user(email="rider@example.com", role=UserRole.RIDER)
    _request_code(client, rider.email, origin_headers)
    _verify(client, rider.email, "445566", origin_headers)
    assert client.get("/test/admin").status_code == 403
    assert client.get("/test/rider").status_code == 200

    admin = make_user(email="admin@example.com", phone="6123456780", role=UserRole.ADMIN)
    _request_code(client, admin.email, origin_headers)
    _verify(client, admin.email, "445566", origin_headers)
    assert client.get("/test/rider").status_code == 403


def test_non_get_requests_require_exact_frontend_origin(client, origin_headers):
    response = client.post("/auth/code/request", json={"email": "nobody@example.com"}, headers={"Origin": "https://evil.example"})
    assert response.status_code == 403


def test_email_uniqueness_is_case_insensitive(db_session):
    db_session.execute(
        text(
            "INSERT INTO users (name, email, phone, role, status) "
            "VALUES ('first', 'a@x.com', '6123456789', 'admin', 'active')"
        )
    )

    with pytest.raises(IntegrityError):
        db_session.execute(
            text(
                "INSERT INTO users (name, email, phone, role, status) "
                "VALUES ('second', 'A@x.com', '6123456782', 'admin', 'active')"
            )
        )
