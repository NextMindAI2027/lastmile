"""Configure Envío estándar freight commission as 4% of the freight value.

Revision ID: 20261221_0013
Revises: 20261220_0012
Create Date: 2026-12-21
"""
from __future__ import annotations

import unicodedata
from copy import deepcopy

from alembic import op
import sqlalchemy as sa


revision = "20261221_0013"
down_revision = "20261220_0012"
branch_labels = None
depends_on = None

STANDARD_TARIFF_NAME = "envio estandar"
STANDARD_PERCENTAGE = 4.0
STANDARD_DESCRIPTION = "Comisión del 4% sobre el valor del flete"


def _normalize_name(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value or "")
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_accents.casefold().split())


def _upgrade_rate_state(state: object) -> object:
    if not isinstance(state, dict):
        return state
    next_state = deepcopy(state)
    data = next_state.get("data")
    if not isinstance(data, dict):
        return next_state

    for usage in ("personal", "empresarial"):
        usage_data = data.get(usage)
        if not isinstance(usage_data, dict):
            continue
        for account in ("freemium", "premium"):
            account_data = usage_data.get(account)
            if not isinstance(account_data, dict):
                continue
            tariffs = account_data.get("comision")
            if not isinstance(tariffs, list):
                continue
            for tariff in tariffs:
                if not isinstance(tariff, dict):
                    continue
                if _normalize_name(str(tariff.get("name", ""))) != STANDARD_TARIFF_NAME:
                    continue
                tariff["type"] = "porcentaje"
                tariff["value"] = STANDARD_PERCENTAGE
                tariff["desc"] = STANDARD_DESCRIPTION
    return next_state


def upgrade() -> None:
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


def downgrade() -> None:
    pass
