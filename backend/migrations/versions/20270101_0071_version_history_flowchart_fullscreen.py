"""Register version 1.30.0 in version_history.

Revision ID: 20270101_0071
Revises: 20270101_0070
Create Date: 2027-01-01
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20270101_0071"
down_revision = "20270101_0070"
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
                "version": "2027.01.01_1.30.0",
                "semantic_version": "1.30.0",
                "build_date": "2027.01.01",
                "change_type": "MINOR",
                "title": "Botón de pantalla completa en el Flujograma del Panel Admin",
                "changes": [
                    "El Flujograma del Panel Admin ahora incluye el botón «Pantalla completa».",
                    "La vista en pantalla completa conserva controles de animación, leyenda, detalle del paso y la apertura del formulario asociado.",
                    "La tecla Escape sale de la vista en pantalla completa.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2027.01.01_1.30.0'")
