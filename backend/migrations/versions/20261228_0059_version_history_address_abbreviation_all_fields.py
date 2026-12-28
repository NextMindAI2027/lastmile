"""Register version 1.27.0 in version_history.

Revision ID: 20261228_0059
Revises: 20261228_0058
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0059"
down_revision = "20261228_0058"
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
                "version": "2026.12.28_1.27.0",
                "semantic_version": "1.27.0",
                "build_date": "2026.12.28",
                "change_type": "MINOR",
                "title": "Autocompletado de abreviaturas en todos los campos de dirección",
                "changes": [
                    "Se reutiliza el autocompletado incremental de abreviaturas "
                    "de vías en los campos de dirección de registro, perfil, "
                    "configuración, creación de solicitudes, recogida de "
                    "paquetes, rutas, multicarga, administración y herramientas "
                    "de geocodificación.",
                    "El botón junto al campo Dirección de la Validación de "
                    "Dirección muestra ahora la etiqueta «Tipos de vía» en "
                    "lugar de «?».",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.27.0'")
