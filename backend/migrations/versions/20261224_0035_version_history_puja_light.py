"""Register version 1.10.5 in version_history.

Revision ID: 20261224_0035
Revises: 20261224_0034
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0035"
down_revision = "20261224_0034"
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
                "version": "2026.12.24_1.10.5",
                "semantic_version": "1.10.5",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Tema claro en el componente de pujas recibidas",
                "changes": [
                    "Se configuró el tema claro en la vista de pujas recibidas para "
                    "aceptar ofertas de transportadores.",
                    "Se adaptaron tarjetas, botones, modales de aceptación, vehículos, "
                    "ranking y ponderación de ofertas al tema claro.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.5'")
