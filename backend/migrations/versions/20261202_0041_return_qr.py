"""Persist return QR metadata and carrier acceptance.

Revision ID: 20261202_0041
Revises: 20261202_0040
Create Date: 2026-12-02

The receiver generates a return QR with the shipment identifier, current
location and timestamp. The assigned carrier accepts it by scanning the code;
the shipment then moves to ``DEVOLUCION_EN_TRANSITO``.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261202_0041"
down_revision = "20261202_0040"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_returns",
        sa.Column("qr_generated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("qr_latitude", sa.Numeric(10, 7), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("qr_longitude", sa.Numeric(10, 7), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("qr_accuracy_m", sa.Numeric(8, 2), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_shipment_returns_carrier_id_users",
        "shipment_returns",
        "users",
        ["carrier_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_shipment_returns_carrier_id",
        "shipment_returns",
        ["carrier_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipment_returns_carrier_id", table_name="shipment_returns")
    op.drop_constraint(
        "fk_shipment_returns_carrier_id_users",
        "shipment_returns",
        type_="foreignkey",
    )
    op.drop_column("shipment_returns", "carrier_id")
    op.drop_column("shipment_returns", "accepted_at")
    op.drop_column("shipment_returns", "qr_accuracy_m")
    op.drop_column("shipment_returns", "qr_longitude")
    op.drop_column("shipment_returns", "qr_latitude")
    op.drop_column("shipment_returns", "qr_generated_at")
