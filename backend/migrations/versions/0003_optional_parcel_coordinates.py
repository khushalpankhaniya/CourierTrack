"""Allow address-only parcels without destination coordinates."""

import sqlalchemy as sa
from alembic import op

revision = "0003_optional_parcel_coordinates"
down_revision = "0002_auth_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Keep coordinates optional as a pair; existing parcel locations remain unchanged."""
    op.drop_constraint("parcels_dest_range", "parcels", type_="check")
    op.alter_column("parcels", "dest_lat", existing_type=sa.Float(), nullable=True)
    op.alter_column("parcels", "dest_lng", existing_type=sa.Float(), nullable=True)
    op.create_check_constraint(
        "parcels_dest_range",
        "parcels",
        "(dest_lat is null and dest_lng is null) or "
        "(dest_lat between -90 and 90 and dest_lng between -180 and 180)",
    )


def downgrade() -> None:
    """Refuse downgrade rather than invent coordinates for address-only parcels."""
    bind = op.get_bind()
    missing_coordinates = bind.scalar(
        sa.text("SELECT count(*) FROM parcels WHERE dest_lat IS NULL OR dest_lng IS NULL")
    )
    if missing_coordinates:
        raise RuntimeError(
            "Cannot downgrade while address-only parcels exist; provide coordinates before downgrading."
        )

    op.drop_constraint("parcels_dest_range", "parcels", type_="check")
    op.alter_column("parcels", "dest_lat", existing_type=sa.Float(), nullable=False)
    op.alter_column("parcels", "dest_lng", existing_type=sa.Float(), nullable=False)
    op.create_check_constraint(
        "parcels_dest_range",
        "parcels",
        "dest_lat between -90 and 90 and dest_lng between -180 and 180",
    )
