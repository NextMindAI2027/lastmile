"""Register version 1.10.0 in version_history.

Revision ID: 20261224_0030
Revises: 20261224_0029
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0030"
down_revision = "20261224_0029"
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
                "version": "2026.12.24_1.10.0",
                "semantic_version": "1.10.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Configuración de notificaciones del proceso de envío",
                "changes": [
                    "Se creó el catálogo notification_types con las notificaciones del "
                    "proceso de envío y la tabla user_notification_settings para las "
                    "preferencias por usuario.",
                    "Las notificaciones en la app y los correos de tránsito, entrega, "
                    "incidencia y apoyo respetan la configuración activada por cada usuario.",
                    "Se agregó el componente de configuración en Configuración → "
                    "Notificaciones con interruptores por tipo de aviso.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.10.0'")
