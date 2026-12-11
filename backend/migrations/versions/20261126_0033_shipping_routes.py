"""Create shipping routes with recipients and packages.

Revision ID: 20261126_0033
Revises: 20261125_0032
Create Date: 2026-11-26
"""
import sqlalchemy as sa
from alembic import op


revision = "20261126_0033"
down_revision = "20261125_0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipping_routes",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=16), nullable=False),
        sa.Column("sender_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="EN_PUJA"),
        sa.Column("origin_contact", sa.String(length=160), nullable=False, server_default=""),
        sa.Column("origin_phone", sa.String(length=40), nullable=False, server_default=""),
        sa.Column("origin_department", sa.String(length=100), nullable=False),
        sa.Column("origin_city", sa.String(length=120), nullable=False),
        sa.Column("origin_address_line", sa.Text(), nullable=False),
        sa.Column("payment_timing", sa.String(length=24), nullable=False, server_default="contra_entrega"),
        sa.Column("payment_method", sa.String(length=24), nullable=False, server_default="efectivo"),
        sa.Column("payment_provider", sa.String(length=24), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_shipping_routes_code", "shipping_routes", ["code"], unique=False)
    op.create_index("ix_shipping_routes_sender_id", "shipping_routes", ["sender_id"], unique=False)

    op.create_table(
        "shipping_route_recipients",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("route_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False, server_default=""),
        sa.Column("phone", sa.String(length=40), nullable=False, server_default=""),
        sa.Column("department", sa.String(length=100), nullable=False),
        sa.Column("city", sa.String(length=120), nullable=False),
        sa.Column("address_line", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["route_id"], ["shipping_routes.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_shipping_route_recipients_route_id",
        "shipping_route_recipients",
        ["route_id"],
        unique=False,
    )

    op.create_table(
        "shipping_route_packages",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("route_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recipient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["route_id"], ["shipping_routes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["recipient_id"], ["shipping_route_recipients.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id"),
    )
    op.create_index(
        "ix_shipping_route_packages_route_id",
        "shipping_route_packages",
        ["route_id"],
        unique=False,
    )
    op.create_index(
        "ix_shipping_route_packages_recipient_id",
        "shipping_route_packages",
        ["recipient_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipping_route_packages_recipient_id", table_name="shipping_route_packages")
    op.drop_index("ix_shipping_route_packages_route_id", table_name="shipping_route_packages")
    op.drop_table("shipping_route_packages")
    op.drop_index("ix_shipping_route_recipients_route_id", table_name="shipping_route_recipients")
    op.drop_table("shipping_route_recipients")
    op.drop_index("ix_shipping_routes_sender_id", table_name="shipping_routes")
    op.drop_index("ix_shipping_routes_code", table_name="shipping_routes")
    op.drop_table("shipping_routes")
