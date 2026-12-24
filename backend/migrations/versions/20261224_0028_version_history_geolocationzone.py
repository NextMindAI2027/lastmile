"""Register version 1.9.0 in version_history.

Revision ID: 20261224_0028
Revises: 20261224_0027
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0028"
down_revision = "20261224_0027"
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
                "version": "2026.12.24_1.9.0",
                "semantic_version": "1.9.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Zonas de geolocalización desde archivos geoJSON",
                "changes": [
                    "Se agregó la opción geoJSON en Soporte → GeoEasy con carga de archivos "
                    ".geojson y mapa fullscreen del polígono.",
                    "Se creó la tabla geolocationzone y la relación de asignación a usuarios "
                    "registrados según su ubicación de registro.",
                    "Al crear una zona se asignan los usuarios existentes dentro del polígono "
                    "y los nuevos registros se asignan automáticamente a las zonas coincidentes.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.9.0'")
