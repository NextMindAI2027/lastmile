"""Backfill department/city for geolocation zones created before version 1.14.0.

Revision ID: 20261225_0047
Revises: 20261225_0046
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0047"
down_revision = "20261225_0046"
branch_labels = None
depends_on = None

_BACKFILL = (
    (
        "Santander",
        "Puente Nacional",
        "lower(filename) = 'puentenacional.geojson' or lower(name) = 'puente nacional'",
    ),
    (
        "Antioquia",
        "Medellín",
        "lower(filename) = 'comuna10lacandelariomedellin.geojson'",
    ),
)


def upgrade() -> None:
    for department, city, condition in _BACKFILL:
        op.execute(
            sa.text(
                "UPDATE geolocationzone "
                "SET department = :department, city = :city "
                "WHERE (coalesce(department, '') = '' OR coalesce(city, '') = '') "
                f"AND ({condition})"
            ).bindparams(department=department, city=city)
        )


def downgrade() -> None:
    pass
