"""Create event store and shipment read projection.

Revision ID: 20261005_0001
Revises: 20261005_0000
Create Date: 2026-10-05
"""
from alembic import op
import sqlalchemy as sa

revision = "20261005_0001"
down_revision = "20261005_0000"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "event_store",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("aggregate_type", sa.String(length=80), nullable=False),
        sa.Column("aggregate_id", sa.String(length=120), nullable=False),
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.String(length=120), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("metadata", sa.JSON(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=180), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("aggregate_type", "aggregate_id", "version", name="uq_event_stream_version"),
        sa.UniqueConstraint("idempotency_key", name="uq_event_store_idempotency_key"),
    )
    op.create_index("ix_event_store_aggregate_type", "event_store", ["aggregate_type"])
    op.create_index("ix_event_store_aggregate_id", "event_store", ["aggregate_id"])
    op.create_index("ix_event_store_event_type", "event_store", ["event_type"])
    op.create_index("ix_event_store_actor_id", "event_store", ["actor_id"])
    op.create_index("ix_event_store_occurred_at", "event_store", ["occurred_at"])

    op.create_table(
        "shipment_projection",
        sa.Column("shipment_id", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=40), server_default="creado", nullable=False),
        sa.Column("sender_id", sa.String(length=120), nullable=False),
        sa.Column("carrier_id", sa.String(length=120), nullable=True),
        sa.Column("recipient_id", sa.String(length=120), nullable=True),
        sa.Column("state", sa.JSON(), server_default=sa.text("'{}'::json"), nullable=False),
        sa.Column("version", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("shipment_id"),
    )
    op.create_index("ix_shipment_projection_status", "shipment_projection", ["status"])
    op.create_index("ix_shipment_projection_sender_id", "shipment_projection", ["sender_id"])
    op.create_index("ix_shipment_projection_carrier_id", "shipment_projection", ["carrier_id"])
    op.create_index("ix_shipment_projection_recipient_id", "shipment_projection", ["recipient_id"])


def downgrade() -> None:
    op.drop_index("ix_shipment_projection_recipient_id", table_name="shipment_projection")
    op.drop_index("ix_shipment_projection_carrier_id", table_name="shipment_projection")
    op.drop_index("ix_shipment_projection_sender_id", table_name="shipment_projection")
    op.drop_index("ix_shipment_projection_status", table_name="shipment_projection")
    op.drop_table("shipment_projection")
    op.drop_index("ix_event_store_occurred_at", table_name="event_store")
    op.drop_index("ix_event_store_actor_id", table_name="event_store")
    op.drop_index("ix_event_store_event_type", table_name="event_store")
    op.drop_index("ix_event_store_aggregate_id", table_name="event_store")
    op.drop_index("ix_event_store_aggregate_type", table_name="event_store")
    op.drop_table("event_store")
