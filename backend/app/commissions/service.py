"""Commission accounts and settlement service for premium users."""
from __future__ import annotations

import logging
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.commissions.models import (
    CommissionAccount,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.commissions.schemas import (
    CommissionAccountOut,
    CommissionSettlementItemOut,
    CommissionSettlementOut,
)
from app.rates.models import RateManagementSettings
from app.rates.schemas import RateManagementState, RateTariff
from app.shipments.attachments import ATTACHMENT_KINDS
from app.shipments.models import ShipmentAttachment, ShipmentContact, ShipmentRecord

logger = logging.getLogger(__name__)

MONEY_QUANT = Decimal("0.01")
PREMIUM_ACCOUNT_ID = 2
DEFAULT_ACCOUNT_CURRENCY = "COP"
DEFAULT_VAS_FREE_LIMIT = 2
VAS_SERVICES = {"tracking", "documents", "evidence"}

TRACKING_TARIFF_NAMES = {"tracking del envio", "traking del envio"}
TRACKING_ADDITIONAL_NAMES = {
    "tracking envio adicional",
    "traking envio adicional",
    "tracking adicional",
    "traking adicional",
}
DOCUMENT_TARIFF_NAMES = {"gestion de documentos adjuntos"}
EVIDENCE_TARIFF_NAMES = {"evidencia de envio"}
STANDARD_FREIGHT_TARIFF_NAMES = {"envio estandar"}


@dataclass(frozen=True)
class ResolvedCommission:
    tariff: RateTariff
    applied_amount: Decimal
    currency: str


@dataclass(frozen=True)
class FreightReliquidationSummary:
    settlements_updated: int
    items_updated: int
    previous_total: Decimal
    new_total: Decimal
    balance_adjustment: Decimal


@dataclass(frozen=True)
class VasUsageResult:
    shipment_id: str
    service: str
    sequence: int
    free_limit: int
    billable: bool
    charged: bool
    settlement_id: str | None
    tariff_name: str | None
    total_amount: Decimal | None
    currency: str | None


def _money(value: Decimal) -> Decimal:
    return value.quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def _normalize_name(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value or "")
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_accents.casefold().split())


def ensure_commission_account(db: Session, user_id: UUID) -> CommissionAccount:
    account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == user_id))
    if account is not None:
        return account
    now = datetime.now(timezone.utc)
    account = CommissionAccount(
        id=uuid4(),
        user_id=user_id,
        currency=DEFAULT_ACCOUNT_CURRENCY,
        balance=Decimal("0"),
        status="active",
        created_at=now,
        updated_at=now,
    )
    db.add(account)
    db.flush()
    return account


def _is_premium(user: AppUser) -> bool:
    if user.account_type_id == PREMIUM_ACCOUNT_ID:
        return True
    account_type = user.account_type_record
    return bool(account_type and (account_type.name or "").strip().casefold() == "premium")


def _usage_for(user: AppUser) -> str:
    return "empresarial" if (user.usage_type or "").strip().casefold() == "empresarial" else "personal"


def _load_rate_state(db: Session) -> RateManagementState | None:
    settings = db.get(RateManagementSettings, 1)
    if settings is None or not settings.state:
        return None
    try:
        return RateManagementState.model_validate(settings.state)
    except Exception:
        logger.exception("La configuración de tarifas no tiene un formato válido para liquidar comisiones")
        return None


def _find_tariff(tariffs: list[RateTariff], tariff_id: str) -> RateTariff | None:
    for tariff in tariffs:
        if tariff.id == tariff_id:
            return tariff
    return None


def _find_tariff_by_name(tariffs: list[RateTariff], name: str) -> RateTariff | None:
    expected = _normalize_name(name)
    for tariff in tariffs:
        if _normalize_name(tariff.name) == expected:
            return tariff
    return None


def _find_tariff_by_names(tariffs: list[RateTariff], names: set[str]) -> RateTariff | None:
    for tariff in tariffs:
        if _normalize_name(tariff.name) in names:
            return tariff
    return None


