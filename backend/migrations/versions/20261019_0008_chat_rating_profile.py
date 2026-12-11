"""Add profile address, chat persistence and delivery ratings.

Revision ID: 20261019_0008
Revises: 20261007_0007
Create Date: 2026-10-19
"""
from alembic import op
import sqlalchemy as sa

revision = "20261019_0008"
down_revision = "20261007_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("address", sa.String(length=250), nullable=False, server_default=""))
    op.add_column("users", sa.Column("city", sa.String(length=120), nullable=False, server_default=""))
    op.add_column("users", sa.Column("country", sa.String(length=120), nullable=False, server_default=""))

    op.create_table(
        "shipment_chat_messages",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("author_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("body", sa.Text(), nullable=False, server_default=""),
        sa.Column("attachments", sa.JSON(), server_default=sa.text("'[]'::json"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="NO ACTION"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_shipment_chat_messages_shipment_created", "shipment_chat_messages", ["shipment_id", "created_at"])

    op.create_table(
        "shipment_chat_reads",
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("last_read_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("shipment_id", "user_id"),
    )

    op.create_table(
        "shipment_ratings",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("rater_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("rated_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("punctuality", sa.SmallInteger(), nullable=False),
        sa.Column("package_condition", sa.SmallInteger(), nullable=False),
        sa.Column("communication", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["rater_id"], ["users.id"], ondelete="NO ACTION"),
        sa.ForeignKeyConstraint(["rated_user_id"], ["users.id"], ondelete="NO ACTION"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", "rater_id", name="uq_shipment_rating_rater"),
    )
    op.create_index("ix_shipment_ratings_rated_user", "shipment_ratings", ["rated_user_id"])


def downgrade() -> None:
    op.drop_index("ix_shipment_ratings_rated_user", table_name="shipment_ratings")
    op.drop_table("shipment_ratings")
    op.drop_table("shipment_chat_reads")
    op.drop_index("ix_shipment_chat_messages_shipment_created", table_name="shipment_chat_messages")
    op.drop_table("shipment_chat_messages")
    op.drop_column("users", "country")
    op.drop_column("users", "city")
    op.drop_column("users", "address")
