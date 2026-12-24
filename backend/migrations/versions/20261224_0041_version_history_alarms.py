"""Register version 1.12.0 in version_history.

Revision ID: 20261224_0041
Revises: 20261224_0040
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0041"
down_revision = "20261224_0040"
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
                "version": "2026.12.24_1.12.0",
                "semantic_version": "1.12.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Alarmas del sistema y confirmación de círculo de confianza",
                "changes": [
                    "Se agregó el subitem Alarmas dentro de Soporte en Panel Admin para "
                    "visualizar las alarmas del proceso de envío.",
                    "Se agregó la confirmación al crear envíos cuando el destinatario está "
                    "fuera de la zona del círculo de confianza.",
                    "Se registran alarmas al crear envíos con destinatario fuera de zona y al "
                    "intentar entregas fuera de la geocerca, con prioridad Urgente en entregas.",
                    "Se agregó el endpoint administrativo GET /api/v1/admin/support/alarms y "
                    "la tabla system_alarms.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.12.0'")
