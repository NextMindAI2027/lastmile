"""Register version 1.10.6 in version_history.

Revision ID: 20261224_0036
Revises: 20261224_0035
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0036"
down_revision = "20261224_0035"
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
                "version": "2026.12.24_1.10.6",
                "semantic_version": "1.10.6",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Label del encabezado en negro para tema claro",
                "changes": [
                    "Se forzó el color negro del label junto a la flecha de volver en "
                    "Configuración para el tema claro, anulando el relleno degradado.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.6'")
