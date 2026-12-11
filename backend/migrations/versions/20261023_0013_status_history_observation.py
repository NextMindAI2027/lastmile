"""Store observations on shipment status transitions.

Revision ID: 20261023_0013
Revises: 20261022_0012
Create Date: 2026-10-23
"""
from alembic import op
import sqlalchemy as sa


revision = "20261023_0013"
down_revision = "20261022_0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_status_history",
        sa.Column("observation", sa.Text(), nullable=False, server_default=""),
    )
    op.execute(
        """
        UPDATE shipment_status_history AS history
        SET observation = shipment.observacion_recogida
        FROM shipments AS shipment
        WHERE history.shipment_id = shipment.id
          AND history.id = (
              SELECT candidate.id
              FROM shipment_status_history AS candidate
              WHERE candidate.shipment_id = shipment.id
                AND candidate.to_status IN ('EN_TRANSITO', 'PENDIENTE_RECOGIDA')
              ORDER BY candidate.occurred_at DESC, candidate.id DESC
              LIMIT 1
          )
          AND COALESCE(shipment.observacion_recogida, '') <> ''
        """
    )
    op.execute(
        """
        UPDATE shipment_status_history AS history
        SET observation = shipment.observacion_receptor
        FROM shipments AS shipment
        WHERE history.shipment_id = shipment.id
          AND history.id = (
              SELECT candidate.id
              FROM shipment_status_history AS candidate
              WHERE candidate.shipment_id = shipment.id
                AND candidate.to_status = 'ENTREGADO'
              ORDER BY candidate.occurred_at DESC, candidate.id DESC
              LIMIT 1
          )
          AND COALESCE(shipment.observacion_receptor, '') <> ''
        """
    )


def downgrade() -> None:
    op.drop_column("shipment_status_history", "observation")
