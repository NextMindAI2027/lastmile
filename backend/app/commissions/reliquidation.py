"""Reliquida las comisiones de flete 'Envío estándar' ya liquidadas.

Uso desde el backend:
    python -m app.commissions.reliquidation
"""
from __future__ import annotations

import json

from app.commissions.service import reliquidate_standard_freight_commissions
from app.db.session import SessionLocal


def main() -> None:
    with SessionLocal() as db:
        summary = reliquidate_standard_freight_commissions(db)
        db.commit()
    print(
        json.dumps(
            {
                "settlements_updated": summary.settlements_updated,
                "items_updated": summary.items_updated,
                "previous_total": str(summary.previous_total),
                "new_total": str(summary.new_total),
                "balance_adjustment": str(summary.balance_adjustment),
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