def resolve_user_commission_tariffs(
    db: Session,
    user: AppUser,
    state: RateManagementState | None = None,
) -> tuple[list[RateTariff], RateManagementState | None]:
    if not _is_premium(user):
        return [], state
    state = state or _load_rate_state(db)
    if state is None:
        return [], None

    usage = _usage_for(user)
    account_name = "premium"
    try:
        tariffs = list(getattr(getattr(state.data, usage), account_name).comision)
    except AttributeError:
        return [], state

    selected: list[RateTariff] = []
    seen: set[str] = set()

    for key in state.assignments.get(str(user.id), []):
        parts = key.split("|", 1)
        if len(parts) != 2 or parts[0].strip().casefold() != "comision":
            continue
        tariff = _find_tariff(tariffs, parts[1].strip())
        if tariff is None or not tariff.active or tariff.id in seen:
            continue
        selected.append(tariff)
        seen.add(tariff.id)

    if not selected:
        for row in state.default_rates:
            if (
                row.usage != usage
                or row.account != account_name
                or row.category != "comision"
            ):
                continue
            tariff = _find_tariff_by_name(tariffs, row.tariff_name)
            if tariff is None or not tariff.active or tariff.id in seen:
                continue
            selected.append(tariff)
            seen.add(tariff.id)

    if not selected:
        active = [tariff for tariff in tariffs if tariff.active]
        if active:
            selected.append(active[0])

    return selected, state


def _vas_catalog(state: RateManagementState, user: AppUser) -> list[RateTariff]:
    usage = _usage_for(user)
    try:
        return list(getattr(getattr(state.data, usage), "premium").vas)
    except AttributeError:
        return []


def _eligible_vas_tariffs(state: RateManagementState, user: AppUser) -> list[RateTariff]:
    if not _is_premium(user):
        return []
    catalog = _vas_catalog(state, user)
    selected: list[RateTariff] = []
    seen: set[str] = set()
    has_valid_vas_assignment = False

    for key in state.assignments.get(str(user.id), []):
        parts = key.split("|", 1)
        if len(parts) != 2 or parts[0].strip().casefold() != "vas":
            continue
        tariff = _find_tariff(catalog, parts[1].strip())
        if tariff is None:
            continue
        has_valid_vas_assignment = True
        if not tariff.active or tariff.id in seen:
            continue
        selected.append(tariff)
        seen.add(tariff.id)

    if has_valid_vas_assignment:
        return selected

    usage = _usage_for(user)
    for row in state.default_rates:
        if row.usage != usage or row.account != "premium" or row.category != "vas":
            continue
        tariff = _find_tariff_by_name(catalog, row.tariff_name)
        if tariff is None or not tariff.active or tariff.id in seen:
            continue
        selected.append(tariff)
        seen.add(tariff.id)
    return selected


def _resolve_vas_tariff(
    db: Session,
    user: AppUser | None,
    state: RateManagementState | None,
    service: str,
) -> tuple[RateTariff | None, RateTariff | None, int, list[RateTariff]]:
    if user is None or not _is_premium(user) or state is None or service not in VAS_SERVICES:
        return None, None, DEFAULT_VAS_FREE_LIMIT, []

    catalog = _vas_catalog(state, user)
    eligible = _eligible_vas_tariffs(state, user)

    if service == "tracking":
        base = _find_tariff_by_names(eligible, TRACKING_TARIFF_NAMES)
        if base is None:
            return None, None, DEFAULT_VAS_FREE_LIMIT, catalog
        # El adicional puede no estar asignado explícitamente: acompaña al
        # tracking base cuando existe en el catálogo del usuario Premium.
        configured = [tariff for tariff in catalog if _normalize_name(tariff.name) in TRACKING_ADDITIONAL_NAMES]
        if configured:
            additional = next((tariff for tariff in configured if tariff.active), None)
            return base, additional, base.free_limit, catalog
        return base, base, base.free_limit, catalog

    names = DOCUMENT_TARIFF_NAMES if service == "documents" else EVIDENCE_TARIFF_NAMES
    base = _find_tariff_by_names(eligible, names)
    if base is None:
        return None, None, DEFAULT_VAS_FREE_LIMIT, catalog
    return base, base if base.active else None, base.free_limit, catalog


def _convert_currency(amount: Decimal, from_currency: str, to_currency: str, trm: Decimal) -> Decimal:
    source = (from_currency or DEFAULT_ACCOUNT_CURRENCY).upper()
    target = (to_currency or DEFAULT_ACCOUNT_CURRENCY).upper()
    if source == target:
        return amount
    if trm <= 0:
        raise ValueError("La TRM configurada debe ser mayor que cero")
    if source == "USD" and target == "COP":
        return amount * trm
    if source == "COP" and target == "USD":
        return amount / trm
    raise ValueError(f"No hay conversión de moneda configurada entre {source} y {target}")


