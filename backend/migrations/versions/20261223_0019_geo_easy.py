"""Add PostGIS delivery geofence column and spatial index to shipments.

Revision ID: 20261223_0019
Revises: 20261223_0018
Create Date: 2026-12-23
"""
from __future__ import annotations

from alembic import op


revision = "20261223_0019"
down_revision = "20261223_0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute(
        "ALTER TABLE shipments "
        "ADD COLUMN IF NOT EXISTS delivery_geofence geometry(Polygon, 4326)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_shipments_delivery_geofence "
        "ON shipments USING GIST (delivery_geofence)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_shipments_delivery_geofence")
    op.execute("ALTER TABLE shipments DROP COLUMN IF EXISTS delivery_geofence")
