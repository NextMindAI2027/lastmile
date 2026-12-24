"""Register version 1.4.0 in version_history.

Revision ID: 20261224_0022
Revises: 20261224_0021
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0022"
down_revision = "20261224_0021"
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
                "version": "2026.12.24_1.4.0",
                "semantic_version": "1.4.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Veredas de Puente Nacional como localidades",
                "changes": [
                    "Se agregaron las 35 veredas de Puente Nacional, Santander, "
                    "como localidades en la validación de direcciones.",
                    "Se habilitó la selección de estas localidades para la ciudad "
                    "Puente Nacional en el formulario de ubicación.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.4.0'")
