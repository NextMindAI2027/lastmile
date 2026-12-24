"""Register version 1.8.0 in version_history.

Revision ID: 20261224_0026
Revises: 20261224_0025
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0026"
down_revision = "20261224_0025"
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
                "version": "2026.12.24_1.8.0",
                "semantic_version": "1.8.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Polígono local en el servicio geoEasy",
                "changes": [
                    "Se creó setLocalPolygon en el servicio geoEasy para cargar archivos "
                    ".geojson y crear polígonos de zona en EPSG:4326.",
                    "Se soportan FeatureCollection, Feature, Polygon, MultiPolygon y "
                    "GeometryCollection, normalizando anillos y validando coordenadas.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.8.0'")
