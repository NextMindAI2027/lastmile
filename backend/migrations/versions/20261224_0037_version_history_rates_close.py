"""Register version 1.10.7 in version_history.

Revision ID: 20261224_0037
Revises: 20261224_0036
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0037"
down_revision = "20261224_0036"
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
                "version": "2026.12.24_1.10.7",
                "semantic_version": "1.10.7",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Botón de cerrar estándar en ventana de Tarifas",
                "changes": [
                    "Se agregó el botón de cerrar estándar (X) en la esquina superior "
                    "derecha de la ventana Tarifas en Configuración.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.7'")
