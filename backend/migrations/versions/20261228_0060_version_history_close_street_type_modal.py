"""Register version 1.27.1 in version_history.

Revision ID: 20261228_0060
Revises: 20261228_0059
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0060"
down_revision = "20261228_0059"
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
                "version": "2026.12.28_1.27.1",
                "semantic_version": "1.27.1",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Cerrar Tipos de vía al seleccionar una abreviatura",
                "changes": [
                    "Al hacer clic en un registro de la lista «Tipos de vía» se "
                    "inserta la abreviatura en Dirección y se cierra la ventana, "
                    "devolviendo el enfoque al campo Dirección.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.27.1'")
