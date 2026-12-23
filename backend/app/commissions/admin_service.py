"""Administrative queries and account-statement delivery for commissions."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.commissions.models import (
    CommissionAccount,
    CommissionCollection,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.commissions.schemas import (
    AccountStatementSendOut,
    AdminChargeActorSummaryOut,
    AdminChargeShipmentDetailOut,
    AdminChargeShipmentSummaryOut,
    AdminCommissionSettlementOut,
    AdminVasSettlementDetailOut,
    AdminVasUsageOut,
    CommissionSettlementItemOut,
    UserAccountStatementLineOut,
    UserAccountStatementSendOut,
)
from app.commissions.service import list_shipment_settlements
from app.commissions.statement import (
    ACCOUNT_STATUS_LABELS,
    CHARGE_KIND_LABELS,
    EVENT_LABELS,
    PAYMENT_TIMING_LABELS,
    ROLE_LABELS,
    VAS_SERVICE_LABELS,
    build_account_statement_pdf,
    build_user_account_statement_pdf,
)
from app.core.audit import audit_event
from app.core.config import settings
from app.core.timezone import to_local
from app.email.service import EmailAttachment, EmailError, send_email
from app.shipments.models import ShipmentContact, ShipmentRecord

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "email" / "templates"
MONEY_QUANT = Decimal("0.01")
VAS_CONCEPT_LABELS = {
    "tracking": "Tracking Envío Adicional",
    "documents": "Gestión de documentos adjuntos",
    "evidence": "Evidencia de envío",
}
VAS_DETAIL_LABELS = {
    "documents": ("Archivos adjuntados", "Archivos adicionales adjuntados"),
    "evidence": ("Fotografías adjuntadas", "Fotografías adicionales adjuntadas"),
    "tracking": (
        "Consultas de tracking realizadas",
        "Consultas de tracking adicionales realizadas",
    ),
}


def _money(value: Decimal | None, currency: str = "COP") -> str:
    if value is None:
        return "No registrado"
    amount = f"{Decimal(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{currency} {amount}"


def _code(shipment_id: UUID) -> str:
    return str(shipment_id).split("-", 1)[0].upper()


def _users_map(db: Session, users: list[AppUser]) -> dict[UUID, AppUser]:
    return {user.id: user for user in users}


def _load_users(db: Session, user_ids: set[UUID]) -> dict[UUID, AppUser]:
    if not user_ids:
        return {}
    rows = db.scalars(select(AppUser).where(AppUser.id.in_(user_ids))).all()
    return _users_map(db, list(rows))


def _user_ids_for_shipment(shipment: ShipmentRecord) -> set[UUID]:
    return {
        value
        for value in (shipment.remitente_id, shipment.transportador_id, shipment.destinatario_id)
        if value is not None
    }


def _summary_from_shipment(
    shipment: ShipmentRecord,
    *,
    settlement_count: int,
    total_charged: Decimal,
    currency: str,
    last_settled_at: datetime,
    users: dict[UUID, AppUser],
    charged_users: list[AdminChargeActorSummaryOut] | None = None,
) -> AdminChargeShipmentSummaryOut:
    sender = users.get(shipment.remitente_id)
    recipient = users.get(shipment.destinatario_id) if shipment.destinatario_id else None
    carrier = users.get(shipment.transportador_id) if shipment.transportador_id else None
    recipient_name = (
        recipient.name
        if recipient is not None
        else (shipment.tercero_nombre or shipment.nombre_resp_destino or None)
    )
    return AdminChargeShipmentSummaryOut(
        shipment_id=str(shipment.id),
        code=_code(shipment.id),
        status=shipment.estado or "",
        origin=shipment.dir_recogida,
        destination=shipment.dir_entrega,
        description=shipment.descripcion_contenido,
        freight_amount=shipment.precio_aceptado,
        freight_currency=(shipment.moneda or "COP").upper(),
        sender_name=(sender.name if sender is not None else shipment.nombre_resp_remitente) or "Remitente",
        sender_email=sender.email if sender is not None else None,
        recipient_name=recipient_name,
        recipient_email=recipient.email if recipient is not None else None,
        carrier_name=carrier.name if carrier is not None else None,
        carrier_email=carrier.email if carrier is not None else None,
        settlement_count=settlement_count,
        total_charged=total_charged,
        currency=currency,
        last_settled_at=last_settled_at,
        created_at=shipment.created_at,
        charged_users=charged_users or [],
    )


def list_charge_shipments(
    db: Session,
    *,
    query: str | None = None,
    limit: int = 100,
) -> list[AdminChargeShipmentSummaryOut]:
    aggregates = db.execute(
        select(
            CommissionSettlement.shipment_id,
            func.count(CommissionSettlement.id),
            func.sum(CommissionSettlement.total_amount),
            func.max(CommissionSettlement.settled_at),
            func.max(CommissionSettlement.currency),
        )
        .group_by(CommissionSettlement.shipment_id)
        .order_by(func.max(CommissionSettlement.settled_at).desc())
    ).all()
    if not aggregates:
        return []

    shipment_ids = [row[0] for row in aggregates]
    shipments = {
        row.id: row
        for row in db.scalars(select(ShipmentRecord).where(ShipmentRecord.id.in_(shipment_ids)))
    }
    user_ids: set[UUID] = set()
    for shipment in shipments.values():
        user_ids.update(_user_ids_for_shipment(shipment))
    users = _load_users(db, user_ids)

    items: list[AdminChargeShipmentSummaryOut] = []
    for shipment_id, count, total, last_settled_at, currency in aggregates:
        shipment = shipments.get(shipment_id)
        if shipment is None or last_settled_at is None:
            continue
        summary = _summary_from_shipment(
            shipment,
            settlement_count=int(count or 0),
            total_charged=Decimal(total or 0).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP),
            currency=(currency or "COP").upper(),
            last_settled_at=last_settled_at,
            users=users,
        )
        if query and query.strip():
            needle = query.strip().casefold()
            haystack = " ".join(
                str(value or "")
                for value in (
                    summary.code,
                    summary.status,
                    summary.origin,
                    summary.destination,
                    summary.description,
                    summary.sender_name,
                    summary.recipient_name,
                    summary.carrier_name,
                )
            ).casefold()
            if needle not in haystack:
                continue
        items.append(summary)
        if len(items) >= limit:
            break

    if items:
        included_ids = [UUID(item.shipment_id) for item in items]
        actor_rows = db.execute(
            select(
                CommissionSettlement.shipment_id,
                CommissionSettlement.user_id,
                CommissionSettlement.currency,
                func.count(CommissionSettlement.id),
                func.sum(CommissionSettlement.total_amount),
            )
            .where(CommissionSettlement.shipment_id.in_(included_ids))
            .group_by(
                CommissionSettlement.shipment_id,
                CommissionSettlement.user_id,
                CommissionSettlement.currency,
            )
            .order_by(
                CommissionSettlement.shipment_id.asc(),
                func.sum(CommissionSettlement.total_amount).desc(),
            )
        ).all()
        missing_user_ids = {row.user_id for row in actor_rows} - set(users)
        if missing_user_ids:
            users.update(_load_users(db, missing_user_ids))
        actors_by_shipment: dict[UUID, list[AdminChargeActorSummaryOut]] = defaultdict(list)
        for shipment_id, user_id, currency, count, total in actor_rows:
            actor = users.get(user_id)
            actors_by_shipment[shipment_id].append(
                AdminChargeActorSummaryOut(
                    user_id=str(user_id),
                    user_name=(actor.name if actor is not None else "Usuario"),
                    user_role=(actor.role if actor is not None else "") or "",
                    user_email=actor.email if actor is not None else None,
                    settlement_count=int(count or 0),
                    total_charged=Decimal(total or 0).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP),
                    currency=(currency or "COP").upper(),
                )
            )
        for item in items:
            item.charged_users = actors_by_shipment.get(UUID(item.shipment_id), [])
    return items


def _admin_settlement_out(
    settlement,
    user: AppUser | None,
) -> AdminCommissionSettlementOut:
    payload = settlement.model_dump()
    payload["user_email"] = user.email if user is not None else None
    return AdminCommissionSettlementOut.model_validate(payload)


def _build_vas_detail(
    settlement: AdminCommissionSettlementOut,
    usages: list[CommissionVasUsage],
) -> AdminVasSettlementDetailOut:
    service = (settlement.vas_service or "").strip().casefold()
    service_label = VAS_CONCEPT_LABELS.get(
        service,
        VAS_SERVICE_LABELS.get(service, "Servicio adicional"),
    )
    total_label, additional_label = VAS_DETAIL_LABELS.get(
        service,
        ("Usos realizados", "Usos adicionales realizados"),
    )
    total_usages = len(usages)
    additional_usages = sum(
        1 for row in usages if bool(row.billable or row.settlement_id is not None)
    )
    free_usages = max(total_usages - additional_usages, 0)
    current_settlement_id = str(settlement.id)
    current_usage = next(
        (row for row in usages if row.settlement_id and str(row.settlement_id) == current_settlement_id),
        None,
    )
    if current_usage is not None:
        free_limit = int(current_usage.free_limit)
    elif usages:
        free_limit = int(usages[0].free_limit)
    else:
        free_limit = 0
    if not usages:
        total_usages = 1
        additional_usages = 1
        free_usages = 0

    item = settlement.items[0] if settlement.items else None
    return AdminVasSettlementDetailOut(
        service=service or "vas",
        service_label=service_label,
        total_label=total_label,
        additional_label=additional_label,
        total_usages=total_usages,
        additional_usages=additional_usages,
        free_usages=free_usages,
        free_limit=free_limit,
        current_sequence=int(current_usage.sequence) if current_usage is not None else None,
        tariff_name=item.tariff_name if item is not None else service_label,
        tariff_type=item.tariff_type if item is not None else "fijo",
        tariff_value=item.tariff_value if item is not None else _money_value(settlement.total_amount),
        applied_amount=_money_value(settlement.total_amount),
        currency=settlement.currency,
        usages=[
            AdminVasUsageOut(
                id=str(row.id),
                sequence=int(row.sequence),
                reference_id=row.reference_id,
                free_limit=int(row.free_limit),
                billable=bool(row.billable),
                charged=bool(row.billable and row.settlement_id is not None),
                tariff_name=row.tariff_name,
                amount=_money_value(row.amount),
                currency=row.currency or settlement.currency,
                occurred_at=row.occurred_at,
                settlement_id=str(row.settlement_id) if row.settlement_id else None,
                is_current=bool(
                    row.settlement_id and str(row.settlement_id) == current_settlement_id
                ),
            )
            for row in usages
        ],
    )


def _money_value(value: Decimal | int | float | None) -> Decimal:
    return Decimal(value or 0).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def get_charge_shipment_detail(
    db: Session,
    shipment_id: UUID,
) -> AdminChargeShipmentDetailOut | None:
    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        return None
    settlements = list_shipment_settlements(db, shipment_id)
    if not settlements:
        return None

    user_ids = _user_ids_for_shipment(shipment)
    user_ids.update(UUID(item.user_id) for item in settlements)
    users = _load_users(db, user_ids)

    detail_settlements = [
        _admin_settlement_out(item, users.get(UUID(item.user_id))) for item in settlements
    ]

    vas_usages = list(
        db.scalars(
            select(CommissionVasUsage)
            .where(CommissionVasUsage.shipment_id == shipment_id)
            .order_by(CommissionVasUsage.sequence.asc(), CommissionVasUsage.id.asc())
        )
    )
    usages_by_key: dict[tuple[UUID, str], list[CommissionVasUsage]] = defaultdict(list)
    for row in vas_usages:
        usages_by_key[(row.user_id, row.service)].append(row)
    for settlement_out in detail_settlements:
        if settlement_out.charge_kind != "vas" or not settlement_out.vas_service:
            continue
        usage_rows = usages_by_key.get(
            (UUID(settlement_out.user_id), settlement_out.vas_service),
            [],
        )
        settlement_out.vas_detail = _build_vas_detail(settlement_out, usage_rows)
    total = sum((item.total_amount for item in detail_settlements), Decimal("0")).quantize(
        MONEY_QUANT,
        rounding=ROUND_HALF_UP,
    )
    last_settled_at = max(item.settled_at for item in settlements)
    currency = detail_settlements[0].currency if detail_settlements else "COP"
    actor_totals: dict[tuple[str, str], dict] = {}
    for item in detail_settlements:
        key = (item.user_id, item.currency)
        entry = actor_totals.setdefault(
            key,
            {
                "user_id": item.user_id,
                "user_name": item.user_name,
                "user_role": item.user_role,
                "user_email": item.user_email,
                "settlement_count": 0,
                "total_charged": Decimal("0"),
                "currency": item.currency,
            },
        )
        entry["settlement_count"] += 1
        entry["total_charged"] += Decimal(item.total_amount or 0)
    charged_users = [
        AdminChargeActorSummaryOut(
            **{
                **entry,
                "total_charged": _money_value(entry["total_charged"]),
            }
        )
        for entry in actor_totals.values()
    ]
    summary = _summary_from_shipment(
        shipment,
        settlement_count=len(detail_settlements),
        total_charged=total,
        currency=currency,
        last_settled_at=last_settled_at,
        users=users,
        charged_users=charged_users,
    )
    contact = db.get(ShipmentContact, shipment.id)
    return AdminChargeShipmentDetailOut(
        **summary.model_dump(),
        accepted_value=shipment.precio_aceptado,
        payment_timing=contact.payment_timing if contact else None,
        payment_method=contact.payment_method if contact else None,
        payment_provider=contact.payment_provider if contact else None,
        pickup_at=shipment.hora_recogida_real,
        delivered_at=shipment.hora_entrega_real,
        suggested_delivery_at=shipment.hora_entrega_sugerida,
        settlements=detail_settlements,
    )


def _concept_label(settlement: AdminCommissionSettlementOut) -> str:
    if settlement.charge_kind == "vas":
        service = VAS_SERVICE_LABELS.get(settlement.vas_service or "", "Servicio adicional")
        return f"{CHARGE_KIND_LABELS['vas']} · {service}"
    event = EVENT_LABELS.get(settlement.event, settlement.event)
    return f"{CHARGE_KIND_LABELS['freight']} · {event}"


def _item_value_label(item: CommissionSettlementItemOut) -> str:
    if item.tariff_type == "porcentaje":
        return f"{item.tariff_value}%"
    return _money(item.tariff_value, "USD")


def _item_type_label(item: CommissionSettlementItemOut) -> str:
    return {
        "fijo": "Fijo",
        "porcentaje": "Porcentaje",
        "por_envio": "Por envío",
        "mensual": "Mensual",
    }.get(item.tariff_type, item.tariff_type)


def _statement_email_context(
    *,
    statement_number: str,
    generated_at: datetime,
    settlement: AdminCommissionSettlementOut,
    shipment: AdminChargeShipmentDetailOut,
    actor: AppUser,
) -> dict:
    base_url = settings.frontend_base_url
    concept = _concept_label(settlement)
    payment_timing = PAYMENT_TIMING_LABELS.get(
        settlement.payment_timing, settlement.payment_timing
    )
    items = [
        {
            "concept": concept,
            "payment_timing": payment_timing,
            "tariff_name": item.tariff_name,
            "type_label": _item_type_label(item),
            "value_label": _item_value_label(item),
            "applied_label": _money(item.applied_amount, item.currency),
        }
        for item in settlement.items
    ]
    if not items:
        items = [
            {
                "concept": concept,
                "payment_timing": payment_timing,
                "tariff_name": "Sin detalle de tarifa",
                "type_label": "-",
                "value_label": "-",
                "applied_label": _money(settlement.total_amount, settlement.currency),
            }
        ]
    return {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "URL_SISTEMA": base_url,
        "NUMERO_CUENTA": statement_number,
        "FECHA_GENERACION": to_local(generated_at).strftime("%d/%m/%Y %H:%M"),
        "NOMBRE_ACTOR": settlement.user_name,
        "ROL_ACTOR": ROLE_LABELS.get(settlement.user_role, settlement.user_role or "Usuario"),
        "EMAIL_ACTOR": actor.email,
        "EMPRESA_ACTOR": actor.company or "No registrada",
        "TELEFONO_ACTOR": actor.phone or "No registrado",
        "ESTADO_CUENTA": ACCOUNT_STATUS_LABELS.get(
            settlement.account_status, settlement.account_status
        ),
        "CODIGO_ENVIO": shipment.code,
        "ESTADO_ENVIO": shipment.status,
        "ORIGEN": shipment.origin,
        "DESTINO": shipment.destination,
        "DESCRIPCION": shipment.description or "Sin descripción",
        "TIPO_COBRO": concept,
        "MOMENTO_PAGO": payment_timing,
        "ITEMS": items,
        "TOTAL": _money(settlement.total_amount, settlement.currency),
        "MONEDA": settlement.currency,
    }


def send_account_statement(
    db: Session,
    settlement_id: UUID,
    *,
    admin_id: str,
) -> AccountStatementSendOut:
    settlement = db.get(CommissionSettlement, settlement_id)
    if settlement is None:
        raise HTTPException(status_code=404, detail="Cobro no encontrado")
    actor = db.get(AppUser, settlement.user_id)
    if actor is None or not (actor.email or "").strip():
        raise HTTPException(
            status_code=409,
            detail="El actor del cobro no tiene un correo electrónico registrado",
        )
    detail = get_charge_shipment_detail(db, settlement.shipment_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Envío del cobro no encontrado")
    settlement_out = next(
        (item for item in detail.settlements if item.id == str(settlement.id)),
        None,
    )
    if settlement_out is None:
        raise HTTPException(status_code=404, detail="Detalle del cobro no encontrado")

    generated_at = datetime.now(timezone.utc)
    statement_number = f"CC-{detail.code}-{str(settlement.id).split('-', 1)[0].upper()}"
    pdf = build_account_statement_pdf(
        statement_number=statement_number,
        generated_at=generated_at,
        settlement=settlement_out,
        shipment=detail,
        actor=actor,
    )
    template = (TEMPLATES_DIR / "account_statement.html").read_text(encoding="utf-8")
    context = _statement_email_context(
        statement_number=statement_number,
        generated_at=generated_at,
        settlement=settlement_out,
        shipment=detail,
        actor=actor,
    )
    subject = f"Cuenta de cobro {statement_number} · Envío {detail.code} - Envío Fácil"
    attachment = EmailAttachment(
        filename=f"CuentaCobro_{detail.code}_{str(settlement.id).split('-', 1)[0].upper()}.pdf",
        content=pdf,
        mime_type="application/pdf",
    )
    try:
        result = send_email(
            to=actor.email,
            subject=subject,
            template=template,
            context=context,
            attachments=[attachment],
        )
    except EmailError as exc:
        audit_event(
            "commission_account_statement_email",
            "error",
            admin_id=admin_id,
            settlement_id=str(settlement.id),
            shipment_id=str(settlement.shipment_id),
            recipient=actor.email,
        )
        raise HTTPException(
            status_code=502,
            detail=f"No fue posible enviar la cuenta de cobro: {exc}",
        ) from exc

    audit_event(
        "commission_account_statement_email",
        "success",
        admin_id=admin_id,
        settlement_id=str(settlement.id),
        shipment_id=str(settlement.shipment_id),
        recipient=actor.email,
        statement_number=statement_number,
    )
    return AccountStatementSendOut(
        sent=True,
        settlement_id=str(settlement.id),
        shipment_id=str(settlement.shipment_id),
        shipment_code=detail.code,
        recipient=actor.email,
        actor_name=actor.name,
        statement_number=statement_number,
        amount=settlement.total_amount,
        currency=settlement.currency,
        sent_at=generated_at,
        message_id=result.message_id,
    )


def _user_statement_line_concept(line: UserAccountStatementLineOut) -> str:
    if line.charge_kind == "vas":
        service = VAS_SERVICE_LABELS.get(line.vas_service or "", "Servicio adicional")
        return f"Servicio VAS · {service}"
    event = EVENT_LABELS.get(line.event, line.event)
    return f"Comisión de flete · {event}"


def _user_statement_email_context(
    *,
    statement_number: str,
    generated_at: datetime,
    actor: AppUser,
    account: CommissionAccount,
    billed_total: Decimal,
    collected_total: Decimal,
    outstanding_total: Decimal,
    lines: list[UserAccountStatementLineOut],
) -> dict:
    base_url = settings.frontend_base_url
    currency = (account.currency or "COP").upper()
    return {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "URL_SISTEMA": base_url,
        "NUMERO_CUENTA": statement_number,
        "FECHA_GENERACION": to_local(generated_at).strftime("%d/%m/%Y %H:%M"),
        "NOMBRE_ACTOR": actor.name,
        "ROL_ACTOR": ROLE_LABELS.get(actor.role, actor.role or "Usuario"),
        "EMAIL_ACTOR": actor.email,
        "EMPRESA_ACTOR": actor.company or "No registrada",
        "TELEFONO_ACTOR": actor.phone or "No registrado",
        "ESTADO_CUENTA": ACCOUNT_STATUS_LABELS.get(account.status, account.status),
        "TOTAL_LIQUIDADO": _money(billed_total, currency),
        "TOTAL_RECAUDADO": _money(collected_total, currency),
        "CARTERA_PENDIENTE": _money(outstanding_total, currency),
        "CANTIDAD_COBROS": str(len(lines)),
        "ITEMS": [
            {
                "date": to_local(line.settled_at).strftime("%d/%m/%Y"),
                "code": line.shipment_code,
                "concept": _user_statement_line_concept(line),
                "amount": _money(line.total_amount, line.currency),
            }
            for line in lines
        ],
    }


def send_user_account_statement(
    db: Session,
    user_id: UUID,
    *,
    admin_id: str,
) -> UserAccountStatementSendOut:
    actor = db.get(AppUser, user_id)
    if actor is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if not (actor.email or "").strip():
        raise HTTPException(
            status_code=409,
            detail="El usuario no tiene un correo electrónico registrado",
        )
    account = db.scalar(
        select(CommissionAccount).where(CommissionAccount.user_id == user_id)
    )
    if account is None:
        raise HTTPException(
            status_code=404,
            detail="El usuario no tiene una cuenta de comisiones",
        )
    settlements = list(
        db.scalars(
            select(CommissionSettlement)
            .where(CommissionSettlement.user_id == user_id)
            .order_by(CommissionSettlement.settled_at.asc(), CommissionSettlement.id.asc())
        )
    )
    if not settlements:
        raise HTTPException(
            status_code=404,
            detail="El usuario no tiene cobros liquidados",
        )

    settlement_ids = [row.id for row in settlements]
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

    lines = [
        UserAccountStatementLineOut(
            settlement_id=str(settlement.id),
            shipment_id=str(settlement.shipment_id),
            shipment_code=_code(settlement.shipment_id),
            charge_kind=settlement.charge_kind or "freight",
            vas_service=settlement.vas_service,
            event=settlement.event,
            payment_timing=settlement.payment_timing,
            total_amount=_money_value(settlement.total_amount),
            currency=(settlement.currency or "COP").upper(),
            settled_at=settlement.settled_at,
            items=[
                CommissionSettlementItemOut(
                    id=str(item.id),
                    tariff_id=item.tariff_id,
                    tariff_name=item.tariff_name,
                    tariff_type=item.tariff_type,
                    tariff_value=item.tariff_value,
                    applied_amount=_money_value(item.applied_amount),
                    currency=(item.currency or "COP").upper(),
                )
                for item in items_by_settlement.get(settlement.id, [])
            ],
        )
        for settlement in settlements
    ]
    currency = (account.currency or lines[0].currency or "COP").upper()
    billed_total = _money_value(sum((line.total_amount for line in lines), Decimal("0")))
    collected_raw = db.scalar(
        select(func.coalesce(func.sum(CommissionCollection.amount), 0)).where(
            CommissionCollection.account_id == account.id
        )
    )
    collected_total = _money_value(collected_raw or 0)
    outstanding_total = _money_value(max(billed_total - collected_total, Decimal("0")))

    generated_at = datetime.now(timezone.utc)
    user_code = str(actor.id).split("-", 1)[0].upper()
    stamp = generated_at.strftime("%Y%m%d%H%M%S")
    statement_number = f"CC-USR-{user_code}-{stamp}"
    pdf = build_user_account_statement_pdf(
        statement_number=statement_number,
        generated_at=generated_at,
        actor=actor,
        account_status=account.status,
        currency=currency,
        billed_total=billed_total,
        collected_total=collected_total,
        outstanding_total=outstanding_total,
        lines=lines,
    )
    template = (TEMPLATES_DIR / "account_statement_user.html").read_text(encoding="utf-8")
    context = _user_statement_email_context(
        statement_number=statement_number,
        generated_at=generated_at,
        actor=actor,
        account=account,
        billed_total=billed_total,
        collected_total=collected_total,
        outstanding_total=outstanding_total,
        lines=lines,
    )
    subject = f"Cuenta de cobro {statement_number} · Estado de cuenta - Envío Fácil"
    attachment = EmailAttachment(
        filename=f"CuentaCobro_Usuario_{user_code}_{stamp}.pdf",
        content=pdf,
        mime_type="application/pdf",
    )
    try:
        result = send_email(
            to=actor.email,
            subject=subject,
            template=template,
            context=context,
            attachments=[attachment],
        )
    except EmailError as exc:
        audit_event(
            "commission_user_account_statement_email",
            "error",
            admin_id=admin_id,
            user_id=str(actor.id),
            account_id=str(account.id),
            recipient=actor.email,
        )
        raise HTTPException(
            status_code=502,
            detail=f"No fue posible enviar la cuenta de cobro: {exc}",
        ) from exc

    audit_event(
        "commission_user_account_statement_email",
        "success",
        admin_id=admin_id,
        user_id=str(actor.id),
        account_id=str(account.id),
        recipient=actor.email,
        statement_number=statement_number,
        total_amount=str(billed_total),
    )
    return UserAccountStatementSendOut(
        sent=True,
        user_id=str(actor.id),
        account_id=str(account.id),
        recipient=actor.email,
        actor_name=actor.name,
        statement_number=statement_number,
        billed_total=billed_total,
        collected_total=collected_total,
        outstanding_total=outstanding_total,
        currency=currency,
        settlement_count=len(lines),
        sent_at=generated_at,
        message_id=result.message_id,
    )
