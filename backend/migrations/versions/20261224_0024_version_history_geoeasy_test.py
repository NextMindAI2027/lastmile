"""Register version 1.6.0 in version_history.

Revision ID: 20261224_0024
Revises: 20261224_0023
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0024"
down_revision = "20261224_0023"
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
                "version": "2026.12.24_1.6.0",
                "semantic_version": "1.6.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Pruebas manuales de geoEasy en Panel Admin",
                "changes": [
                    "Se agregó el subitem GeoEasy dentro de Soporte en el Panel Administrador.",
                    "Se creó el componente TestGeoEasy para probar configuración, "
                    "geocodificación, geocercas, geocercas por envío y validación.",
                    "Se agregaron servicios frontend para consultar y guardar geocercas "
                    "de envíos y validar ubicaciones.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.6.0'")
