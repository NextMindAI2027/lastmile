"""Add department/city metadata to geolocation zones and islocal flag to users.

Revision ID: 20261225_0045
Revises: 20261224_0044
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0045"
down_revision = "20261224_0044"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "geolocationzone",
        sa.Column("department", sa.String(length=120), nullable=False, server_default=""),
    )
    op.add_column(
        "geolocationzone",
        sa.Column("city", sa.String(length=120), nullable=False, server_default=""),
    )
    op.add_column(
        "users",
        sa.Column("islocal", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.execute(
        "UPDATE users SET islocal = TRUE WHERE EXISTS ("
        "SELECT 1 FROM user_geolocation_zones "
        "WHERE user_geolocation_zones.user_id = users.id)"
    )


def downgrade() -> None:
    op.drop_column("users", "islocal")
    op.drop_column("geolocationzone", "city")
    op.drop_column("geolocationzone", "department")
