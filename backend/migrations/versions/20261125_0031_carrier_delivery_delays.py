"""Persist late deliveries per carrier.

Revision ID: 20261125_0031
Revises: 20261125_0030
Create Date: 2026-11-25
"""
import sqlalchemy as sa
from alembic import op


revision = "20261125_0031"
down_revision = "20261125_0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "carrier_delivery_delays",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("desired_delivery_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("actual_delivery_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("delay_seconds", sa.Integer(), nullable=False),
        sa.Column("delay_days", sa.Integer(), nullable=False),
        sa.Column("delay_hours", sa.Integer(), nullable=False),
        sa.Column("delay_minutes", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["carrier_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", name="uq_carrier_delivery_delays_shipment"),
    )
    op.create_index(
        "ix_carrier_delivery_delays_shipment_id",
        "carrier_delivery_delays",
        ["shipment_id"],
        unique=False,
    )
    op.create_index(
        "ix_carrier_delivery_delays_carrier_id",
        "carrier_delivery_delays",
        ["carrier_id"],
        unique=False,
    )

    op.execute(
        sa.text(
            """
            WITH delays AS (
                SELECT
                    s.id AS shipment_id,
                    s.transportador_id AS carrier_id,
                    s.hora_entrega_sugerida AS desired_delivery_at,
                    s.hora_entrega_real AS actual_delivery_at,
                    CAST(
                        FLOOR(
                            EXTRACT(EPOCH FROM (s.hora_entrega_real - s.hora_entrega_sugerida))
                        ) AS integer
                    ) AS delay_seconds
                FROM shipments s
                WHERE s.hora_entrega_sugerida IS NOT NULL
                  AND s.hora_entrega_real IS NOT NULL
                  AND s.hora_entrega_real > s.hora_entrega_sugerida
                  AND s.transportador_id IS NOT NULL
            )
            INSERT INTO carrier_delivery_delays (
                id, shipment_id, carrier_id, desired_delivery_at, actual_delivery_at,
                delay_seconds, delay_days, delay_hours, delay_minutes, created_at
            )
            SELECT
                gen_random_uuid(),
                shipment_id,
                carrier_id,
                desired_delivery_at,
                actual_delivery_at,
                delay_seconds,
                delay_seconds / 86400,
                (delay_seconds % 86400) / 3600,
                (delay_seconds % 3600) / 60,
                now()
            FROM delays
            """
        )
    )


def downgrade() -> None:
    op.drop_index(
        "ix_carrier_delivery_delays_carrier_id", table_name="carrier_delivery_delays"
    )
    op.drop_index(
        "ix_carrier_delivery_delays_shipment_id", table_name="carrier_delivery_delays"
    )
    op.drop_table("carrier_delivery_delays")
