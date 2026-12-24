"""Detección automática de envíos en tránsito con entrega estimada excedida."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from sqlalchemy import exists, func, inspect, select, update
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.chat.models import ChatMessageRecord
from app.core.timezone import to_local
from app.email.config import email_settings
from app.incidents.models import ShipmentIncidentRecord
from app.notifications import preferences
from app.shipments.durations import elapsed_since_previous_transition
from app.shipments.email_notifications import send_shipment_incident_email
from app.shipments.models import ShipmentRecord, ShipmentStatusHistory

logger = logging.getLogger(__name__)

OVERDUE_DELIVERY_GRACE = timedelta(hours=2)
OVERDUE_INCIDENT_TYPE = "Fecha de entrega excedida"
OVERDUE_INCIDENT_CATEGORY = "transportista"
OVERDUE_INCIDENT_SEVERITY = "critical"
OVERDUE_INCIDENT_SEVERITY_LABEL = "Nivel 1 - Crítica"
OVERDUE_INCIDENT_ACTIONS = (
    "Incidente generado automáticamente. El transportador queda bloqueado para nuevas pujas."
)
OVERDUE_INCIDENT_STATUS = "INCIDENTE"


def _shipment_code(shipment: ShipmentRecord) -> str:
    return str(shipment.id).split("-", 1)[0].upper()


def _has_users_table(db: Session) -> bool:
    try:
        bind = db.get_bind()
        return bind is not None and inspect(bind).has_table("users")
    except Exception:
        return False


def _format_estimated_at(value: datetime) -> str:
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def _delivery_reference_at(shipment: ShipmentRecord) -> datetime | None:
    return (
        shipment.hora_entrega_estimada
        or shipment.hora_entrega_sugerida
        or shipment.hora_recogida_real
        or shipment.created_at
    )


def _delivery_reference_label(shipment: ShipmentRecord) -> str:
    if shipment.hora_entrega_estimada is not None:
        return "la fecha y hora estimada de entrega"
    if shipment.hora_entrega_sugerida is not None:
        return "la fecha y hora de entrega deseada"
    return "la fecha de referencia de la entrega"


def _incident_description(shipment: ShipmentRecord) -> str:
    reference_at = _delivery_reference_at(shipment)
    stamp = _format_estimated_at(reference_at) if reference_at is not None else "No registrada"
    return (
        f"Fecha de entrega excedida: {_delivery_reference_label(shipment)} "
        f"({stamp}) superó en más de 2 horas la fecha y hora actual."
    )


def _chat_body(record: ShipmentIncidentRecord, shipment: ShipmentRecord) -> str:
    lines = [
        f"🚨 Incidente {record.code} ({record.severity_label})",
        f"Tipo: {', '.join(str(value) for value in (record.types or []))}",
        f"Envío: {_shipment_code(shipment)}",
        f"Descripción: {record.description}",
    ]
    if record.actions:
        lines.append(f"Acciones tomadas: {record.actions}")
    return "\n".join(lines)[:4000]


def _next_incident_number(db: Session, prefix: str) -> int:
    codes = list(
        db.scalars(
            select(ShipmentIncidentRecord.code).where(
                ShipmentIncidentRecord.code.like(f"{prefix}%")
            )
        )
    )
    highest = 0
    for code in codes:
        try:
            highest = max(highest, int(str(code).rsplit("-", 1)[1]))
        except (IndexError, ValueError):
            continue
    return highest + 1


def _block_carrier(
    db: Session,
    carrier_id: UUID | None,
    shipment: ShipmentRecord,
    incident_code: str,
    reference: datetime,
) -> None:
    if carrier_id is None or not _has_users_table(db):
        return
    reason = (
        f"Incidente {incident_code}: fecha de entrega excedida en el envío "
        f"{_shipment_code(shipment)}"
    )
    db.execute(
        update(AppUser)
        .where(AppUser.id == carrier_id)
        .values(
            bids_blocked=True,
            bids_blocked_at=func.coalesce(AppUser.bids_blocked_at, reference),
            bids_blocked_reason=reason,
        )
    )


def _deliver_incident_email(
    db: Session,
    shipment: ShipmentRecord,
    record: ShipmentIncidentRecord,
) -> None:
    if not _has_users_table(db):
        record.email_status = "failed"
        record.email_error = "El envío no tiene correo del remitente"
        return
    sender_email = db.scalar(select(AppUser.email).where(AppUser.id == shipment.remitente_id))
    if not (sender_email or "").strip():
        record.email_status = "failed"
        record.email_error = "El envío no tiene correo del remitente"
        return
    if not preferences.is_notification_enabled(
        db,
        shipment.remitente_id,
        preferences.SHIPMENT_INCIDENT,
    ):
        record.email_status = "disabled"
        record.email_error = "El remitente desactivó la notificación de incidencias"
        return
    if send_shipment_incident_email(db, shipment):
        record.email_status = "sent"
        record.email_sent_at = datetime.now(timezone.utc)
    elif not email_settings.enabled:
        record.email_status = "disabled"
        record.email_error = "El servicio de email está deshabilitado (EMAIL_ENABLED=false)"
    else:
        record.email_status = "failed"
        record.email_error = "No fue posible enviar el correo del incidente al remitente"


def generate_overdue_transit_incidents(db: Session, now: datetime | None = None) -> int:
    """Genera incidentes para envíos EN_TRANSITO con entrega estimada vencida > 2 h.

    Por cada envío afectado se registra un incidente de fecha de entrega
    excedida, se cambia el estado del envío a INCIDENTE, se bloquea al
    transportador para nuevas pujas, se publica el incidente en el chat y se
    envía el correo de incidente al remitente.
    """
    reference = now or datetime.now(timezone.utc)
    if reference.tzinfo is None:
        reference = reference.replace(tzinfo=timezone.utc)
    cutoff = reference - OVERDUE_DELIVERY_GRACE
    delivery_reference = func.coalesce(
        ShipmentRecord.hora_entrega_estimada,
        ShipmentRecord.hora_entrega_sugerida,
        ShipmentRecord.hora_recogida_real,
        ShipmentRecord.created_at,
    )

    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(
                ShipmentRecord.estado == "EN_TRANSITO",
                delivery_reference <= cutoff,
                ShipmentRecord.deleted_at.is_(None),
                ShipmentRecord.transportador_id.is_not(None),
                ~exists().where(ShipmentIncidentRecord.shipment_id == ShipmentRecord.id),
            )
            .with_for_update(skip_locked=True)
        )
    )
    if not shipments:
        return 0

    year = to_local(reference).year
    prefix = f"INC-{year}-"
    next_number = _next_incident_number(db, prefix)
    created: list[tuple[ShipmentRecord, ShipmentIncidentRecord]] = []

    for shipment in shipments:
        carrier_id = shipment.transportador_id
        incident_code = f"{prefix}{next_number:04d}"
        next_number += 1
        description = _incident_description(shipment)
        record = ShipmentIncidentRecord(
            id=uuid4(),
            code=incident_code,
            shipment_id=shipment.id,
            reporter_id=carrier_id,
            types=[OVERDUE_INCIDENT_TYPE],
            categories=[OVERDUE_INCIDENT_CATEGORY],
            severity=OVERDUE_INCIDENT_SEVERITY,
            severity_label=OVERDUE_INCIDENT_SEVERITY_LABEL,
            incident_code_value="",
            description=description,
            actions=OVERDUE_INCIDENT_ACTIONS,
            occurred_at=reference,
            latitude=None,
            longitude=None,
            accuracy_m=None,
            location_address=None,
            photo_attachment_id=None,
            email_status="not_sent",
            created_at=reference,
            updated_at=reference,
        )
        chat_message = ChatMessageRecord(
            id=uuid4(),
            shipment_id=shipment.id,
            author_id=carrier_id,
            body=_chat_body(record, shipment),
            attachments=[],
            created_at=reference,
        )
        record.chat_message_id = chat_message.id
        previous_status = shipment.estado
        elapsed_seconds = elapsed_since_previous_transition(db, shipment, reference)
        shipment.estado = OVERDUE_INCIDENT_STATUS
        shipment.updated_at = reference
        db.add(record)
        db.add(chat_message)
        db.add(
            ShipmentStatusHistory(
                id=uuid4(),
                shipment_id=shipment.id,
                from_status=previous_status,
                to_status=OVERDUE_INCIDENT_STATUS,
                actor_id=carrier_id,
                observation=description,
                occurred_at=reference,
                elapsed_seconds=elapsed_seconds,
                operation="incident",
            )
        )
        _block_carrier(db, carrier_id, shipment, incident_code, reference)
        created.append((shipment, record))

    db.commit()

    for shipment, record in created:
        _deliver_incident_email(db, shipment, record)
        record.updated_at = datetime.now(timezone.utc)
    if created:
        db.commit()

    return len(created)
