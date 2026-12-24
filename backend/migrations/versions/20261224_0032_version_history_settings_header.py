"""Register version 1.10.2 in version_history.

Revision ID: 20261224_0032
Revises: 20261224_0031
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0032"
down_revision = "20261224_0031"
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
                "version": "2026.12.24_1.10.2",
                "semantic_version": "1.10.2",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Encabezado de Configuración con marca Envío Fácil",
                "changes": [
                    "Se quitó el texto Configuración del encabezado global en la "
                    "sección Configuración para mostrar la marca Envío Fácil.",
                    "Se aplicó color negro al label del encabezado interno junto al "
                    "botón de volver para mejorar su visibilidad.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.2'")
