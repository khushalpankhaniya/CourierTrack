import pytest

from app.models.enums import UserRole
from app.models.users import User
from app.scripts import create_admin
from app.scripts.create_admin import create_admin_user


def test_create_admin_creates_once_and_refuses_duplicate_email_or_phone(db_session):
    admin = create_admin_user(
        db_session,
        name="First Admin",
        email="OWNER@EXAMPLE.COM",
        phone="6123456789",
    )
    assert admin.email == "owner@example.com"
    assert admin.role is UserRole.ADMIN
    assert admin.status == "active"
    assert not hasattr(admin, "password_hash")

    with pytest.raises(ValueError, match="email"):
        create_admin_user(
            db_session,
            name="Other Admin",
            email="owner@example.com",
            phone="6123456780",
        )
    with pytest.raises(ValueError, match="(?i)phone"):
        create_admin_user(
            db_session,
            name="Other Admin",
            email="other@example.com",
            phone="6123456789",
        )

    assert db_session.query(User).count() == 1


def test_admin_phone_requires_indian_mobile_prefix(db_session):
    with pytest.raises(ValueError, match="(?i)phone"):
        create_admin_user(
            db_session,
            name="Bad Phone",
            email="bad@example.com",
            phone="5123456789",
        )


def test_admin_command_returns_one_for_duplicate_email(
    db_session, monkeypatch, capsys
):
    create_admin_user(
        db_session,
        name="Existing Admin",
        email="existing@example.com",
        phone="6123456789",
    )
    monkeypatch.setattr(create_admin, "SessionLocal", lambda: db_session)

    exit_code = create_admin.main(
        [
            "--name",
            "Duplicate Admin",
            "--email",
            "EXISTING@example.com",
            "--phone",
            "6123456780",
        ]
    )

    assert exit_code == 1
    assert "already exists" in capsys.readouterr().err
