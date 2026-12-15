"""Create CourierTrack Lite tables and PostgreSQL constraints."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

user_role = postgresql.ENUM("admin", "rider", name="user_role", create_type=False)
parcel_status = postgresql.ENUM(
    "created",
    "assigned",
    "out_for_delivery",
    "delivered",
    "failed",
    "returned",
    "cancelled",
    name="parcel_status",
    create_type=False,
)
failure_reason = postgresql.ENUM(
    "not_available",
    "wrong_address",
    "refused",
    "phone_unreachable",
    "other",
    name="failure_reason",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    user_role.create(bind, checkfirst=True)
    parcel_status.create(bind, checkfirst=True)
    failure_reason.create(bind, checkfirst=True)
    op.execute(sa.schema.CreateSequence(sa.Sequence("parcel_tracking_seq"), if_not_exists=True))

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("phone", sa.String(10), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", user_role, nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(r"email ~* '^[^@]+@[^@]+\.[^@]+$'", name="users_email_format"),
        sa.CheckConstraint(r"phone ~ '^[6-9][0-9]{9}$'", name="users_phone_format"),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.UniqueConstraint("phone", name="uq_users_phone"),
    )
    op.create_table(
        "runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("rider_id", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("last_lat", sa.Float()),
        sa.Column("last_lng", sa.Float()),
        sa.Column("last_seen_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "(is_active and ended_at is null) or (not is_active and ended_at is not null)",
            name="runs_active_matches_ended",
        ),
        sa.CheckConstraint("last_lat is null or last_lat between -90 and 90", name="runs_last_lat_range"),
        sa.CheckConstraint("last_lng is null or last_lng between -180 and 180", name="runs_last_lng_range"),
        sa.ForeignKeyConstraint(["rider_id"], ["users.id"], ondelete="RESTRICT"),
    )
    op.create_index("ix_runs_rider_active", "runs", ["rider_id", "is_active"])
    op.create_index(
        "uq_runs_one_active_per_rider",
        "runs",
        ["rider_id"],
        unique=True,
        postgresql_where=sa.text("is_active"),
    )

    op.create_table(
        "parcels",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tracking_id", sa.String(20), nullable=False),
        sa.Column("tracking_token", sa.String(128), nullable=False),
        sa.Column("sender_name", sa.String(100), nullable=False),
        sa.Column("sender_phone", sa.String(10), nullable=False),
        sa.Column("receiver_name", sa.String(100), nullable=False),
        sa.Column("receiver_phone", sa.String(10), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("dest_lat", sa.Float(), nullable=False),
        sa.Column("dest_lng", sa.Float(), nullable=False),
        sa.Column("weight_kg", sa.Numeric(8, 3), nullable=False),
        sa.Column("price_paise", sa.Integer(), nullable=False),
        sa.Column("status", parcel_status, server_default="created", nullable=False),
        sa.Column("rider_id", sa.Integer()),
        sa.Column("run_id", sa.Integer()),
        sa.Column("stop_order", sa.Integer()),
        sa.Column("otp_code", sa.String(4)),
        sa.Column("otp_attempts", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("failure_reason", failure_reason),
        sa.Column("failure_note", sa.Text()),
        sa.Column("created_by", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(r"tracking_id ~ '^CT-[0-9]{6,}$'", name="parcels_tracking_id_format"),
        sa.CheckConstraint(
            r"sender_phone ~ '^[6-9][0-9]{9}$' and receiver_phone ~ '^[6-9][0-9]{9}$'",
            name="parcels_phone_format",
        ),
        sa.CheckConstraint("weight_kg > 0 and weight_kg <= 50", name="parcels_weight_range"),
        sa.CheckConstraint("price_paise >= 0", name="parcels_price_non_negative"),
        sa.CheckConstraint("dest_lat between -90 and 90 and dest_lng between -180 and 180", name="parcels_dest_range"),
        sa.CheckConstraint("otp_attempts between 0 and 3", name="parcels_otp_attempts_range"),
        sa.CheckConstraint("otp_code is null or otp_code ~ '^[0-9]{4}$'", name="parcels_otp_format"),
        sa.CheckConstraint(
            "status not in ('assigned','out_for_delivery') or rider_id is not null",
            name="parcels_rider_required",
        ),
        sa.CheckConstraint(
            "status <> 'out_for_delivery' or (run_id is not null and otp_code is not null)",
            name="parcels_out_needs_run_and_otp",
        ),
        sa.CheckConstraint(
            "status not in ('created','assigned') or (run_id is null and otp_code is null)",
            name="parcels_before_run_clean",
        ),
        sa.CheckConstraint(
            "status not in ('delivered','failed') or otp_code is null",
            name="parcels_otp_cleared_when_done",
        ),
        sa.CheckConstraint("status <> 'failed' or failure_reason is not null", name="parcels_failed_needs_reason"),
        sa.CheckConstraint(
            "status in ('failed','returned','cancelled') or failure_reason is null",
            name="parcels_reason_only_after_failure",
        ),
        sa.CheckConstraint(
            "failure_reason is distinct from 'other' or failure_note is not null",
            name="parcels_other_needs_note",
        ),
        sa.ForeignKeyConstraint(["rider_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["run_id"], ["runs.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("tracking_id", name="uq_parcels_tracking_id"),
        sa.UniqueConstraint("tracking_token", name="uq_parcels_tracking_token"),
    )
    op.create_index("ix_parcels_status", "parcels", ["status"])
    op.create_index("ix_parcels_rider_status", "parcels", ["rider_id", "status"])
    op.create_index("ix_parcels_rider_stop_order", "parcels", ["rider_id", "stop_order"])
    op.create_index("ix_parcels_run_id", "parcels", ["run_id"])
    op.create_index("ix_parcels_created_by", "parcels", ["created_by"])
    op.create_index("ix_parcels_receiver_name", "parcels", ["receiver_name"])
    op.execute(
        "CREATE INDEX ix_parcels_rider_active ON parcels (rider_id, stop_order) "
        "WHERE status IN ('assigned', 'out_for_delivery')"
    )

    op.create_table(
        "parcel_events",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("parcel_id", sa.Integer(), nullable=False),
        sa.Column("from_status", parcel_status),
        sa.Column("to_status", parcel_status, nullable=False),
        sa.Column("rider_id", sa.Integer()),
        sa.Column("reason", failure_reason),
        sa.Column("user_id", sa.Integer()),
        sa.Column("note", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("to_status <> 'failed' or reason is not null", name="events_failed_needs_reason"),
        sa.CheckConstraint("reason is distinct from 'other' or note is not null", name="events_other_needs_note"),
        sa.ForeignKeyConstraint(["parcel_id"], ["parcels.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["rider_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="RESTRICT"),
    )
    op.create_index("ix_parcel_events_parcel_created", "parcel_events", ["parcel_id", "created_at"])
    op.create_index("ix_parcel_events_status_created", "parcel_events", ["to_status", "created_at"])
    op.create_index("ix_parcel_events_user_id", "parcel_events", ["user_id"])
    op.create_index("ix_parcel_events_rider_id", "parcel_events", ["rider_id"])

    op.create_table(
        "locations",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("run_id", sa.Integer(), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("accuracy_m", sa.Float(precision=24)),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("lat between -90 and 90 and lng between -180 and 180", name="locations_range"),
        sa.CheckConstraint(
            "accuracy_m is null or accuracy_m >= 0",
            name="locations_accuracy_non_negative",
        ),
        sa.ForeignKeyConstraint(["run_id"], ["runs.id"], ondelete="RESTRICT"),
    )
    op.create_index("ix_locations_run_recorded", "locations", ["run_id", "recorded_at"])
    op.create_index("ix_locations_recorded_at", "locations", ["recorded_at"])

    op.execute(
        """
        CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql
        """
    )
    op.execute("CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at()")
    op.execute("CREATE TRIGGER parcels_updated_at BEFORE UPDATE ON parcels FOR EACH ROW EXECUTE FUNCTION set_updated_at()")


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS parcels_updated_at ON parcels")
    op.execute("DROP TRIGGER IF EXISTS users_updated_at ON users")
    op.execute("DROP FUNCTION IF EXISTS set_updated_at()")
    op.drop_table("locations")
    op.drop_table("parcel_events")
    op.drop_table("parcels")
    op.drop_table("runs")
    op.drop_table("users")
    op.execute(sa.schema.DropSequence(sa.Sequence("parcel_tracking_seq"), if_exists=True))
    failure_reason.drop(op.get_bind(), checkfirst=True)
    parcel_status.drop(op.get_bind(), checkfirst=True)
    user_role.drop(op.get_bind(), checkfirst=True)
