"""Replace password login with email codes and refresh sessions."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002_auth_foundation"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None

user_status = postgresql.ENUM("invited", "active", "deactivated", name="user_status", create_type=False)


def upgrade() -> None:
    """Replace password/active fields with account status and email-code sessions."""
    bind = op.get_bind()
    user_status.create(bind, checkfirst=True)

    op.add_column("users", sa.Column("status", user_status, nullable=True))
    # Preserve the old account activity state before removing its boolean column.
    op.execute(
        """
        UPDATE users
        SET status = CASE WHEN is_active THEN 'active'::user_status ELSE 'deactivated'::user_status END
        """
    )
    op.alter_column(
        "users",
        "status",
        existing_type=user_status,
        nullable=False,
        server_default="invited",
    )
    op.add_column("users", sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("invited_by", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_users_invited_by_users",
        "users",
        "users",
        ["invited_by"],
        ["id"],
        ondelete="RESTRICT",
    )

    op.drop_constraint("uq_users_email", "users", type_="unique")
    op.drop_column("users", "password_hash")
    op.drop_column("users", "is_active")
    op.execute("UPDATE users SET email = lower(email)")
    op.create_index("uq_users_email_lower", "users", [sa.text("lower(email)")], unique=True)

    op.create_table(
        "login_codes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("code_hash", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("attempts between 0 and 5", name="login_codes_attempts_range"),
    )
    op.create_index("ix_login_codes_user_created", "login_codes", ["user_id", "created_at"])

    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("refresh_hash", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "replaced_by",
            sa.Integer(),
            sa.ForeignKey("sessions.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("ip", sa.String(45), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_used_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("refresh_hash", name="uq_sessions_refresh_hash"),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])


def downgrade() -> None:
    """Restore the old schema shape; the sentinel password hash is intentionally unusable."""
    op.drop_index("ix_sessions_user_id", table_name="sessions")
    op.drop_table("sessions")
    op.drop_index("ix_login_codes_user_created", table_name="login_codes")
    op.drop_table("login_codes")

    op.drop_index("uq_users_email_lower", table_name="users")
    op.drop_constraint("fk_users_invited_by_users", "users", type_="foreignkey")
    op.add_column("users", sa.Column("is_active", sa.Boolean(), nullable=True))
    op.execute("UPDATE users SET is_active = status = 'active'")
    op.alter_column("users", "is_active", nullable=False, server_default=sa.text("true"))
    # The removed password digests cannot be recovered; this sentinel restores schema only.
    op.add_column(
        "users",
        sa.Column("password_hash", sa.Text(), nullable=False, server_default="!disabled!"),
    )
    op.alter_column("users", "password_hash", server_default=None)
    op.drop_column("users", "invited_by")
    op.drop_column("users", "last_login_at")
    op.drop_column("users", "status")
    user_status.drop(op.get_bind(), checkfirst=True)
    op.create_unique_constraint("uq_users_email", "users", ["email"])
