"""Register version 1.7.0 in version_history.

Revision ID: 20261224_0025
Revises: 20261224_0024
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0025"
down_revision = "20261224_0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    history_table = sa.table(
        "version_history",
        sa.column("version", sa.String),
        sa.column("semantic_version", sa.String),
        sa.column("build_date", sa.String),
        sa.column("change_type", sa.String),
        sa.column("title", sa.String),
        sa.column("changes", sa.JSON),
    )
    op.bulk_insert(
        history_table,
        [
            {
                "version": "2026.12.24_1.7.0",
                "semantic_version": "1.7.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Barrios del casco urbano de Puente Nacional",
                "changes": [
                    "Se agregaron los barrios del casco urbano de Puente Nacional, "
                    "Santander, en la localidad Casco urbano.",
                    "Se incluyeron las variantes de nombres de barrios de la lista fuente.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.7.0'")