def _calculate_item(
    tariff: RateTariff,
    freight_amount: Decimal,
    freight_currency: str,
    account_currency: str,
    state: RateManagementState,
) -> ResolvedCommission | None:
    if tariff.type == "porcentaje":
        trm = Decimal(str(state.currency.trm))
        base_amount = freight_amount * Decimal(str(tariff.value)) / Decimal("100")
        converted = _convert_currency(base_amount, freight_currency, account_currency, trm)
        amount = _money(converted)
        if amount <= 0:
            return None
        return ResolvedCommission(tariff=tariff, applied_amount=amount, currency=account_currency)

    if tariff.type in {"fijo", "por_envio"}:
        trm = Decimal(str(state.currency.trm))
        usd_amount = Decimal(str(tariff.value))
        if freight_currency.upper() == "USD":
            amount_in_freight_currency = usd_amount
        else:
            amount_in_freight_currency = usd_amount * trm
        converted = _convert_currency(
            amount_in_freight_currency,
            freight_currency,
            account_currency,
            trm,
        )
        amount = _money(converted)
        if amount <= 0:
            return None
        return ResolvedCommission(tariff=tariff, applied_amount=amount, currency=account_currency)

    return None


def _calculate_vas_amount(
    tariff: RateTariff,
    shipment: ShipmentRecord,
    account_currency: str,
    state: RateManagementState,
) -> Decimal | None:
    trm = Decimal(str(state.currency.trm))
    if tariff.type == "porcentaje":
        base_amount = Decimal(shipment.precio_aceptado or 0)
        freight_currency = (shipment.moneda or DEFAULT_ACCOUNT_CURRENCY).upper()
        converted = _convert_currency(
            base_amount * Decimal(str(tariff.value)) / Decimal("100"),
            freight_currency,
            account_currency,
            trm,
        )
    elif tariff.type in {"fijo", "por_envio"}:
        converted = _convert_currency(
            Decimal(str(tariff.value)),
            "USD",
            account_currency,
            trm,
        )
    else:
        return None
    amount = _money(converted)
    return amount if amount > 0 else None


def _commission_tariff_groups(
    state: RateManagementState,
    user: AppUser | None = None,
) -> list[list[RateTariff]]:
    usages: list[str] = []
    if user is not None:
        usages.append(_usage_for(user))
    for usage in ("personal", "empresarial"):
        if usage not in usages:
            usages.append(usage)
    groups: list[list[RateTariff]] = []
    for usage in usages:
        for account_name in ("premium", "freemium"):
            try:
                tariffs = list(getattr(getattr(state.data, usage), account_name).comision)
            except AttributeError:
                continue
            groups.append(tariffs)
    return groups


def _resolve_reliquidation_percentage(
    state: RateManagementState,
    user: AppUser | None,
    tariff_id: str,
    tariff_name: str,
) -> Decimal | None:
    target_name = _normalize_name(tariff_name)
    candidates: list[RateTariff] = []
    seen_ids: set[str] = set()
    for group in _commission_tariff_groups(state, user):
        for tariff in group:
            if tariff.id in seen_ids:
                continue
            seen_ids.add(tariff.id)
            candidates.append(tariff)
    id_matches = [tariff for tariff in candidates if tariff.id == tariff_id]
    name_matches = [
        tariff
        for tariff in candidates
        if tariff.id not in {match.id for match in id_matches}
        and _normalize_name(tariff.name) == target_name
    ]
    for tariff in [*id_matches, *name_matches]:
        if tariff.type != "porcentaje":
            continue
        value = Decimal(str(tariff.value))
        if value > 0:
            return value
    return None


