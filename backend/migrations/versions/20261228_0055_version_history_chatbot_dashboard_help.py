"""Register version 1.25.0 in version_history.

Revision ID: 20261228_0055
Revises: 20261228_0054
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0055"
down_revision = "20261228_0054"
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
                "version": "2026.12.28_1.25.0",
                "semantic_version": "1.25.0",
                "build_date": "2026.12.28",
                "change_type": "MINOR",
                "title": "Ayuda contextual del chatbot en los dashboards",
                "changes": [
                    "El chatbot muestra las opciones y acciones disponibles de la "
                    "lista al activarse en los contextos de los dashboards de "
                    "remitente, transportista y receptor.",
                    "La ayuda detalla pestañas, botones, filtros, búsqueda, vistas y "
                    "acciones por estado, además de los clics en el Número de envío "
                    "(historial) y en la ruta (seguimiento).",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.25.0'")
