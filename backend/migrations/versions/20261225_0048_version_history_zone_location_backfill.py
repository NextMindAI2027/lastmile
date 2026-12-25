"""Register version 1.14.1 in version_history.

Revision ID: 20261225_0048
Revises: 20261225_0047
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0048"
down_revision = "20261225_0047"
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
                "version": "2026.12.25_1.14.1",
                "semantic_version": "1.14.1",
                "build_date": "2026.12.25",
                "change_type": "PATCH",
                "title": "Backfill de departamento y ciudad en zonas existentes",
                "changes": [
                    "Se completaron departamento y ciudad de las zonas de Puente Nacional "
                    "(Santander) y Medellín (Antioquia) creadas antes del filtro por ubicación.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.25_1.14.1'")
