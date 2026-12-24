"""Construcción de notificaciones a partir de datos reales del envío.

El módulo no guarda notificaciones: se derivan del historial de estados, las
pujas y las incidencias. La única persistencia es la marca de lectura
(``notification_reads``).
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from app.notifications.schemas import NotificationItem

STATUS_NOTIFICATION_CODES = {
    "EN_PUJA": "shipment_published",
    "ASIGNADA": "shipment_assigned",
    "ASIGNADA_PREFERENTE": "shipment_assigned",
    "PENDIENTE_RECOGIDA": "shipment_pickup_pending",
    "EN_TRANSITO": "shipment_in_transit",
    "ENTREGADO": "shipment_delivered",
    "DEVOLUCION": "shipment_return",
    "DEVOLUCION_EN_TRANSITO": "shipment_return",
    "DEVOLUCION_RECIBIDA": "shipment_return",
    "INCIDENTE": "shipment_incident",
    "NO_ENTREGADO": "shipment_incident",
    "CANCELADA": "shipment_cancelled",
}

STATUS_TITLES = {
    "EN_PUJA": "Tu paquete #{code} está recibiendo ofertas",
    "ASIGNADA": "Un transportista fue asignado al paquete #{code}",
    "ASIGNADA_PREFERENTE": "Un transportista preferente tomó el paquete #{code}",
    "PENDIENTE_RECOGIDA": "El paquete #{code} está pendiente de recogida",
    "EN_TRANSITO": "Tu paquete #{code} está en tránsito",
    "ENTREGADO": "Tu paquete #{code} fue entregado",
    "DEVOLUCION": "Tu paquete #{code} fue rechazado y está en devolución",
    "DEVOLUCION_EN_TRANSITO": "El paquete #{code} va de regreso en tránsito",
    "DEVOLUCION_RECIBIDA": "El remitente recibió la devolución del paquete #{code}",
    "INCIDENTE": "Incidencia reportada en el paquete #{code}",
    "NO_ENTREGADO": "No se pudo entregar el paquete #{code}",
    "CANCELADA": "El envío #{code} fue cancelado",
}

STATUS_DESCRIPTIONS = {
    "EN_PUJA": "El envío está publicado y los transportistas pueden ofertar.",
    "ASIGNADA": "El transportista confirmó la asignación y coordinará la recogida.",
    "ASIGNADA_PREFERENTE": "El envío quedó asignado a tu transportista preferente.",
    "PENDIENTE_RECOGIDA": "El transportista está en camino a recoger el paquete.",
    "EN_TRANSITO": "El paquete fue recogido y va camino al destino.",
    "ENTREGADO": "El paquete llegó a su destino y la entrega quedó registrada.",
    "DEVOLUCION": "El receptor rechazó el paquete; se inició el proceso de devolución.",
    "DEVOLUCION_EN_TRANSITO": "El transportador aceptó la devolución y el paquete va de regreso.",
    "DEVOLUCION_RECIBIDA": "El remitente confirmó la recepción de la devolución.",
    "INCIDENTE": "Se reportó un incidente; revisa el detalle del envío.",
    "NO_ENTREGADO": "La entrega no se completó; revisa el detalle del envío.",
    "CANCELADA": "El envío fue cancelado y ya no está disponible.",
}

CURRENCY_SYMBOLS = {"COP": "$", "USD": "US$", "EUR": "€"}


def shipment_code(shipment_id: str | UUID) -> str:
    """Código corto y estable mostrado en la interfaz."""
    return str(shipment_id).split("-", 1)[0].upper()


def format_amount(value: Decimal | int | float | None, currency: str = "COP") -> str:
    if value is None:
        return "—"
    amount = float(value)
    symbol = CURRENCY_SYMBOLS.get((currency or "COP").upper(), "$")
    formatted = f"{amount:,.0f}".replace(",", ".")
    return f"{symbol} {formatted}"


def status_notification_type(status: str) -> str:
    """La entrega se agrupa como firma; el resto como movimiento de paquete."""
    return "signature" if status == "ENTREGADO" else "package"


def status_notification_code(status: str) -> str:
    """Código configurable de preferencia para un cambio de estado."""
    return STATUS_NOTIFICATION_CODES.get(status, "shipment_status_other")


def created_title(code: str) -> str:
    return f"Nuevo envío #{code} para ti"


def created_description(sender_name: str | None, destination: str | None) -> str:
    who = sender_name or "Un remitente"
    place = f" con destino en {destination}" if destination else ""
    return f"{who} creó un envío a tu nombre{place}. Espera la asignación del transportista."


def status_title(status: str, code: str) -> str:
    template = STATUS_TITLES.get(status)
    if template:
        return template.format(code=code)
    human = status.replace("_", " ").capitalize()
    return f"El paquete #{code} cambió a {human}"


def status_description(
    status: str,
    actor_name: str | None = None,
    detail: str | None = None,
) -> str:
    base = STATUS_DESCRIPTIONS.get(status, "El envío actualizó su estado.")
    if status == "DEVOLUCION" and detail and detail.strip():
        base = f"{base} Motivo: {detail.strip()}"
    if actor_name and status not in {"ENTREGADO"}:
        return f"{base} Actualizado por {actor_name}."
    return base


def bid_title(code: str) -> str:
    return f"Nueva puja recibida para el paquete #{code}"


def bid_description(
    carrier_name: str | None,
    amount: Decimal | int | float | None,
    currency: str,
    destination: str | None,
) -> str:
    who = carrier_name or "Un transportista"
    place = f" para el envío a {destination}" if destination else ""
    return f"{who} ofrece {format_amount(amount, currency)}{place}."


def incident_title(code: str, severity_label: str | None = None) -> str:
    if severity_label:
        return f"Incidencia {severity_label.lower()} en el paquete #{code}"
    return f"Incidencia reportada en el paquete #{code}"


def incident_description(description: str | None) -> str:
    text = (description or "").strip()
    return text or "Se reportó una incidencia en el envío."


def build_created_item(
    *,
    notification_id: str,
    shipment_id: str,
    created_at: datetime,
    sender_name: str | None = None,
    destination: str | None = None,
) -> NotificationItem:
    """Aviso al destinatario registrado cuando se crea un envío a su nombre."""
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type="package",
        notification_code="shipment_created",
        title=created_title(code),
        description=created_description(sender_name, destination),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="timeline",
    )


def build_status_item(
    *,
    notification_id: str,
    status: str,
    shipment_id: str,
    created_at: datetime,
    actor_name: str | None = None,
    detail: str | None = None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type=status_notification_type(status),
        notification_code=status_notification_code(status),
        title=status_title(status, code),
        description=status_description(status, actor_name, detail),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="timeline",
    )


def build_bid_item(
    *,
    notification_id: str,
    shipment_id: str,
    created_at: datetime,
    carrier_name: str | None,
    amount: Decimal | int | float | None,
    currency: str,
    destination: str | None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type="bid",
        notification_code="shipment_bid_received",
        title=bid_title(code),
        description=bid_description(carrier_name, amount, currency, destination),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="bids",
    )


def build_incident_item(
    *,
    notification_id: str,
    shipment_id: str,
    created_at: datetime,
    severity_label: str | None,
    description: str | None,
) -> NotificationItem:
    code = shipment_code(shipment_id)
    return NotificationItem(
        id=notification_id,
        type="package",
        notification_code="shipment_incident",
        title=incident_title(code, severity_label),
        description=incident_description(description),
        created_at=created_at,
        read=False,
        shipment_id=shipment_id,
        shipment_code=code,
        action="timeline",
    )
