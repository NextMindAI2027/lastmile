"""Add account types and persist shipment recipient email.

Revision ID: 20261027_0016
Revises: 20261024_0015
Create Date: 2026-10-27
"""
import sqlalchemy as sa
from alembic import op


revision = "20261027_0016"
down_revision = "20261024_0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    account_types = op.create_table(
        "account_types",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=40), nullable=False, unique=True),
        sa.Column("description", sa.String(length=250), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )
    op.bulk_insert(
        account_types,
        [
            {"id": 1, "name": "Freemium", "description": "Cuenta base con servicios adicionales informativos"},
            {"id": 2, "name": "Premium", "description": "Cuenta empresarial con servicios adicionales premium"},
        ],
    )

    op.add_column(
        "users",
        sa.Column("account_type_id", sa.Integer(), nullable=False, server_default="1"),
    )
    op.create_foreign_key(
        "fk_users_account_type_id_account_types",
        "users",
        "account_types",
        ["account_type_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_index("ix_users_account_type_id", "users", ["account_type_id"], unique=False)

    op.add_column(
        "shipment_contact",
        sa.Column("destination_email", sa.String(length=254), nullable=False, server_default=""),
    )
    op.execute(
        """
        UPDATE shipment_contact AS contact
        SET destination_email = users.email
        FROM shipments AS shipment
        JOIN users ON users.id = shipment.destinatario_id
        WHERE contact.shipment_id = shipment.id
        """
    )


def downgrade() -> None:
    op.drop_column("shipment_contact", "destination_email")
    op.drop_index("ix_users_account_type_id", table_name="users")
    op.drop_constraint("fk_users_account_type_id_account_types", "users", type_="foreignkey")
    op.drop_column("users", "account_type_id")
    op.drop_table("account_types")
