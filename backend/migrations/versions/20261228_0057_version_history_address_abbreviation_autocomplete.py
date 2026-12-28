"""Register version 1.26.0 in version_history.

Revision ID: 20261228_0057
Revises: 20261228_0056
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0057"
down_revision = "20261228_0056"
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
                "version": "2026.12.28_1.26.0",
                "semantic_version": "1.26.0",
                "build_date": "2026.12.28",
                "change_type": "MINOR",
                "title": "Abreviaturas de vías seleccionables y autocompletado en Dirección",
                "changes": [
                    "En la ventana «Tipos de vía» de la Validación de Dirección, "
                    "la columna Abreviatura ahora es un botón que inserta la "
                    "abreviatura en el campo Dirección en la posición del cursor.",
                    "El campo Dirección muestra sugerencias incrementales de "
                    "abreviaturas coincidentes mientras el usuario escribe, "
                    "seleccionables con clic o teclado.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.26.0'")
