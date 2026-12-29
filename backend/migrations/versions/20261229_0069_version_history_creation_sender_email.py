"""Register version 1.28.8 in version_history.

Revision ID: 20261229_0069
Revises: 20261229_0068
Create Date: 2026-12-29
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261229_0069"
down_revision = "20261229_0068"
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
                "version": "2026.12.29_1.28.8",
                "semantic_version": "1.28.8",
                "build_date": "2026.12.29",
                "change_type": "PATCH",
                "title": "Correo del remitente en el paso Datos del Remitente",
                "changes": [
                    "Debajo del título del paso «Datos del Remitente» se "
                    "muestra el correo del remitente en un texto pequeño.",
                    "El campo «Dirección de Origen» mantiene el autocompletado "
                    "de abreviaturas de tipos de vía.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.29_1.28.8'")
