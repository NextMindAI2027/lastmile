"""Allow one rating per rater and rated actor within a shipment.

Revision ID: 20261024_0015
Revises: 20261023_0014
Create Date: 2026-10-24
"""
from alembic import op


revision = "20261024_0015"
down_revision = "20261023_0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("uq_shipment_rating_rater", "shipment_ratings", type_="unique")
    op.create_unique_constraint(
        "uq_shipment_rating_rater_target",
        "shipment_ratings",
        ["shipment_id", "rater_id", "rated_user_id"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_shipment_rating_rater_target", "shipment_ratings", type_="unique")
    op.create_unique_constraint(
        "uq_shipment_rating_rater",
        "shipment_ratings",
        ["shipment_id", "rater_id"],
    )
