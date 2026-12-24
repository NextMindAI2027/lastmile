"""Mensaje automático en el chat cuando un envío queda entregado."""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.chat.models import ChatMessageRecord
from app.core.timezone import get_timezone, to_local
from app.shipments.models import ShipmentRecord

DELIVERY_RECEIPT_PATH = "/app/confirmacionexitosa?shipmentId={shipment_id}"
GEOFENCE_MISMATCH_MESSAGE = "La ubicación de entrega no coincide, valide."


def shipment_code(shipment: ShipmentRecord) -> str:
    return str(shipment.id).split("-", 1)[0].upper()


def delivery_chat_body(shipment: ShipmentRecord, delivered_at: datetime) -> str:
    moment = (
        delivered_at
        if delivered_at.tzinfo is not None
        else delivered_at.replace(tzinfo=UTC)
    )
    local = to_local(moment)
    stamp = local.strftime("%d/%m/%Y a las %H:%M")
    zone_label = "hora Colombia" if str(get_timezone()) == "America/Bogota" else "hora local"
    receipt = DELIVERY_RECEIPT_PATH.format(shipment_id=shipment.id)
    return (
        f"El envío {shipment_code(shipment)} fue entregado el {stamp} ({zone_label}). "
        f"Consulta el recibo: {receipt}"
    )


def add_delivery_chat_message(
    db: Session,
    shipment: ShipmentRecord,
    actor_id: UUID,
    delivered_at: datetime,
) -> ChatMessageRecord:
    message = ChatMessageRecord(
        id=uuid4(),
        shipment_id=shipment.id,
        author_id=shipment.transportador_id or actor_id,
        body=delivery_chat_body(shipment, delivered_at),
        attachments=[],
        created_at=delivered_at,
    )
    db.add(message)
    return message


def add_geofence_mismatch_chat_message(
    db: Session,
    shipment: ShipmentRecord,
    actor_id: UUID,
    attempted_at: datetime,
    latitude: float | None,
    longitude: float | None,
) -> ChatMessageRecord:
    if latitude is not None and longitude is not None:
        coordinates = f"Ubicación recibida: {latitude:.6f}, {longitude:.6f}."
    else:
        coordinates = "No se recibió ubicación GPS."
    body = (
        f"{GEOFENCE_MISMATCH_MESSAGE} El envío {shipment_code(shipment)} no fue entregado. "
        f"{coordinates} Valida la dirección de entrega e intenta nuevamente."
    )
    message = ChatMessageRecord(
        id=uuid4(),
        shipment_id=shipment.id,
        author_id=shipment.transportador_id or actor_id,
        body=body,
        attachments=[],
        created_at=attempted_at,
    )
    db.add(message)
    return message
