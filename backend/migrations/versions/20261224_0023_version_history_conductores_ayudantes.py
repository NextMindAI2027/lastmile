"""Register version 1.5.0 in version_history.

Revision ID: 20261224_0023
Revises: 20261224_0022
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0023"
down_revision = "20261224_0022"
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
                "version": "2026.12.24_1.5.0",
                "semantic_version": "1.5.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Gestión de conductores y ayudantes desde Configuración",
                "changes": [
                    "Se agregó la opción para crear y editar conductores y ayudantes "
                    "desde Configuración > Vehículos.",
                    "Los datos del conductor y del ayudante se guardan asociados "
                    "al vehículo del transportador.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.5.0'")
