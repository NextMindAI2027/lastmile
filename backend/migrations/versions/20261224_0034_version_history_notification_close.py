"""Register version 1.10.4 in version_history.

Revision ID: 20261224_0034
Revises: 20261224_0033
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0034"
down_revision = "20261224_0033"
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
                "version": "2026.12.24_1.10.4",
                "semantic_version": "1.10.4",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Botón de cerrar en configuración de notificaciones",
                "changes": [
                    "Se agregó un botón de cerrar visible en el encabezado del "
                    "componente de configuración de notificaciones.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.4'")
