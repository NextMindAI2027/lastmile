"""Create geolocation zones and their assignments to registered users.

Revision ID: 20261224_0027
Revises: 20261224_0026
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0027"
down_revision = "20261224_0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "geolocationzone",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("geometry_type", sa.String(length=20), nullable=False, server_default="Polygon"),
        sa.Column("geojson", sa.JSON(), nullable=False),
        sa.Column("created_by_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_geolocationzone_created_at", "geolocationzone", ["created_at"])
    op.create_table(
        "user_geolocation_zones",
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("zone_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["zone_id"], ["geolocationzone.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "zone_id"),
    )
    op.create_index(
        "ix_user_geolocation_zones_zone_id",
        "user_geolocation_zones",
        ["zone_id"],
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE geolocationzone ADD COLUMN geom geometry(Geometry, 4326)")
        op.execute(
            "CREATE INDEX ix_geolocationzone_geom ON geolocationzone USING GIST (geom)"
        )


def downgrade() -> None:
    op.drop_table("user_geolocation_zones")
    op.drop_table("geolocationzone")
