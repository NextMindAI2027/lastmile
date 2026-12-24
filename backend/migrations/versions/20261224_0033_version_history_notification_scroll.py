"""Register version 1.10.3 in version_history.

Revision ID: 20261224_0033
Revises: 20261224_0032
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0033"
down_revision = "20261224_0032"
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
                "version": "2026.12.24_1.10.3",
                "semantic_version": "1.10.3",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Corregir desplazamiento y visibilidad de notificaciones",
                "changes": [
                    "Se corrigió el contenedor de preferencias para mostrar las 12 "
                    "notificaciones con sus interruptores y permitir el desplazamiento.",
                    "Se restauró la interacción de los controles de activación y "
                    "desactivación de notificaciones.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.3'")
