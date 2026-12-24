"""Create notification catalog and per-user notification preferences.

Revision ID: 20261224_0029
Revises: 20261224_0028
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0029"
down_revision = "20261224_0028"
branch_labels = None
depends_on = None

NOTIFICATION_TYPES = [
    {
        "code": "shipment_created",
        "name": "Nuevo envío a tu nombre",
        "description": "Cuando un remitente crea un envío con tu cuenta como destinatario.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 10,
    },
    {
        "code": "shipment_published",
        "name": "Envío publicado en subasta",
        "description": "Cuando tu envío queda disponible para recibir ofertas de transportistas.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 20,
    },
    {
        "code": "shipment_bid_received",
        "name": "Nuevas ofertas para tu envío",
        "description": "Cuando un transportista presenta una oferta por tu envío.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 30,
    },
    {
        "code": "shipment_assigned",
        "name": "Transportista asignado",
        "description": "Cuando se asigna o acepta un transportista para tu envío.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 40,
    },
    {
        "code": "shipment_pickup_pending",
        "name": "Pendiente de recogida",
        "description": "Cuando el transportista queda pendiente de recoger el paquete.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 50,
    },
    {
        "code": "shipment_in_transit",
        "name": "Paquete en tránsito",
        "description": (
            "Cuando el paquete fue recogido y va camino al destino. También envía correo."
        ),
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": True,
        "default_enabled": True,
        "sort_order": 60,
    },
    {
        "code": "shipment_delivered",
        "name": "Paquete entregado",
        "description": (
            "Cuando el paquete llegó a su destino y la entrega quedó registrada. "
            "También envía correo."
        ),
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": True,
        "default_enabled": True,
        "sort_order": 70,
    },
    {
        "code": "shipment_incident",
        "name": "Incidencia en el envío",
        "description": (
            "Cuando se reporta una incidencia o no se completa la entrega. "
            "También envía correo."
        ),
        "category": "incidencias",
        "in_app_enabled": True,
        "email_enabled": True,
        "default_enabled": True,
        "sort_order": 80,
    },
    {
        "code": "shipment_return",
        "name": "Devolución del envío",
        "description": "Cuando el paquete es rechazado, va de regreso o se confirma su recepción.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 90,
    },
    {
        "code": "shipment_cancelled",
        "name": "Envío cancelado",
        "description": "Cuando el envío se cancela y deja de estar disponible.",
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 100,
    },
    {
        "code": "shipment_status_other",
        "name": "Otros cambios de estado",
        "description": (
            "Cuando el envío tiene otro cambio de estado no incluido en las "
            "categorías anteriores."
        ),
        "category": "envíos",
        "in_app_enabled": True,
        "email_enabled": False,
        "default_enabled": True,
        "sort_order": 110,
    },
    {
        "code": "incident_support_request",
        "name": "Solicitudes de apoyo por incidente",
        "description": (
            "Cuando se solicita apoyo a transportistas para recoger un paquete "
            "incidentado. También envía correo."
        ),
        "category": "incidencias",
        "in_app_enabled": True,
        "email_enabled": True,
        "default_enabled": True,
        "sort_order": 120,
    },
]


def upgrade() -> None:
    notification_types = op.create_table(
        "notification_types",
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.String(length=300), nullable=False, server_default=""),
        sa.Column("category", sa.String(length=40), nullable=False, server_default="envíos"),
        sa.Column("in_app_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("email_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("default_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.PrimaryKeyConstraint("code"),
    )
    op.bulk_insert(notification_types, NOTIFICATION_TYPES)
    op.create_table(
        "user_notification_settings",
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("notification_code", sa.String(length=64), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["notification_code"],
            ["notification_types.code"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "notification_code"),
    )
    op.create_index(
        "ix_user_notification_settings_code",
        "user_notification_settings",
        ["notification_code"],
    )


def downgrade() -> None:
    op.drop_table("user_notification_settings")
    op.drop_table("notification_types")
