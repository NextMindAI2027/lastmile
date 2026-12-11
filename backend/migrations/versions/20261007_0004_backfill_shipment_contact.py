"""Backfill shipment_contact for pre-existing shipments.

Revision ID: 20261007_0004
Revises: 20261007_0003
Create Date: 2026-10-07
"""
from alembic import op

revision = "20261007_0004"
down_revision = "20261007_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Crea la fila de contacto para los envíos anteriores a la migración 0003,
    # usando precio_aceptado como valor declarado cuando exista.
    op.execute(
        """
        INSERT INTO shipment_contact (
            shipment_id,
            declared_value_amount,
            declared_value_currency,
            origin_contact,
            origin_phone,
            destination_contact,
            destination_phone,
            created_at,
            updated_at
        )
        SELECT
            s.id,
            s.precio_aceptado,
            COALESCE(NULLIF(s.moneda, ''), 'COP'),
            COALESCE(s.nombre_resp_remitente, ''),
            '',
            COALESCE(s.nombre_resp_destino, ''),
            '',
            COALESCE(s.created_at, now()),
            COALESCE(s.updated_at, now())
        FROM shipments s
        LEFT JOIN shipment_contact sc ON sc.shipment_id = s.id
        WHERE sc.shipment_id IS NULL
        ON CONFLICT (shipment_id) DO NOTHING
        """
    )


def downgrade() -> None:
    # Elimina únicamente las filas creadas por este backfill (sin valor declarado previo).
    op.execute(
        """
        DELETE FROM shipment_contact sc
        USING shipments s
        WHERE sc.shipment_id = s.id
          AND sc.declared_value_amount IS NULL
          AND sc.origin_phone = ''
          AND sc.destination_phone = ''
        """
    )