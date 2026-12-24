"""Validación de geocercas de entrega y alertas asociadas (geoEasy)."""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.alarms.service import (
    ALARM_PRIORITY_URGENT,
    ALARM_TYPE_DELIVERY_OUTSIDE_GEOFENCE,
    create_system_alarm,
)
from app.auth.models import AppUser
from app.core.config import settings
from app.core.timezone import to_local
from app.email.service import send_email
from app.geo import service as geo_service
from app.shipments.delivery_chat import (
    GEOFENCE_MISMATCH_MESSAGE,
    add_geofence_mismatch_chat_message,
)
from app.shipments.models import ShipmentRecord
from app.support.models import SupportSettings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "email" / "templates"
DELIVERY_LOCATION_MISMATCH_DETAIL = GEOFENCE_MISMATCH_MESSAGE


def _valid_email(value: str | None) -> str:
    email = str(value or "").strip()
    if email.count("@") != 1:
        return ""
    local, domain = email.split("@", 1)
    if not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
        return ""
    return email.lower()


def _alert_recipients(db: Session) -> list[str]:
    emails: list[str] = []
    seen: set[str] = set()

    def add(raw: str | None) -> None:
        cleaned = _valid_email(raw)
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            emails.append(cleaned)

    try:
        admin_rows = db.scalars(
            select(AppUser.email).where(
                AppUser.is_active.is_(True),
                func.lower(AppUser.role).in_(("admin", "administrador")),
            )
        ).all()
    except Exception:
        db.rollback()
        logger.exception("No fue posible consultar los administradores para la alerta de geocerca")
        admin_rows = []
    for email in admin_rows:
        add(email)
    add(settings.admin_email)
    try:
        support_row = db.get(SupportSettings, 1)
        if support_row is not None:
            add(support_row.support_email)
    except Exception:
        db.rollback()
        logger.exception("No fue posible consultar el correo de soporte para la alerta de geocerca")
    return emails


def _format_coordinate(value: float | None) -> str:
    if value is None:
        return "No recibida"
    return f"{float(value):.6f}"


def send_delivery_geofence_alert_email(
    db: Session,
    shipment: ShipmentRecord,
    *,
    latitude: float | None,
    longitude: float | None,
    accuracy_m: float | None,
    actor_name: str,
    carrier_name: str,
    attempted_at: datetime,
    reason: str,
    address: str | None = None,
) -> bool:
    recipients = _alert_recipients(db)
    if not recipients:
        logger.warning("Alerta de geocerca sin destinatarios para el envío %s", shipment.id)
        return False
    code = str(shipment.id).split("-", 1)[0].upper()
    base_url = settings.frontend_base_url
    template = (TEMPLATES_DIR / "delivery_geofence_alert.html").read_text(encoding="utf-8")
    moment = attempted_at if attempted_at.tzinfo is not None else attempted_at.replace(tzinfo=timezone.utc)
    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "CODIGO_ENVIO": code,
        "FECHA_INTENTO": to_local(moment).strftime("%d/%m/%Y %H:%M"),
        "MENSAJE": DELIVERY_LOCATION_MISMATCH_DETAIL,
        "DESTINO": shipment.dir_entrega,
        "TRANSPORTADOR": carrier_name or "No asignado",
        "ACTOR": actor_name or "Usuario",
        "LATITUD": _format_coordinate(latitude),
        "LONGITUD": _format_coordinate(longitude),
        "PRECISION": f"{float(accuracy_m):.1f} m" if accuracy_m is not None else "No registrada",
        "DIRECCION": (address or "").strip() or "No disponible",
        "MOTIVO": reason or "La ubicación recibida no está dentro de la geocerca del envío.",
        "URL_SEGUIMIENTO": f"{base_url}/seguimiento?shipmentId={shipment.id}",
    }
    try:
        send_email(
            to=recipients,
            subject=f"Alerta de geocerca: envío {code} no coincide con la ubicación de entrega",
            template=template,
            context=context,
        )
        return True
    except Exception:
        logger.exception("No fue posible enviar la alerta de geocerca del envío %s", shipment.id)
        return False


def validate_delivery_geofence(
    db: Session,
    shipment: ShipmentRecord,
    *,
    latitude: float | None,
    longitude: float | None,
    accuracy_m: float | None,
    actor_id: UUID,
    actor_name: str,
    address: str | None = None,
) -> bool:
    """Valida la ubicación de entrega con ST_Contains si el switch está activo.

    Cuando la ubicación no coincide registra el mensaje en el chat y envía la
    alerta por correo a administradores y soporte; devuelve False para que el
    endpoint bloquee la entrega.
    """
    if not settings.validate_delivery_location:
        return True

    inside = False
    reason = ""
    if latitude is None or longitude is None:
        reason = "No se recibieron coordenadas GPS de entrega."
    else:
        try:
            if not geo_service.has_shipment_geofence(db, shipment.id):
                geocoded = geo_service.geocode_address(shipment.dir_entrega)
                geo_service.store_shipment_geofence(
                    db,
                    shipment.id,
                    geocoded.latitude,
                    geocoded.longitude,
                )
            result = geo_service.point_in_shipment_geofence(
                db,
                shipment.id,
                float(latitude),
                float(longitude),
            )
            if result is None:
                reason = "El envío no tiene una geocerca disponible."
            else:
                inside = bool(result)
        except geo_service.GeoEasyError as exc:
            logger.warning(
                "No fue posible validar la geocerca del envío %s: %s",
                shipment.id,
                exc.detail,
            )
            reason = exc.detail

    if inside:
        return True

    attempted_at = datetime.now(timezone.utc)
    code = str(shipment.id).split("-", 1)[0].upper()
    create_system_alarm(
        db,
        priority=ALARM_PRIORITY_URGENT,
        alarm_type=ALARM_TYPE_DELIVERY_OUTSIDE_GEOFENCE,
        title=f"Entrega fuera de geocerca · envío {code}",
        description=reason or "La ubicación de entrega no está dentro de la geocerca del envío.",
        shipment_id=shipment.id,
        details={
            "latitude": latitude,
            "longitude": longitude,
            "accuracy_m": accuracy_m,
            "actor_id": str(actor_id) if actor_id else None,
            "actor_name": actor_name,
            "reason": reason,
            "address": address,
        },
        created_at=attempted_at,
        commit=True,
    )
    try:
        add_geofence_mismatch_chat_message(
            db,
            shipment,
            actor_id,
            attempted_at,
            latitude,
            longitude,
        )
        db.commit()
    except Exception:
        db.rollback()
        logger.exception(
            "No fue posible registrar el mensaje de geocerca para el envío %s",
            shipment.id,
        )

    carrier_name = ""
    if shipment.transportador_id is not None:
        try:
            carrier_name = db.scalar(
                select(AppUser.name).where(AppUser.id == shipment.transportador_id)
            ) or ""
        except Exception:
            db.rollback()
            logger.exception("No fue posible consultar el transportador del envío %s", shipment.id)

    send_delivery_geofence_alert_email(
        db,
        shipment,
        latitude=latitude,
        longitude=longitude,
        accuracy_m=accuracy_m,
        actor_name=actor_name,
        carrier_name=carrier_name,
        attempted_at=attempted_at,
        reason=reason,
        address=address,
    )
    return False