def reliquidate_standard_freight_commissions(db: Session) -> FreightReliquidationSummary:
    """Recalcula las comisiones de flete 'Envío estándar' ya liquidadas.

    Usa el porcentaje vigente en la configuración de tarifas y ajusta los ítems,
    el total de cada liquidación y el saldo de la cuenta de comisiones por la
    diferencia. Es idempotente: una segunda ejecución no genera cambios.
    """
    state = _load_rate_state(db)
    if state is None:
        raise ValueError("No hay una configuración de tarifas válida para reliquidar comisiones")

    settlements = list(
        db.scalars(
            select(CommissionSettlement)
            .where(CommissionSettlement.charge_kind == "freight")
            .order_by(CommissionSettlement.settled_at.asc(), CommissionSettlement.id.asc())
        )
    )
    if not settlements:
        return FreightReliquidationSummary(0, 0, Decimal("0.00"), Decimal("0.00"), Decimal("0.00"))

    settlement_ids = [settlement.id for settlement in settlements]
    items = list(
        db.scalars(
            select(CommissionSettlementItem)
            .where(CommissionSettlementItem.settlement_id.in_(settlement_ids))
            .order_by(CommissionSettlementItem.created_at.asc(), CommissionSettlementItem.id.asc())
        )
    )
    items_by_settlement: dict[UUID, list[CommissionSettlementItem]] = {
        settlement_id: [] for settlement_id in settlement_ids
    }
    for item in items:
        items_by_settlement.setdefault(item.settlement_id, []).append(item)

    user_ids = {settlement.user_id for settlement in settlements}
    users = {
        user.id: user
        for user in db.scalars(select(AppUser).where(AppUser.id.in_(user_ids)))
    }
    account_ids = {settlement.account_id for settlement in settlements}
    accounts = {
        account.id: account
        for account in db.scalars(select(CommissionAccount).where(CommissionAccount.id.in_(account_ids)))
    }

    now = datetime.now(timezone.utc)
    trm = Decimal(str(state.currency.trm))
    settlements_updated = 0
    items_updated = 0
    previous_total = Decimal("0.00")
    new_total_sum = Decimal("0.00")

    for settlement in settlements:
        settlement_items = items_by_settlement.get(settlement.id, [])
        affected_items = [
            item
            for item in settlement_items
            if _normalize_name(item.tariff_name) in STANDARD_FREIGHT_TARIFF_NAMES
        ]
        if not affected_items:
            continue

        old_total = _money(Decimal(settlement.total_amount or 0))
        user = users.get(settlement.user_id)
        changed = False
        for item in affected_items:
            percentage = _resolve_reliquidation_percentage(
                state,
                user,
                item.tariff_id,
                item.tariff_name,
            )
            if percentage is None:
                raise ValueError(
                    f"No hay una tarifa porcentual configurada para '{item.tariff_name}'"
                )
            base_amount = Decimal(settlement.freight_amount or 0) * percentage / Decimal("100")
            converted = _convert_currency(
                base_amount,
                settlement.freight_currency,
                settlement.currency,
                trm,
            )
            new_amount = _money(converted)
            old_item_amount = _money(Decimal(item.applied_amount or 0))
            if (
                item.tariff_type != "porcentaje"
                or Decimal(str(item.tariff_value)) != percentage
                or old_item_amount != new_amount
            ):
                changed = True
            item.tariff_type = "porcentaje"
            item.tariff_value = percentage
            item.applied_amount = new_amount
            item.currency = settlement.currency

        recalculated_total = _money(
            sum((Decimal(item.applied_amount or 0) for item in settlement_items), Decimal("0"))
        )
        if not changed and recalculated_total == old_total:
            continue

        delta = _money(recalculated_total - old_total)
        if delta:
            account = accounts.get(settlement.account_id)
            if account is not None:
                account.balance = _money(Decimal(account.balance or 0) + delta)
                account.updated_at = now
        settlement.total_amount = recalculated_total
        settlements_updated += 1
        items_updated += len(affected_items)
        previous_total += old_total
        new_total_sum += recalculated_total

    db.flush()
    return FreightReliquidationSummary(
        settlements_updated=settlements_updated,
        items_updated=items_updated,
        previous_total=_money(previous_total),
        new_total=_money(new_total_sum),
        balance_adjustment=_money(new_total_sum - previous_total),
    )


