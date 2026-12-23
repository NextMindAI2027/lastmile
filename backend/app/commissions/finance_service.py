"""Financial dashboard and commission collection ledger."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.commissions.models import (
    CommissionAccount,
    CommissionCollection,
    CommissionSettlement,
    CommissionSettlementItem,
)
from app.commissions.schemas import (
    AdminFinanceDashboardOut,
    CommissionCollectionCreate,
    CommissionCollectionOut,
    FinanceAccountSummaryOut,
    FinanceAgingBucketOut,
    FinanceKindBreakdownOut,
    FinanceMonthlyPointOut,
    FinanceRoleBreakdownOut,
    FinanceTariffBreakdownOut,
)

MONEY_QUANT = Decimal("0.01")
PERCENT_QUANT = Decimal("0.01")
KIND_LABELS = {
    "freight": "Comisiones de flete",
    "vas": "Tarifas y servicios VAS",
}
ROLE_LABELS = {
    "remitente": "Remitente",
    "transportista": "Transportista",
    "receptor": "Receptor",
    "administrador": "Administrador",
    "otro": "Otro",
}
AGING_BUCKETS = (
    ("0_30", "0 a 30 días"),
    ("31_60", "31 a 60 días"),
    ("61_90", "61 a 90 días"),
    ("over_90", "Más de 90 días"),
)
COLLECTION_METHOD_LABELS = {
    "efectivo": "Efectivo",
    "transferencia": "Transferencia",
    "consignacion": "Consignación",
    "otro": "Otro",
}


def _money(value: Decimal | int | float | None) -> Decimal:
    return Decimal(value or 0).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def _percent(part: Decimal, whole: Decimal) -> Decimal:
    if whole <= 0:
        return Decimal("0.00")
    return (part / whole * Decimal("100")).quantize(PERCENT_QUANT, rounding=ROUND_HALF_UP)


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _normalize_role(role: str | None) -> str:
    value = (role or "").strip().casefold()
    if value == "destinatario":
        return "receptor"
    if value == "admin":
        return "administrador"
    if value in ROLE_LABELS:
        return value
    return "otro"


def _normalize_method(method: str | None) -> str:
    value = (method or "").strip().casefold()
    return value if value in COLLECTION_METHOD_LABELS else "otro"


def _collection_method_label(method: str | None) -> str:
    return COLLECTION_METHOD_LABELS.get(_normalize_method(method), "Otro")


def _serialize_collection(
    collection: CommissionCollection,
    user: AppUser | None,
) -> CommissionCollectionOut:
    return CommissionCollectionOut(
        id=str(collection.id),
        account_id=str(collection.account_id),
        user_id=str(collection.user_id),
        user_name=(user.name if user is not None else "Usuario"),
        user_role=(user.role if user is not None else "") or "",
        user_email=user.email if user is not None else None,
        amount=_money(collection.amount),
        currency=(collection.currency or "COP").upper(),
        method=_normalize_method(collection.method),
        reference=collection.reference,
        note=collection.note,
        collected_at=_as_utc(collection.collected_at) or datetime.now(timezone.utc),
        created_by=collection.created_by,
        created_at=_as_utc(collection.created_at) or datetime.now(timezone.utc),
    )


def create_commission_collection(
    db: Session,
    account_id: UUID,
    command: CommissionCollectionCreate,
    *,
    admin_id: str,
) -> CommissionCollectionOut:
    account = db.get(CommissionAccount, account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Cuenta de comisiones no encontrada")
    user = db.get(AppUser, account.user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario de la cuenta no encontrado")

    collected = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(CommissionCollection.amount), 0)).where(
                CommissionCollection.account_id == account.id
            )
        )
        or 0
    )
    outstanding = _money(Decimal(account.balance or 0) - collected)
    amount = _money(command.amount)
    if amount <= 0:
        raise HTTPException(status_code=422, detail="El monto del recaudo debe ser mayor a cero")
    if outstanding <= 0:
        raise HTTPException(
            status_code=409,
            detail="La cuenta no tiene cartera pendiente por recaudar",
        )
    if amount > outstanding:
        raise HTTPException(
            status_code=409,
            detail=(
                "El monto del recaudo supera la cartera pendiente de la cuenta "
                f"({outstanding} {account.currency})"
            ),
        )

    now = datetime.now(timezone.utc)
    collected_at = _as_utc(command.collected_at) or now
    reference = (command.reference or "").strip() or None
    note = (command.note or "").strip() or None
    collection = CommissionCollection(
        id=uuid4(),
        account_id=account.id,
        user_id=account.user_id,
        amount=amount,
        currency=(account.currency or "COP").upper(),
        method=_normalize_method(command.method),
        reference=reference,
        note=note,
        collected_at=collected_at,
        created_by=admin_id,
        created_at=now,
    )
    account.updated_at = now
    db.add(collection)
    db.flush()
    return _serialize_collection(collection, user)


def _month_keys(now: datetime, count: int = 6) -> list[str]:
    keys: list[str] = []
    year, month = now.year, now.month
    for offset in range(count - 1, -1, -1):
        target_month = month - offset
        target_year = year
        while target_month <= 0:
            target_month += 12
            target_year -= 1
        keys.append(f"{target_year:04d}-{target_month:02d}")
    return keys


def build_finance_dashboard(db: Session) -> AdminFinanceDashboardOut:
    now = datetime.now(timezone.utc)
    accounts = list(
        db.scalars(
            select(CommissionAccount).order_by(
                CommissionAccount.created_at.asc(), CommissionAccount.id.asc()
            )
        )
    )
    settlements = list(
        db.scalars(
            select(CommissionSettlement).order_by(
                CommissionSettlement.settled_at.asc(), CommissionSettlement.id.asc()
            )
        )
    )
    collections = list(
        db.scalars(
            select(CommissionCollection).order_by(
                CommissionCollection.collected_at.desc(),
                CommissionCollection.created_at.desc(),
                CommissionCollection.id.asc(),
            )
        )
    )
    items = list(
        db.scalars(
            select(CommissionSettlementItem).order_by(
                CommissionSettlementItem.created_at.asc(),
                CommissionSettlementItem.id.asc(),
            )
        )
    )

    user_ids = (
        {account.user_id for account in accounts}
        | {settlement.user_id for settlement in settlements}
        | {collection.user_id for collection in collections}
    )
    users = (
        {user.id: user for user in db.scalars(select(AppUser).where(AppUser.id.in_(user_ids)))}
        if user_ids
        else {}
    )

    settlements_by_account: dict[UUID, list[CommissionSettlement]] = defaultdict(list)
    for settlement in settlements:
        settlements_by_account[settlement.account_id].append(settlement)

    collected_by_account: dict[UUID, Decimal] = defaultdict(lambda: Decimal("0.00"))
    collections_by_account: dict[UUID, list[CommissionCollection]] = defaultdict(list)
    for collection in collections:
        collected_by_account[collection.account_id] += _money(collection.amount)
        collections_by_account[collection.account_id].append(collection)

    aging_amounts = {key: Decimal("0.00") for key, _label in AGING_BUCKETS}
    account_summaries: list[FinanceAccountSummaryOut] = []
    role_totals: dict[str, dict[str, Decimal | int]] = {}

    for account in accounts:
        account_settlements = sorted(
            settlements_by_account.get(account.id, []),
            key=lambda row: (_as_utc(row.settled_at) or now, str(row.id)),
        )
        billed = _money(
            sum((Decimal(settlement.total_amount or 0) for settlement in account_settlements), Decimal("0"))
        )
        collected = _money(collected_by_account.get(account.id, Decimal("0.00")))
        outstanding = _money(max(billed - collected, Decimal("0.00")))
        collection_rate = _percent(collected, billed)
        portfolio_level = _percent(outstanding, billed)

        remaining_collected = min(collected, billed)
        for settlement in account_settlements:
            settlement_amount = _money(settlement.total_amount)
            applied = min(remaining_collected, settlement_amount)
            remaining_collected -= applied
            unpaid = _money(settlement_amount - applied)
            if unpaid <= 0:
                continue
            settled_at = _as_utc(settlement.settled_at) or now
            age_days = max((now - settled_at).days, 0)
            if age_days <= 30:
                bucket = "0_30"
            elif age_days <= 60:
                bucket = "31_60"
            elif age_days <= 90:
                bucket = "61_90"
            else:
                bucket = "over_90"
            aging_amounts[bucket] += unpaid

        user = users.get(account.user_id)
        role = _normalize_role(user.role if user is not None else "")
        account_last_settlement = max(
            (_as_utc(settlement.settled_at) for settlement in account_settlements if settlement.settled_at),
            default=None,
        )
        account_last_collection = max(
            (
                _as_utc(collection.collected_at)
                for collection in collections_by_account.get(account.id, [])
                if collection.collected_at
            ),
            default=None,
        )
        summary = FinanceAccountSummaryOut(
            account_id=str(account.id),
            user_id=str(account.user_id),
            user_name=(user.name if user is not None else "Usuario"),
            user_role=(user.role if user is not None else "") or "",
            user_email=user.email if user is not None else None,
            account_status=account.status,
            currency=(account.currency or "COP").upper(),
            billed_total=billed,
            collected_total=collected,
            outstanding_total=outstanding,
            collection_rate=collection_rate,
            portfolio_level=portfolio_level,
            settlement_count=len(account_settlements),
            last_settlement_at=account_last_settlement,
            last_collection_at=account_last_collection,
        )
        account_summaries.append(summary)

        if billed > 0 or collected > 0:
            bucket = role_totals.setdefault(
                role,
                {
                    "billed_total": Decimal("0.00"),
                    "collected_total": Decimal("0.00"),
                    "outstanding_total": Decimal("0.00"),
                    "account_count": 0,
                },
            )
            bucket["billed_total"] = Decimal(bucket["billed_total"]) + billed
            bucket["collected_total"] = Decimal(bucket["collected_total"]) + collected
            bucket["outstanding_total"] = Decimal(bucket["outstanding_total"]) + outstanding
            bucket["account_count"] = int(bucket["account_count"]) + 1

    account_summaries.sort(
        key=lambda row: (-row.outstanding_total, row.user_name.casefold())
    )
    billed_total = _money(sum((Decimal(row.billed_total) for row in account_summaries), Decimal("0")))
    collected_total = _money(sum((Decimal(row.collected_total) for row in account_summaries), Decimal("0")))
    # Los totales globales se calculan desde las liquidaciones para incluir
    # cualquier cargo cuyo registro contable no dependa de la lista de cuentas.
    settlement_billed_total = _money(
        sum((Decimal(settlement.total_amount or 0) for settlement in settlements), Decimal("0"))
    )
    if settlement_billed_total > billed_total:
        billed_total = settlement_billed_total
    outstanding_total = _money(max(billed_total - collected_total, Decimal("0.00")))
    collection_rate = _percent(collected_total, billed_total)
    portfolio_level = _percent(outstanding_total, billed_total)
    overdue_total = _money(
        aging_amounts["31_60"] + aging_amounts["61_90"] + aging_amounts["over_90"]
    )

    aging = [
        FinanceAgingBucketOut(
            key=key,
            label=label,
            amount=_money(aging_amounts[key]),
            share=_percent(aging_amounts[key], outstanding_total),
        )
        for key, label in AGING_BUCKETS
    ]

    kind_totals: dict[str, dict[str, Decimal | int]] = {
        "freight": {"total": Decimal("0.00"), "count": 0},
        "vas": {"total": Decimal("0.00"), "count": 0},
    }
    for settlement in settlements:
        kind = settlement.charge_kind or "freight"
        if kind not in kind_totals:
            kind_totals[kind] = {"total": Decimal("0.00"), "count": 0}
        kind_totals[kind]["total"] = Decimal(kind_totals[kind]["total"]) + Decimal(
            settlement.total_amount or 0
        )
        kind_totals[kind]["count"] = int(kind_totals[kind]["count"]) + 1
    by_kind = [
        FinanceKindBreakdownOut(
            key=key,
            label=KIND_LABELS.get(key, key),
            total=_money(Decimal(values["total"])),
            settlement_count=int(values["count"]),
            share=_percent(Decimal(values["total"]), billed_total),
        )
        for key, values in kind_totals.items()
    ]
    freight_values = kind_totals.get("freight", {"total": Decimal("0.00"), "count": 0})
    vas_values = kind_totals.get("vas", {"total": Decimal("0.00"), "count": 0})

    tariff_totals: dict[tuple[str, str], dict[str, Decimal | int]] = {}
    for item in items:
        key = (item.tariff_name, item.tariff_type)
        bucket = tariff_totals.setdefault(
            key,
            {"total": Decimal("0.00"), "count": 0},
        )
        bucket["total"] = Decimal(bucket["total"]) + Decimal(item.applied_amount or 0)
        bucket["count"] = int(bucket["count"]) + 1
    by_tariff = [
        FinanceTariffBreakdownOut(
            tariff_name=name,
            tariff_type=tariff_type,
            applied_total=_money(Decimal(values["total"])),
            item_count=int(values["count"]),
            share=_percent(Decimal(values["total"]), billed_total),
        )
        for (name, tariff_type), values in sorted(
            tariff_totals.items(),
            key=lambda entry: (-Decimal(entry[1]["total"]), entry[0][0].casefold()),
        )
    ]

    by_role = [
        FinanceRoleBreakdownOut(
            role=role,
            label=ROLE_LABELS.get(role, "Otro"),
            billed_total=_money(Decimal(values["billed_total"])),
            collected_total=_money(Decimal(values["collected_total"])),
            outstanding_total=_money(Decimal(values["outstanding_total"])),
            collection_rate=_percent(
                Decimal(values["collected_total"]),
                Decimal(values["billed_total"]),
            ),
            account_count=int(values["account_count"]),
        )
        for role, values in sorted(
            role_totals.items(),
            key=lambda entry: (-Decimal(entry[1]["billed_total"]), entry[0]),
        )
    ]

    month_keys = _month_keys(now)
    monthly_billed: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    monthly_collected: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    for settlement in settlements:
        settled_at = _as_utc(settlement.settled_at)
        if settled_at is None:
            continue
        month_key = settled_at.strftime("%Y-%m")
        if month_key in month_keys:
            monthly_billed[month_key] += _money(settlement.total_amount)
    for collection in collections:
        collected_at = _as_utc(collection.collected_at)
        if collected_at is None:
            continue
        month_key = collected_at.strftime("%Y-%m")
        if month_key in month_keys:
            monthly_collected[month_key] += _money(collection.amount)
    monthly = [
        FinanceMonthlyPointOut(
            month=key,
            billed_total=_money(monthly_billed[key]),
            collected_total=_money(monthly_collected[key]),
        )
        for key in month_keys
    ]

    currency = next(
        (
            (account.currency or "COP").upper()
            for account in accounts
            if account.currency
        ),
        "COP",
    )
    return AdminFinanceDashboardOut(
        generated_at=now,
        currency=currency,
        billed_total=billed_total,
        collected_total=collected_total,
        outstanding_total=outstanding_total,
        collection_rate=collection_rate,
        portfolio_level=portfolio_level,
        overdue_total=overdue_total,
        freight_total=_money(Decimal(freight_values["total"])),
        vas_total=_money(Decimal(vas_values["total"])),
        freight_settlement_count=int(freight_values["count"]),
        vas_settlement_count=int(vas_values["count"]),
        collections_count=len(collections),
        accounts_with_debt=sum(1 for row in account_summaries if row.outstanding_total > 0),
        accounts_count=len(accounts),
        aging=aging,
        by_kind=by_kind,
        by_tariff=by_tariff,
        by_role=by_role,
        accounts=account_summaries,
        recent_collections=[
            _serialize_collection(collection, users.get(collection.user_id))
            for collection in collections[:10]
        ],
        monthly=monthly,
    )
