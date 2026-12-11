from typing import Any

from sqlalchemy.orm import Session

from app.events.catalog import EventType
from app.events.models import ShipmentProjection, StoredEvent


def project_shipment_event(db: Session, event: StoredEvent) -> None:
    """Actualiza el modelo de lectura en la misma transacción del evento."""
    if event.aggregate_type != "shipment":
        return

    projection = db.get(ShipmentProjection, event.aggregate_id)
    data: dict[str, Any] = event.payload
    if event.event_type == EventType.SHIPMENT_REQUESTED:
        if projection is not None:
            raise ValueError("El envío ya existe")
        projection = ShipmentProjection(
            shipment_id=event.aggregate_id,
            sender_id=event.actor_id,
            recipient_id=data.get("recipient_id"),
            status="creado",
            state={"request": data["request"]},
            version=event.version,
        )
        db.add(projection)
        return

    if projection is None:
        raise ValueError("El envío debe crearse antes de registrar eventos")

    if event.event_type == EventType.SHIPMENT_STATUS_CHANGED:
        projection.status = data["status"]
    elif event.event_type == EventType.CARRIER_ASSIGNED:
        projection.carrier_id = data["carrier_id"]
        projection.status = "asignado"
    elif event.event_type == EventType.DELIVERY_RECEIVED:
        projection.status = "entregado"

    # Conservar el evento en la proyección facilita lecturas para las pantallas;
    # el event store sigue siendo la fuente de verdad.
    history = list(projection.state.get("events", []))
    history.append({"id": event.id, "type": event.event_type, "version": event.version,
                    "occurred_at": event.occurred_at.isoformat(), "payload": data})
    projection.state = {**projection.state, "events": history}
    projection.version = event.version
    db.add(projection)
