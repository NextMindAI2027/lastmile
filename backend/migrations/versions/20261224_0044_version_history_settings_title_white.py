"""Register version 1.12.3 in version_history.

Revision ID: 20261224_0044
Revises: 20261224_0043
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0044"
down_revision = "20261224_0043"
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
                "version": "2026.12.24_1.12.3",
                "semantic_version": "1.12.3",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Color blanco para el título de Configuración en modo oscuro",
                "changes": [
                    "Se ajustó el color del headerTitle de Configuración a blanco en modo "
                    "oscuro, manteniendo negro en modo claro.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.12.3'")
