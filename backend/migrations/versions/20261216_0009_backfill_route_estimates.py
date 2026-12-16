"""Backfill estimated route time and delivery time from accepted bids.

Revision ID: 20261216_0009
Revises: 20261216_0008
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa


revision = "20261216_0009"
down_revision = "20261216_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.shipments.durations import calculate_route_estimate

    bind = op.get_bind()
    rows = bind.execute(
        sa.text(
            """
            SELECT id, pickup_validated_at, transportador_id
            FROM shipments
            WHERE pickup_validated_at IS NOT NULL
              AND tiempo_estimado_recorrido_segundos IS NULL
              AND transportador_id IS NOT NULL
            """
        )
    ).mappings().all()
    for row in rows:
        bid = bind.execute(
            sa.text(
                """
                SELECT tiempo_entrega
                FROM bids
                WHERE shipment_id = :shipment_id
                  AND transportista_id = :carrier_id
                  AND estado = 'ACEPTADA'
                ORDER BY created_at DESC
                LIMIT 1
                """
            ),
            {
                "shipment_id": row["id"],
                "carrier_id": row["transportador_id"],
            },
        ).first()
        if bid is None:
            continue
        estimated_seconds, estimated_delivery_at = calculate_route_estimate(
            row["pickup_validated_at"],
            bid[0],
        )
        if estimated_seconds is None or estimated_delivery_at is None:
            continue
        bind.execute(
            sa.text(
                """
                UPDATE shipments
                SET tiempo_estimado_recorrido_segundos = :estimated_seconds,
                    hora_entrega_estimada = :estimated_delivery_at
                WHERE id = :shipment_id
                """
            ),
            {
                "estimated_seconds": estimated_seconds,
                "estimated_delivery_at": estimated_delivery_at,
                "shipment_id": row["id"],
            },
        )


def downgrade() -> None:
    pass
