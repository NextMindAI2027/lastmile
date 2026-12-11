"""Persist status transition durations and pickup-to-delivery interval.

Revision ID: 20261125_0030
Revises: 20261125_0029
Create Date: 2026-11-25
"""
import sqlalchemy as sa
from alembic import op


revision = "20261125_0030"
down_revision = "20261125_0029"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_status_history",
        sa.Column("elapsed_seconds", sa.Integer(), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("pickup_delivery_seconds", sa.Integer(), nullable=True),
    )

    op.execute(
        sa.text(
            """
            WITH ordered AS (
                SELECT
                    h.id,
                    h.occurred_at,
                    s.created_at,
                    LAG(h.occurred_at) OVER (
                        PARTITION BY h.shipment_id
                        ORDER BY h.occurred_at, h.id
                    ) AS previous_at
                FROM shipment_status_history h
                JOIN shipments s ON s.id = h.shipment_id
            )
            UPDATE shipment_status_history h
            SET elapsed_seconds = CAST(
                GREATEST(
                    0,
                    FLOOR(EXTRACT(EPOCH FROM (o.occurred_at - COALESCE(o.previous_at, o.created_at))))
                ) AS integer
            )
            FROM ordered o
            WHERE h.id = o.id
            """
        )
    )

    op.execute(
        sa.text(
            """
            UPDATE shipments
            SET pickup_delivery_seconds = CAST(
                GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (hora_entrega_real - hora_recogida_real)))) AS integer
            )
            WHERE hora_recogida_real IS NOT NULL
              AND hora_entrega_real IS NOT NULL
            """
        )
    )


def downgrade() -> None:
    op.drop_column("shipments", "pickup_delivery_seconds")
    op.drop_column("shipment_status_history", "elapsed_seconds")