def _serialize_settlement(
    settlement: CommissionSettlement,
    user: AppUser | None,
    account: CommissionAccount | None,
    items: list[CommissionSettlementItem],
) -> CommissionSettlementOut:
    return CommissionSettlementOut(
        id=str(settlement.id),
        user_id=str(settlement.user_id),
        user_name=user.name if user else "Usuario",
        user_role=(user.role if user else "") or "",
        charge_kind=settlement.charge_kind or "freight",
        vas_service=settlement.vas_service,
        payment_timing=settlement.payment_timing,
        event=settlement.event,
        freight_amount=settlement.freight_amount,
        freight_currency=settlement.freight_currency,
        total_amount=settlement.total_amount,
        currency=settlement.currency,
        status=settlement.status,
        account_status=account.status if account else "active",
        settled_at=settlement.settled_at,
        items=[
            CommissionSettlementItemOut(
                id=str(item.id),
                tariff_id=item.tariff_id,
                tariff_name=item.tariff_name,
                tariff_type=item.tariff_type,
                tariff_value=item.tariff_value,
                applied_amount=item.applied_amount,
                currency=item.currency,
            )
            for item in items
        ],
    )


def list_shipment_settlements(db: Session, shipment_id: UUID) -> list[CommissionSettlementOut]:
    settlements = list(
        db.scalars(
            select(CommissionSettlement)
            .where(CommissionSettlement.shipment_id == shipment_id)
            .order_by(CommissionSettlement.settled_at.asc(), CommissionSettlement.id.asc())
        )
    )
    if not settlements:
        return []

    account_ids = {row.account_id for row in settlements}
    user_ids = {row.user_id for row in settlements}
    settlement_ids = [row.id for row in settlements]

    accounts = {row.id: row for row in db.scalars(select(CommissionAccount).where(CommissionAccount.id.in_(account_ids)))}
    users = {row.id: row for row in db.scalars(select(AppUser).where(AppUser.id.in_(user_ids)))}
    items = list(
        db.scalars(
            select(CommissionSettlementItem)
            .where(CommissionSettlementItem.settlement_id.in_(settlement_ids))
            .order_by(CommissionSettlementItem.created_at.asc(), CommissionSettlementItem.id.asc())
        )
    )
    items_by_settlement: dict[UUID, list[CommissionSettlementItem]] = {sid: [] for sid in settlement_ids}
    for item in items:
        items_by_settlement.setdefault(item.settlement_id, []).append(item)

    return [
        _serialize_settlement(
            settlement,
            users.get(settlement.user_id),
            accounts.get(settlement.account_id),
            items_by_settlement.get(settlement.id, []),
        )
        for settlement in settlements
    ]


def settle_shipment_commissions(
    db: Session,
    shipment: ShipmentRecord,
    event: str,
    settled_at: datetime | None = None,
) -> list[CommissionSettlement]:
    """Liquida las comisiones del envío cuando corresponde al momento de pago.

    ``event`` es ``pickup`` al confirmar la recogida o ``delivery`` al confirmar
    la entrega. La operación es idempotente por envío y usuario.
    """
    if event not in {"pickup", "delivery"}:
        return []
    contact = db.get(ShipmentContact, shipment.id)
    payment_timing = (contact.payment_timing if contact else "") or ""
    expected_event = "pickup" if payment_timing == "pago_recogida" else "delivery" if payment_timing == "contra_entrega" else None
    if expected_event != event:
        return []

    freight_amount = shipment.precio_aceptado
    freight_currency = (shipment.moneda or DEFAULT_ACCOUNT_CURRENCY).upper()
    if freight_amount is None or freight_amount <= 0:
        return []

    state = _load_rate_state(db)
    if state is None:
        return []

    participant_ids: list[UUID] = []
    for participant_id in (shipment.remitente_id, shipment.transportador_id):
        if participant_id is not None and participant_id not in participant_ids:
            participant_ids.append(participant_id)
    if not participant_ids:
        return []

    now = settled_at or datetime.now(timezone.utc)
    created: list[CommissionSettlement] = []
    for user_id in participant_ids:
        user = db.get(AppUser, user_id)
        if user is None or not _is_premium(user):
            continue

        account = ensure_commission_account(db, user_id)
        if account.status != "active":
            continue

        existing = db.scalar(
            select(CommissionSettlement).where(
                CommissionSettlement.shipment_id == shipment.id,
                CommissionSettlement.user_id == user_id,
                CommissionSettlement.charge_key == "freight",
            )
        )
        if existing is not None:
            continue

        tariffs, _ = resolve_user_commission_tariffs(db, user, state)
        resolved: list[ResolvedCommission] = []
        for tariff in tariffs:
            item = _calculate_item(
                tariff,
                Decimal(freight_amount),
                freight_currency,
                account.currency,
                state,
            )
            if item is not None and item.applied_amount > 0:
                resolved.append(item)
        if not resolved:
            continue

        settlement_currency = account.currency
        total = _money(sum((item.applied_amount for item in resolved), Decimal("0")))
        settlement = CommissionSettlement(
            id=uuid4(),
            account_id=account.id,
            user_id=user_id,
            shipment_id=shipment.id,
            charge_key="freight",
            charge_kind="freight",
            vas_service=None,
            payment_timing=payment_timing,
            event=event,
            freight_amount=_money(Decimal(freight_amount)),
            freight_currency=freight_currency,
            total_amount=total,
            currency=settlement_currency,
            status="settled",
            settled_at=now,
            created_at=now,
        )
        db.add(settlement)
        db.flush()
        for item in resolved:
            db.add(
                CommissionSettlementItem(
                    id=uuid4(),
                    settlement_id=settlement.id,
                    tariff_id=item.tariff.id,
                    tariff_name=item.tariff.name,
                    tariff_type=item.tariff.type,
                    tariff_value=Decimal(str(item.tariff.value)),
                    applied_amount=item.applied_amount,
                    currency=item.currency,
                    created_at=now,
                )
            )
        account.balance = _money(Decimal(account.balance or 0) + total)
        account.updated_at = now
        created.append(settlement)

    if created:
        db.flush()
    return created


