from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.core.config import settings
from app.core.timezone import to_local
from app.email.service import send_email
from app.notifications import preferences
from app.shipments.models import (
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "email" / "templates"


def _format_datetime(value: datetime | None) -> str:
    if value is None:
        return "No registrada"
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def _shipment_code(shipment: ShipmentRecord) -> str:
    return str(shipment.id).split("-", 1)[0].upper()


def _user_email_and_name(db: Session, user_id) -> tuple[str, str]:
    if user_id is None:
        return "", ""
    row = db.execute(
        select(AppUser.email, AppUser.name).where(AppUser.id == user_id)
    ).first()
    if row is None:
        return "", ""
    return (row.email or "").strip(), (row.name or "").strip()


def send_shipment_in_transit_email(db: Session, shipment: ShipmentRecord) -> None:
    """Avisa al receptor registrado que el paquete fue recogido y está en tránsito."""
    recipient_email, recipient_name = _user_email_and_name(db, shipment.destinatario_id)
    if not recipient_email:
        return
    if not preferences.is_notification_enabled(
        db,
        shipment.destinatario_id,
        preferences.SHIPMENT_IN_TRANSIT,
    ):
        return
    template = (TEMPLATES_DIR / "shipment_in_transit.html").read_text(encoding="utf-8")
    base_url = settings.frontend_base_url
    tracking_url = f"{base_url}/seguimiento?shipmentId={shipment.id}"
    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "NOMBRE_RECEPTOR": recipient_name or shipment.nombre_resp_destino or "Receptor",
        "CODIGO_ENVIO": _shipment_code(shipment),
        "ORIGEN": shipment.dir_recogida,
        "DESTINO": shipment.dir_entrega,
        "DESCRIPCION": shipment.descripcion_contenido,
        "FECHA_RECOGIDA": _format_datetime(shipment.hora_recogida_real),
        "URL_SEGUIMIENTO": tracking_url,
        "TRACKING_ID": str(uuid4()),
    }
    try:
        send_email(
            to=recipient_email,
            subject=f"Tu paquete {context['CODIGO_ENVIO']} está en tránsito - Envío Fácil",
            template=template,
            context=context,
        )
    except Exception:
        logger.exception(
            "No fue posible enviar el correo de envío en tránsito para %s",
            shipment.id,
        )


def send_shipment_delivered_email(db: Session, shipment: ShipmentRecord) -> None:
    """Avisa al remitente que el envío fue entregado e incluye el enlace al recibo."""
    sender_email, sender_name = _user_email_and_name(db, shipment.remitente_id)
    if not sender_email:
        return
    if not preferences.is_notification_enabled(
        db,
        shipment.remitente_id,
        preferences.SHIPMENT_DELIVERED,
    ):
        return
    contact = db.scalar(
        select(ShipmentContact).where(ShipmentContact.shipment_id == shipment.id)
    )
    _, carrier_name = _user_email_and_name(db, shipment.transportador_id)
    _, registered_recipient_name = _user_email_and_name(db, shipment.destinatario_id)
    if shipment.receptor_no_registrado:
        recipient_name = shipment.tercero_nombre or shipment.nombre_resp_destino
    else:
        recipient_name = registered_recipient_name or shipment.nombre_resp_destino

    base_url = settings.frontend_base_url
    receipt_url = f"{base_url}/app/confirmacionexitosa?shipmentId={shipment.id}"
    template = (TEMPLATES_DIR / "shipment_delivered.html").read_text(encoding="utf-8")
    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "NOMBRE_REMITENTE": sender_name or "Remitente",
        "CODIGO_ENVIO": _shipment_code(shipment),
        "ORIGEN": shipment.dir_recogida,
        "DESTINO": shipment.dir_entrega,
        "DESCRIPCION": shipment.descripcion_contenido,
        "FECHA_ENTREGA": _format_datetime(shipment.hora_entrega_real),
        "RECEPTOR": recipient_name or "Destinatario",
        "TRANSPORTADOR": carrier_name or "Transportador asignado",
        "OBSERVACION": (shipment.observacion_receptor or "").strip() or "Sin observaciones",
        "TELEFONO_DESTINO": (contact.destination_phone if contact else "") or "No registrado",
        "URL_RECIBO": receipt_url,
        "URL_SEGUIMIENTO": f"{base_url}/seguimiento?shipmentId={shipment.id}",
        "TRACKING_ID": str(uuid4()),
    }
    try:
        send_email(
            to=sender_email,
            subject=f"Tu envío {context['CODIGO_ENVIO']} fue entregado - Envío Fácil",
            template=template,
            context=context,
        )
    except Exception:
        logger.exception(
            "No fue posible enviar el correo de entrega para %s",
            shipment.id,
        )


def send_shipment_incident_email(db: Session, shipment: ShipmentRecord) -> bool:
    """Avisa al remitente que el envío pasó a estado INCIDENTE."""
    sender_email, sender_name = _user_email_and_name(db, shipment.remitente_id)
    if not sender_email:
        return False
    if not preferences.is_notification_enabled(
        db,
        shipment.remitente_id,
        preferences.SHIPMENT_INCIDENT,
    ):
        return False
    base_url = settings.frontend_base_url
    template = (TEMPLATES_DIR / "shipment_incident.html").read_text(encoding="utf-8")
    observation = (
        db.scalar(
            select(ShipmentStatusHistory.observation)
            .where(
                ShipmentStatusHistory.shipment_id == shipment.id,
                ShipmentStatusHistory.to_status == "INCIDENTE",
            )
            .order_by(
                ShipmentStatusHistory.occurred_at.desc(),
                ShipmentStatusHistory.id.desc(),
            )
        )
        or ""
    )
    incident_detail = str(observation).strip() or "El envío presenta una novedad durante el transporte."
    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "NOMBRE_REMITENTE": sender_name or "Remitente",
        "CODIGO_ENVIO": _shipment_code(shipment),
        "ORIGEN": shipment.dir_recogida,
        "DESTINO": shipment.dir_entrega,
        "DESCRIPCION": shipment.descripcion_contenido,
        "DESCRIPCION_INCIDENTE": incident_detail,
        "FECHA_INCIDENTE": _format_datetime(shipment.updated_at),
        "URL_SEGUIMIENTO": f"{base_url}/seguimiento?shipmentId={shipment.id}",
        "TRACKING_ID": str(uuid4()),
    }
    try:
        send_email(
            to=sender_email,
            subject=f"Incidencia en tu envío {context['CODIGO_ENVIO']} - Envío Fácil",
            template=template,
            context=context,
        )
        return True
    except Exception:
        logger.exception(
            "No fue posible enviar el correo de incidente para %s",
            shipment.id,
        )
        return False


def notify_shipment_transition(
    db: Session,
    shipment: ShipmentRecord,
    from_status: str | None,
    to_status: str,
) -> None:
    """Despacha los correos definidos para transiciones relevantes del envío."""
    if not settings.is_transition_emails:
        return
    previous = (from_status or "").strip().upper()
    current = (to_status or "").strip().upper()
    if previous == "PENDIENTE_RECOGIDA" and current == "EN_TRANSITO":
        send_shipment_in_transit_email(db, shipment)
    elif current == "ENTREGADO":
        send_shipment_delivered_email(db, shipment)
    elif current == "INCIDENTE":
        send_shipment_incident_email(db, shipment)
