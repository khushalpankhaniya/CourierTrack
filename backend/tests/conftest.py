import os
import uuid
from collections.abc import Generator
from typing import Annotated

import pytest
from fastapi import Depends
from sqlalchemy import create_engine, delete
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CheckConstraint
from starlette.testclient import TestClient

import app.models
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.deps import require_admin, require_rider
from app.core.rate_limit import reset_rate_limits
from app.main import app
from app.models.enums import UserRole
from app.models.login_codes import LoginCode
from app.models.sessions import Session as AuthSession
from app.models.users import User


def admin_probe(user: Annotated[User, Depends(require_admin)]) -> dict[str, int]:
    return {"id": user.id}


def rider_probe(user: Annotated[User, Depends(require_rider)]) -> dict[str, int]:
    return {"id": user.id}


app.add_api_route("/test/admin", admin_probe, methods=["GET"])
app.add_api_route("/test/rider", rider_probe, methods=["GET"])


@compiles(CheckConstraint, "sqlite")
def compile_portable_auth_checks(constraint: CheckConstraint, compiler, **kwargs) -> str:
    if constraint.name in {"users_email_format", "users_phone_format"}:
        return "CHECK (1 = 1)"
    return compiler.visit_check_constraint(constraint, **kwargs)


@pytest.fixture(scope="session")
def test_engine() -> Generator[Engine, None, None]:
    database_url = os.getenv("TEST_DATABASE_URL")
    if not database_url:
        engine = create_engine(
            "sqlite+pysqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(
            engine,
            tables=[User.__table__, LoginCode.__table__, AuthSession.__table__],
        )
        yield engine
        engine.dispose()
        return

    url = make_url(database_url)
    if url.get_backend_name() != "postgresql" or "test" not in (url.database or "").lower():
        pytest.fail("TEST_DATABASE_URL must point to a PostgreSQL database with 'test' in its name.")

    schema = f"test_auth_{uuid.uuid4().hex}"
    admin_engine = create_engine(database_url)
    with admin_engine.begin() as connection:
        connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')

    engine = create_engine(database_url, connect_args={"options": f"-csearch_path={schema}"})
    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)
    engine.dispose()
    with admin_engine.begin() as connection:
        connection.exec_driver_sql(f'DROP SCHEMA "{schema}" CASCADE')
    admin_engine.dispose()


@pytest.fixture
def db_session(test_engine: Engine) -> Generator[Session, None, None]:
    with test_engine.begin() as connection:
        connection.execute(delete(AuthSession))
        connection.execute(delete(LoginCode))
        connection.execute(delete(User))
    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db_session: Session) -> Generator[TestClient, None, None]:
    app.dependency_overrides[get_db] = lambda: db_session
    reset_rate_limits()
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def make_user(db_session: Session):
    def create(
        *,
        email: str = "person@example.com",
        role: UserRole = UserRole.ADMIN,
        status: str = "active",
        name: str = "Test Person",
        phone: str = "6123456789",
    ) -> User:
        user = User(name=name, email=email, phone=phone, role=role, status=status)
        db_session.add(user)
        db_session.flush()
        return user

    return create


@pytest.fixture
def origin_headers() -> dict[str, str]:
    return {"Origin": settings.frontend_origin}
