"""Add VAS demand billing, free usage limits and additional tracking tariff.

Revision ID: 20261220_0012
Revises: 20261220_0011
Create Date: 2026-12-20
"""
from __future__ import annotations

import unicodedata
from copy import deepcopy

from alembic import op
import sqlalchemy as sa


revision = "20261220_0012"
down_revision = "20261220_0011"
branch_labels = None
depends_on = None

TRACKING_NAME = "tracking del envío"
ADDITIONAL_TRACKING_NAME = "Tracking Envío Adicional"
ADDITIONAL_TRACKING_ID = "vas-tracking-envio-adicional"
FREE_LIMIT_TWO_NAMES = {
    "tracking del envio",
    "gestion de documentos adjuntos",
    "evidencia de envio",
}
ADDITIONAL_NAMES = {
    "tracking envio adicional",
    "traking envio adicional",
}


def _normalize_name(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value or "")
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_accents.casefold().split())


def _valid_free_limit(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 10_000


def _upgrade_rate_state(state: object) -> object:
    if not isinstance(state, dict):
        return state
    next_state = deepcopy(state)
    data = next_state.get("data")
    if not isinstance(data, dict):
        return next_state

    tracking_value = 0.5
    for usage in ("personal", "empresarial"):
        usage_data = data.get(usage)
        if not isinstance(usage_data, dict):
            continue
        premium = usage_data.get("premium")
        if not isinstance(premium, dict):
            continue
        vas = premium.get("vas")
        if not isinstance(vas, list):
            continue
        for tariff in vas:
            if isinstance(tariff, dict) and _normalize_name(str(tariff.get("name", ""))) == _normalize_name(TRACKING_NAME):
                try:
                    parsed = float(tariff.get("value", tracking_value))
                    if parsed >= 0:
                        tracking_value = parsed
                except (TypeError, ValueError):
                    pass
                break

    for usage in ("personal", "empresarial"):
        usage_data = data.get(usage)
        if not isinstance(usage_data, dict):
            continue
        for account in ("freemium", "premium"):
            account_data = usage_data.get(account)
            if not isinstance(account_data, dict):
                continue
            for category in ("comision", "vas", "suscripcion", "publicidad"):
                tariffs = account_data.get(category)
                if not isinstance(tariffs, list):
                    continue
                for tariff in tariffs:
                    if not isinstance(tariff, dict):
                        continue
                    if _valid_free_limit(tariff.get("freeLimit")):
                        continue
                    name = _normalize_name(str(tariff.get("name", "")))
                    default_limit = 2 if category == "vas" and name in FREE_LIMIT_TWO_NAMES else 0
                    tariff["freeLimit"] = default_limit
                if category == "vas":
                    names = {
                        _normalize_name(str(tariff.get("name", "")))
                        for tariff in tariffs
                        if isinstance(tariff, dict)
                    }
                    if not names.intersection(ADDITIONAL_NAMES):
                        tariffs.append(
                            {
                                "id": ADDITIONAL_TRACKING_ID,
                                "name": ADDITIONAL_TRACKING_NAME,
                                "value": tracking_value,
                                "type": "fijo",
                                "desc": "Consulta de tracking adicional fuera del tope libre",
                                "active": True,
                                "freeLimit": 0,
                            }
                        )
    return next_state


def _upgrade_rate_settings_json() -> None:
    bind = op.get_bind()
    settings_table = sa.table(
        "rate_management_settings",
        sa.column("id", sa.Integer()),
        sa.column("state", sa.JSON()),
    )
    row = bind.execute(
        sa.select(settings_table.c.id, settings_table.c.state).where(settings_table.c.id == 1)
    ).first()
    if row is None or row.state is None:
        return
    upgraded = _upgrade_rate_state(row.state)
    if upgraded != row.state:
        bind.execute(
            sa.update(settings_table).where(settings_table.c.id == 1).values(state=upgraded)
        )


def upgrade() -> None:
    op.add_column(
        "commission_settlements",
        sa.Column("charge_key", sa.String(length=160), server_default="freight", nullable=False),
    )
    op.add_column(
        "commission_settlements",
        sa.Column("charge_kind", sa.String(length=16), server_default="freight", nullable=False),
    )
    op.add_column(
        "commission_settlements",
        sa.Column("vas_service", sa.String(length=32), nullable=True),
    )
    op.drop_constraint(
        "uq_commission_settlements_shipment_user",
        "commission_settlements",
        type_="unique",
    )
    op.create_unique_constraint(
        "uq_commission_settlements_shipment_user_key",
        "commission_settlements",
        ["shipment_id", "user_id", "charge_key"],
    )

    op.create_table(
        "commission_vas_usages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("service", sa.String(length=32), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("reference_id", sa.String(length=80), nullable=True),
        sa.Column("free_limit", sa.Integer(), server_default="2", nullable=False),
        sa.Column("billable", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("tariff_id", sa.String(length=80), nullable=True),
        sa.Column("tariff_name", sa.String(length=180), nullable=True),
        sa.Column("tariff_type", sa.String(length=20), nullable=True),
        sa.Column("tariff_value", sa.Numeric(precision=14, scale=4), nullable=True),
        sa.Column("amount", sa.Numeric(precision=14, scale=2), server_default="0", nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("settlement_id", sa.Uuid(), nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["settlement_id"], ["commission_settlements.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", "service", "sequence", name="uq_commission_vas_usages_sequence"),
        sa.UniqueConstraint("shipment_id", "service", "reference_id", name="uq_commission_vas_usages_reference"),
    )
    op.create_index("ix_commission_vas_usages_shipment_id", "commission_vas_usages", ["shipment_id"], unique=False)
    op.create_index("ix_commission_vas_usages_user_id", "commission_vas_usages", ["user_id"], unique=False)
    op.create_index("ix_commission_vas_usages_settlement_id", "commission_vas_usages", ["settlement_id"], unique=False)

    _upgrade_rate_settings_json()


def downgrade() -> None:
    op.drop_index("ix_commission_vas_usages_settlement_id", table_name="commission_vas_usages")
    op.drop_index("ix_commission_vas_usages_user_id", table_name="commission_vas_usages")
    op.drop_index("ix_commission_vas_usages_shipment_id", table_name="commission_vas_usages")
    op.drop_table("commission_vas_usages")

    op.execute(
        "DELETE FROM commission_settlement_items WHERE settlement_id IN "
        "(SELECT id FROM commission_settlements WHERE charge_kind <> 'freight')"
    )
    op.execute("DELETE FROM commission_settlements WHERE charge_kind <> 'freight'")
    op.drop_constraint(
        "uq_commission_settlements_shipment_user_key",
        "commission_settlements",
        type_="unique",
    )
    op.create_unique_constraint(
        "uq_commission_settlements_shipment_user",
        "commission_settlements",
        ["shipment_id", "user_id"],
    )
    op.drop_column("commission_settlements", "vas_service")
    op.drop_column("commission_settlements", "charge_kind")
    op.drop_column("commission_settlements", "charge_key")