def _vas_usage_result(row: CommissionVasUsage) -> VasUsageResult:
    charged = bool(row.billable and row.settlement_id is not None)
    return VasUsageResult(
        shipment_id=str(row.shipment_id),
        service=row.service,
        sequence=int(row.sequence),
        free_limit=int(row.free_limit),
        billable=bool(row.billable),
        charged=charged,
        settlement_id=str(row.settlement_id) if row.settlement_id else None,
        tariff_name=row.tariff_name if row.billable else None,
        total_amount=row.amount if charged else None,
        currency=row.currency if charged else None,
    )


def _attachment_baseline(db: Session, shipment_id: UUID, service: str) -> int:
    if service == "documents":
        kinds = tuple(ATTACHMENT_KINDS)
    else:
        kinds = ("foto",)
    return int(
        db.scalar(
            select(func.count())
            .select_from(ShipmentAttachment)
            .where(
                ShipmentAttachment.shipment_id == shipment_id,
                ShipmentAttachment.kind.in_(kinds),
            )
        )
        or 0
    )


def record_vas_usage(
    db: Session,
    shipment: ShipmentRecord,
    user_id: UUID | None,
    service: str,
    *,
    reference_id: str | None = None,
    occurred_at: datetime | None = None,
) -> VasUsageResult:
    """Registra un uso VAS y liquida el excedente del tope libre como comisión.

    La demanda es por envío y servicio: los primeros ``free_limit`` usos no
    generan cobro; a partir del siguiente se crea una liquidación por cada uso
    en la cuenta del usuario Premium que realiza la demanda. La operación es
    idempotente cuando se informa ``reference_id`` (documentos y fotos).
    """
    if service not in VAS_SERVICES:
        raise ValueError(f"Servicio VAS no soportado: {service}")

    if reference_id is not None:
        existing_reference = db.scalar(
            select(CommissionVasUsage).where(
                CommissionVasUsage.shipment_id == shipment.id,
                CommissionVasUsage.service == service,
                CommissionVasUsage.reference_id == reference_id,
            )
        )
        if existing_reference is not None:
            return _vas_usage_result(existing_reference)

    # Con autoflush=False, los adjuntos recién añadidos deben verse para
    # calcular la secuencia real del envío.
    db.flush()

    now = occurred_at or datetime.now(timezone.utc)
    user = db.get(AppUser, user_id) if user_id is not None else None
    state = _load_rate_state(db)
    base_tariff, charge_tariff, free_limit, _ = _resolve_vas_tariff(db, user, state, service)

    usage_count = int(
        db.scalar(
            select(func.count())
            .select_from(CommissionVasUsage)
            .where(
                CommissionVasUsage.shipment_id == shipment.id,
                CommissionVasUsage.service == service,
            )
        )
        or 0
    )
    if service in {"documents", "evidence"}:
        sequence = max(usage_count + 1, _attachment_baseline(db, shipment.id, service))
    else:
        sequence = usage_count + 1

    account: CommissionAccount | None = None
    if user is not None:
        account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == user.id))

    billable = False
    amount: Decimal | None = None
    if (
        user is not None
        and _is_premium(user)
        and charge_tariff is not None
        and state is not None
        and sequence > free_limit
    ):
        account = account or ensure_commission_account(db, user.id)
        if account.status == "active":
            amount = _calculate_vas_amount(charge_tariff, shipment, account.currency, state)
            billable = amount is not None and amount > 0

    usage = CommissionVasUsage(
        id=uuid4(),
        shipment_id=shipment.id,
        user_id=user_id if user_id is not None else shipment.remitente_id,
        service=service,
        sequence=sequence,
        reference_id=reference_id,
        free_limit=free_limit,
        billable=False,
        tariff_id=(charge_tariff or base_tariff).id if (charge_tariff or base_tariff) else None,
        tariff_name=(charge_tariff or base_tariff).name if (charge_tariff or base_tariff) else None,
        tariff_type=(charge_tariff or base_tariff).type if (charge_tariff or base_tariff) else None,
        tariff_value=Decimal(str((charge_tariff or base_tariff).value)) if (charge_tariff or base_tariff) else None,
        amount=Decimal("0"),
        currency=account.currency if account else DEFAULT_ACCOUNT_CURRENCY,
        settlement_id=None,
        occurred_at=now,
        created_at=now,
    )

    if billable and amount is not None and account is not None and charge_tariff is not None:
        settlement_currency = account.currency
        settlement = CommissionSettlement(
            id=uuid4(),
            account_id=account.id,
            user_id=account.user_id,
            shipment_id=shipment.id,
            charge_key=f"vas:{service}:{sequence}",
            charge_kind="vas",
            vas_service=service,
            payment_timing="por_demanda",
            event="vas",
            freight_amount=Decimal("0"),
            freight_currency=(shipment.moneda or DEFAULT_ACCOUNT_CURRENCY).upper(),
            total_amount=amount,
            currency=settlement_currency,
            status="settled",
            settled_at=now,
            created_at=now,
        )
        db.add(settlement)
        db.flush()
        db.add(
            CommissionSettlementItem(
                id=uuid4(),
                settlement_id=settlement.id,
                tariff_id=charge_tariff.id,
                tariff_name=charge_tariff.name,
                tariff_type=charge_tariff.type,
                tariff_value=Decimal(str(charge_tariff.value)),
                applied_amount=amount,
                currency=settlement_currency,
                created_at=now,
            )
        )
        account.balance = _money(Decimal(account.balance or 0) + amount)
        account.updated_at = now
        usage.billable = True
        usage.amount = amount
        usage.currency = settlement_currency
        usage.settlement_id = settlement.id

    db.add(usage)
    db.flush()
    return _vas_usage_result(usage)


def serialize_account(db: Session, user: AppUser) -> CommissionAccountOut:
    account = ensure_commission_account(db, user.id)
    settlements = list(
        db.scalars(
            select(CommissionSettlement)
            .where(CommissionSettlement.account_id == account.id)
            .order_by(CommissionSettlement.settled_at.desc(), CommissionSettlement.created_at.desc())
        )
    )
    items_by_settlement: dict[UUID, list[CommissionSettlementItem]] = {}
    if settlements:
        settlement_ids = [row.id for row in settlements]
        items = list(
            db.scalars(
                select(CommissionSettlementItem)
                .where(CommissionSettlementItem.settlement_id.in_(settlement_ids))
                .order_by(CommissionSettlementItem.created_at.asc(), CommissionSettlementItem.id.asc())
            )
        )
        for item in items:
            items_by_settlement.setdefault(item.settlement_id, []).append(item)
    return CommissionAccountOut(
        id=str(account.id),
        user_id=str(user.id),
        currency=account.currency,
        balance=account.balance,
        status=account.status,
        created_at=account.created_at,
        updated_at=account.updated_at,
        settlements=[
            _serialize_settlement(settlement, user, account, items_by_settlement.get(settlement.id, []))
            for settlement in settlements
        ],
    )
