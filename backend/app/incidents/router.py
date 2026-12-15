from datetime import datetime, timezone
from decimal import Decimal
from html import escape
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.core.timezone import local_now, to_local
from app.db.session import get_db
from app.email.config import email_settings
from app.email.service import EmailAttachment, EmailError, send_email
from app.incidents.models import ShipmentIncidentRecord
from app.incidents.schemas import (
    IncidentContextOut,
    IncidentCreateCommand,
    IncidentListOut,
    IncidentOut,
    IncidentUpdateCommand,
)
from app.shipments.email_notifications import notify_shipment_transition
from app.shipments.evidence import store_incident_photo
from app.shipments.models import (
    ShipmentAttachment,
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)

router = APIRouter(prefix="/shipments", tags=["incidentes"])

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def _shipment_uuid(shipment_id: str) -> UUID:
    try:
        return UUID(shipment_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Envío no encontrado") from exc


def _shipment_for_user(db: Session, user: AuthenticatedUser, shipment_id: str) -> ShipmentRecord:
    shipment = db.get(ShipmentRecord, _shipment_uuid(shipment_id))
    if shipment is None:
        raise HTTPException(status_code=404, detail="Envío no encontrado")
    if not user.is_admin:
        try:
            user_id = UUID(user.id)
        except ValueError as exc:
            raise HTTPException(status_code=401, detail="Sesión inválida") from exc
        participants = {shipment.remitente_id, shipment.destinatario_id, shipment.transportador_id}
        if user_id not in participants:
            raise HTTPException(status_code=403, detail="No participas en este envío")
    return shipment


def _contact_data(db: Session, shipment: ShipmentRecord, reporter: AppUser | None) -> dict:
    sender = db.get(AppUser, shipment.remitente_id)
    recipient = db.get(AppUser, shipment.destinatario_id) if shipment.destinatario_id else None
    carrier = db.get(AppUser, shipment.transportador_id) if shipment.transportador_id else None
    contact = db.get(ShipmentContact, shipment.id)
    recipient_email = (
        (contact.destination_email if contact is not None else "")
        or (recipient.email if recipient is not None else "")
        or ""
    ).strip()
    recipient_phone = (
        (contact.destination_phone if contact is not None else "")
        or (recipient.phone if recipient is not None else "")
        or ""
    ).strip()
    carrier_name = (
        (carrier.name if carrier is not None else "")
        or (reporter.name if reporter is not None and reporter.role == "transportista" else "")
    )
    return {
        "sender": sender,
        "recipient": recipient,
        "carrier": carrier,
        "sender_email": (sender.email if sender is not None else "").strip(),
        "recipient_email": recipient_email,
        "recipient_phone": recipient_phone,
        "carrier_name": carrier_name,
        "carrier_email": (carrier.email if carrier is not None else "").strip(),
    }


def _context(db: Session, shipment: ShipmentRecord, reporter: AppUser | None = None) -> IncidentContextOut:
    contact = _contact_data(db, shipment, reporter)
    return IncidentContextOut(
        shipment_id=str(shipment.id),
        code=str(shipment.id).split("-", 1)[0].upper(),
        status=shipment.estado,
        origin=shipment.dir_recogida,
        destination=shipment.dir_entrega,
        sender_name=shipment.nombre_resp_remitente,
        sender_email=contact["sender_email"],
        recipient_name=shipment.nombre_resp_destino,
        recipient_email=contact["recipient_email"] or None,
        recipient_phone=contact["recipient_phone"],
        carrier_name=contact["carrier_name"],
        carrier_email=contact["carrier_email"],
    )


def _incident_out(
    record: ShipmentIncidentRecord,
    reporter: AppUser | None,
    recipients: list[str],
) -> IncidentOut:
    return IncidentOut(
        id=str(record.id),
        code=record.code,
        shipment_id=str(record.shipment_id),
        reporter_id=str(record.reporter_id),
        reporter_name=reporter.name if reporter is not None else "Usuario",
        types=[str(value) for value in (record.types or [])],
        categories=[str(value) for value in (record.categories or [])],
        severity=record.severity,
        severity_label=record.severity_label,
        incident_code=record.incident_code_value or "",
        description=record.description,
        actions=record.actions or "",
        occurred_at=record.occurred_at,
        latitude=float(record.latitude) if record.latitude is not None else None,
        longitude=float(record.longitude) if record.longitude is not None else None,
        accuracy_m=float(record.accuracy_m) if record.accuracy_m is not None else None,
        location_address=record.location_address,
        photo_attachment_id=str(record.photo_attachment_id) if record.photo_attachment_id else None,
        chat_message_id=str(record.chat_message_id) if record.chat_message_id else None,
        email_status=record.email_status or "not_sent",
        email_recipients=recipients,
        email_error=record.email_error,
        created_at=record.created_at,
    )


def _email_recipients(contact: dict) -> list[str]:
    values = [contact["sender_email"], contact["recipient_email"]]
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        normalized = (value or "").strip().lower()
        if normalized and normalized not in seen:
            seen.add(normalized)
            result.append(value.strip())
    return result


def _next_incident_code(db: Session) -> str:
    year = local_now().year
    prefix = f"INC-{year}-"
    count = int(
        db.scalar(
            select(func.count())
            .select_from(ShipmentIncidentRecord)
            .where(ShipmentIncidentRecord.code.like(f"{prefix}%"))
        )
        or 0
    )
    candidate = count + 1
    while True:
        code = f"{prefix}{candidate:04d}"
        exists = db.scalar(select(ShipmentIncidentRecord.id).where(ShipmentIncidentRecord.code == code))
        if exists is None:
            return code
        candidate += 1


def _shipment_status_for_severity(severity: str) -> str:
    return "INCIDENTE" if severity == "critical" else "NO_ENTREGADO"


def _apply_incident_shipment_status(
    db: Session,
    shipment: ShipmentRecord,
    severity: str,
    incident_code: str,
    severity_label: str,
    actor_id: UUID,
    occurred_at: datetime,
    idempotency_key: str | None = None,
) -> tuple[str, str] | None:
    target_status = _shipment_status_for_severity(severity)
    if shipment.estado == target_status:
        return None
    previous_status = shipment.estado
    shipment.estado = target_status
    shipment.updated_at = occurred_at
    db.add(
        ShipmentStatusHistory(
            id=uuid4(),
            shipment_id=shipment.id,
            from_status=previous_status,
            to_status=target_status,
            actor_id=actor_id,
            observation=f"Incidente {incident_code}: {severity_label}",
            occurred_at=occurred_at,
            operation="incident",
            idempotency_key=idempotency_key,
        )
    )
    return previous_status, target_status


def _format_location(record: ShipmentIncidentRecord) -> str:
    if record.location_address:
        return record.location_address
    if record.latitude is not None and record.longitude is not None:
        return f"Lat: {float(record.latitude):.6f}, Lng: {float(record.longitude):.6f}"
    return "No registrada"


def _email_html(record: ShipmentIncidentRecord, context: IncidentContextOut, resend: bool = False) -> str:
    location = _format_location(record)
    accuracy = f" (±{float(record.accuracy_m):.0f}m)" if record.accuracy_m is not None else ""
    actions = record.actions or "Sin acciones registradas"
    title = "Reenvío de alerta de incidente" if resend else "Alerta de incidente"
    return f"""
    <div style="font-family:Arial,Helvetica,sans-serif;background:#0a0e27;padding:24px;color:#f1f5f9">
      <div style="max-width:640px;margin:0 auto;background:#111731;border:1px solid #2b355c;border-radius:16px;overflow:hidden">
        <div style="padding:22px 24px;background:linear-gradient(135deg,#ef4444,#f59e0b);color:#1a1206">
          <div style="font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase">Entrega-Chain</div>
          <h1 style="margin:6px 0 0;font-size:24px;line-height:1.2">{escape(title)}</h1>
        </div>
        <div style="padding:24px">
          <p style="margin:0 0 18px;color:#cbd5e1">Se registró el incidente <strong style="color:#fff">{escape(record.code)}</strong> para el envío <strong style="color:#fff">{escape(context.code)}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px">
            <tr><td style="padding:8px 0;color:#94a3b8;width:170px">ID incidente</td><td style="padding:8px 0;color:#fff">{escape(record.code)}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Fecha y hora</td><td style="padding:8px 0;color:#fff">{to_local(record.occurred_at).strftime('%d/%m/%Y %H:%M:%S')}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Tipo</td><td style="padding:8px 0;color:#fff">{escape(', '.join(str(value) for value in (record.types or [])))}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Categoría</td><td style="padding:8px 0;color:#fff">{escape(', '.join(str(value) for value in (record.categories or [])) or 'N/A')}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Severidad</td><td style="padding:8px 0;color:#fff">{escape(record.severity_label)}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Código</td><td style="padding:8px 0;color:#fff">{escape(record.incident_code_value or 'N/A')}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Transportador</td><td style="padding:8px 0;color:#fff">{escape(context.carrier_name or 'Sin asignar')}</td></tr>
            <tr><td style="padding:8px 0;color:#94a3b8">Ubicación</td><td style="padding:8px 0;color:#fff">{escape(location)}{escape(accuracy)}</td></tr>
          </table>
          <h2 style="margin:22px 0 8px;font-size:16px;color:#fbbf24">Descripción del incidente</h2>
          <p style="margin:0;color:#e2e8f0;line-height:1.6;white-space:pre-wrap">{escape(record.description)}</p>
          <h2 style="margin:22px 0 8px;font-size:16px;color:#fbbf24">Acciones tomadas</h2>
          <p style="margin:0;color:#e2e8f0;line-height:1.6;white-space:pre-wrap">{escape(actions)}</p>
          <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #2b355c;color:#94a3b8;font-size:12px">Mensaje automático del sistema de gestión de incidentes de Entrega-Chain.</p>
        </div>
      </div>
    </div>
    """


def _send_incident_emails(
    db: Session,
    record: ShipmentIncidentRecord,
    context: IncidentContextOut,
    photo: ShipmentAttachment | None,
    *,
    resend: bool = False,
) -> tuple[str, str | None]:
    contact = {
        "sender_email": context.sender_email,
        "recipient_email": context.recipient_email or "",
    }
    recipients = _email_recipients(contact)
    if not recipients:
        return "failed", "El envío no tiene correos de remitente ni destinatario"
    if not email_settings.enabled:
        return "disabled", "El servicio de email está deshabilitado (EMAIL_ENABLED=false)"

    attachments: list[EmailAttachment] = []
    if photo is not None:
        path = (PROJECT_ROOT / photo.file_path).resolve()
        if path.is_file():
            attachments.append(
                EmailAttachment(
                    filename=photo.original_name,
                    content=path.read_bytes(),
                    mime_type=photo.content_type or "image/jpeg",
                )
            )

    subject = (
        f"{'REENVÍO - ' if resend else ''}ALERTA DE INCIDENTE {record.code} - "
        f"{', '.join(str(value) for value in (record.types or []))} - Envío {context.code}"
    )
    failures: list[str] = []
    sent = 0
    for recipient in recipients:
        try:
            send_email(
                to=recipient,
                subject=subject,
                template=_email_html(record, context, resend=resend),
                attachments=attachments,
            )
            sent += 1
        except EmailError as exc:
            failures.append(f"{recipient}: {exc}")
    if failures and sent == 0:
        return "failed", "; ".join(failures)
    if failures:
        return "partial", "; ".join(failures)
    return "sent", None


def _store_photo(db: Session, shipment_id: UUID, data_url: str | None) -> ShipmentAttachment | None:
    if not data_url:
        return None
    attachment = store_incident_photo(db, shipment_id, data_url)
    db.flush()
    return attachment


def _chat_body(record: ShipmentIncidentRecord, context: IncidentContextOut) -> str:
    lines = [
        f"🚨 Incidente {record.code} ({record.severity_label})",
        f"Tipo: {', '.join(str(value) for value in (record.types or []))}",
        f"Envío: {context.code}",
        f"Ubicación: {_format_location(record)}",
        f"Descripción: {record.description}",
    ]
    if record.actions:
        lines.append(f"Acciones tomadas: {record.actions}")
    return "\n".join(lines)[:4000]


@router.get("/{shipment_id}/incidents", response_model=IncidentListOut)
def list_shipment_incidents(
    shipment_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    reporter = db.get(AppUser, UUID(user.id))
    contact = _contact_data(db, shipment, reporter)
    records = list(
        db.scalars(
            select(ShipmentIncidentRecord)
            .where(ShipmentIncidentRecord.shipment_id == shipment.id)
            .order_by(ShipmentIncidentRecord.created_at.desc())
        )
    )
    reporter_ids = {record.reporter_id for record in records}
    reporters = {
        row.id: row
        for row in db.scalars(select(AppUser).where(AppUser.id.in_(reporter_ids)))
    } if reporter_ids else {}
    recipients = _email_recipients(contact)
    return IncidentListOut(
        context=_context(db, shipment, reporter),
        incidents=[_incident_out(record, reporters.get(record.reporter_id), recipients) for record in records],
    )


@router.post(
    "/{shipment_id}/incidents",
    response_model=IncidentOut,
    status_code=status.HTTP_201_CREATED,
)
def create_shipment_incident(
    shipment_id: str,
    command: IncidentCreateCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    idempotency_key = idempotency_key.strip() if idempotency_key is not None else None
    if idempotency_key is not None and (not idempotency_key or len(idempotency_key) > 180):
        raise HTTPException(status_code=422, detail="Idempotency-Key inválida")
    shipment = _shipment_for_user(db, user, shipment_id)
    shipment = db.scalar(
        select(ShipmentRecord)
        .where(ShipmentRecord.id == shipment.id)
        .with_for_update()
    )
    replay = None
    if idempotency_key is not None:
        replay = db.scalar(
            select(ShipmentStatusHistory)
            .where(ShipmentStatusHistory.idempotency_key == idempotency_key)
            .with_for_update()
        )
        if replay is not None:
            if replay.shipment_id != shipment.id or replay.operation != "incident":
                raise HTTPException(status_code=409, detail="La Idempotency-Key ya fue usada para otra operación")
            record = db.scalar(
                select(ShipmentIncidentRecord)
                .where(ShipmentIncidentRecord.shipment_id == shipment.id)
                .order_by(ShipmentIncidentRecord.created_at.asc())
                .limit(1)
            )
            if record is not None:
                reporter = db.get(AppUser, record.reporter_id)
                contact = _contact_data(db, shipment, reporter)
                return _incident_out(record, reporter, _email_recipients(contact))
    if shipment.estado == "CERRADO":
        raise HTTPException(status_code=409, detail="El envío está cerrado y no admite nuevos incidentes")
    if shipment.estado not in ("EN_TRANSITO", "INCIDENTE", "NO_ENTREGADO"):
        raise HTTPException(
            status_code=409,
            detail=f"Solo se pueden reportar incidentes en envíos en tránsito (estado: {shipment.estado})",
        )
    existing = db.scalar(
        select(ShipmentIncidentRecord.id)
        .where(ShipmentIncidentRecord.shipment_id == shipment.id)
        .limit(1)
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="Ya existe un incidente para este envío; actualiza el incidente existente",
        )
    reporter = db.get(AppUser, UUID(user.id))
    if reporter is None or not reporter.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")

    now = datetime.now(timezone.utc)
    photo = _store_photo(db, shipment.id, command.photo_data_url)
    record = ShipmentIncidentRecord(
        id=uuid4(),
        code=_next_incident_code(db),
        shipment_id=shipment.id,
        reporter_id=reporter.id,
        types=command.types,
        categories=command.categories,
        severity=command.severity,
        severity_label=command.severity_label.strip(),
        incident_code_value=command.incident_code,
        description=command.description,
        actions=command.actions,
        occurred_at=command.occurred_at or now,
        latitude=Decimal(str(command.latitude)) if command.latitude is not None else None,
        longitude=Decimal(str(command.longitude)) if command.longitude is not None else None,
        accuracy_m=Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None,
        location_address=(command.location_address or "").strip() or None,
        photo_attachment_id=photo.id if photo is not None else None,
        email_status="not_sent",
        created_at=now,
        updated_at=now,
    )
    transition = _apply_incident_shipment_status(
        db,
        shipment,
        record.severity,
        record.code,
        record.severity_label,
        reporter.id,
        now,
        idempotency_key=idempotency_key,
    )
    context = _context(db, shipment, reporter)

    chat_attachment_meta = []
    if photo is not None:
        chat_attachment_meta.append(
            {
                "name": photo.original_name,
                "mime_type": photo.content_type or "",
                "size_bytes": photo.size_bytes,
                "kind": "foto_incidente",
            }
        )
    chat_message = ChatMessageRecord(
        id=uuid4(),
        shipment_id=shipment.id,
        author_id=reporter.id,
        body=_chat_body(record, context),
        attachments=chat_attachment_meta,
        created_at=now,
    )
    record.chat_message_id = chat_message.id
    db.add(record)
    db.add(chat_message)
    db.commit()
    db.refresh(record)
    if transition is not None:
        notify_shipment_transition(db, shipment, transition[0], transition[1])

    email_status, email_error = _send_incident_emails(db, record, context, photo)
    record.email_status = email_status
    record.email_error = email_error
    record.email_sent_at = datetime.now(timezone.utc) if email_status in {"sent", "partial"} else None
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)

    contact = _contact_data(db, shipment, reporter)
    return _incident_out(record, reporter, _email_recipients(contact))


@router.patch(
    "/{shipment_id}/incidents/{incident_id}",
    response_model=IncidentOut,
)
def update_shipment_incident(
    shipment_id: str,
    incident_id: str,
    command: IncidentUpdateCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    if shipment.estado == "CERRADO":
        raise HTTPException(status_code=409, detail="El envío está cerrado y no admite cambios de incidentes")
    try:
        incident_uuid = UUID(incident_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Incidente no encontrado") from exc
    record = db.get(ShipmentIncidentRecord, incident_uuid)
    if record is None or record.shipment_id != shipment.id:
        raise HTTPException(status_code=404, detail="Incidente no encontrado")
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc
    if not user.is_admin and record.reporter_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el reportante puede actualizar este incidente")

    now = datetime.now(timezone.utc)
    record.description = command.description
    record.actions = command.actions
    record.updated_at = now
    transition = None
    if shipment.estado in ("EN_TRANSITO", "INCIDENTE", "NO_ENTREGADO"):
        transition = _apply_incident_shipment_status(
            db,
            shipment,
            record.severity,
            record.code,
            record.severity_label,
            user_id,
            now,
        )
    db.commit()
    db.refresh(record)
    if transition is not None:
        notify_shipment_transition(db, shipment, transition[0], transition[1])

    reporter = db.get(AppUser, record.reporter_id)
    contact = _contact_data(db, shipment, reporter)
    return _incident_out(record, reporter, _email_recipients(contact))


@router.post(
    "/{shipment_id}/incidents/{incident_id}/reenviar",
    response_model=IncidentOut,
)
def resend_shipment_incident(
    shipment_id: str,
    incident_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    try:
        incident_uuid = UUID(incident_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Incidente no encontrado") from exc
    record = db.get(ShipmentIncidentRecord, incident_uuid)
    if record is None or record.shipment_id != shipment.id:
        raise HTTPException(status_code=404, detail="Incidente no encontrado")
    reporter = db.get(AppUser, UUID(user.id))
    if reporter is None or not reporter.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    context = _context(db, shipment, reporter)
    photo = db.get(ShipmentAttachment, record.photo_attachment_id) if record.photo_attachment_id else None
    email_status, email_error = _send_incident_emails(db, record, context, photo, resend=True)
    record.email_status = email_status
    record.email_error = email_error
    record.email_sent_at = datetime.now(timezone.utc) if email_status in {"sent", "partial"} else None
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    contact = _contact_data(db, shipment, reporter)
    return _incident_out(record, reporter, _email_recipients(contact))
