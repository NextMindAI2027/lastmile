"""Register version 1.26.1 in version_history.

Revision ID: 20261228_0058
Revises: 20261228_0057
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0058"
down_revision = "20261228_0057"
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
                "version": "2026.12.28_1.26.1",
                "semantic_version": "1.26.1",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Fila completa seleccionable en Tipos de vía",
                "changes": [
                    "En la ventana «Tipos de vía» de la Validación de Dirección, "
                    "toda la fila de cada tipo de vía se marca como enlace "
                    "seleccionable para insertar la abreviatura en Dirección.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.26.1'")
