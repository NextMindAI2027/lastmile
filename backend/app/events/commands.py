from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.events.catalog import AGGREGATE_TYPES, EVENT_TYPES, EventType
from app.events.models import StoredEvent
from app.events.projector import project_shipment_event
from app.events.schemas import EventCommand


class EventConflict(Exception):
    pass


class EventValidationError(Exception):
    pass


def append_event(db: Session, command: EventCommand) -> StoredEvent:
    if command.aggregate_type not in AGGREGATE_TYPES:
        raise EventValidationError(
            f"Tipo de agregado no reconocido: {command.aggregate_type}"
        )
    if command.event_type not in EVENT_TYPES:
        raise EventValidationError(f"Tipo de evento no reconocido: {command.event_type}")
    if command.aggregate_type == "shipment" and command.event_type == EventType.SHIPMENT_REQUESTED:
        if "request" not in command.payload:
            raise EventValidationError("ShipmentRequested requiere payload.request")

    try:
        if command.idempotency_key:
            previous = db.scalar(select(StoredEvent).where(StoredEvent.idempotency_key == command.idempotency_key))
            if previous:
                matches = (
                    previous.aggregate_type == command.aggregate_type
                    and previous.aggregate_id == command.aggregate_id
                    and previous.event_type == command.event_type
                    and previous.actor_id == command.actor_id
                    and previous.payload == command.payload
                )
                if not matches:
                    raise EventConflict("La idempotency key ya fue usada con otro comando")
                return previous

        current_version = db.scalar(select(func.max(StoredEvent.version)).where(
            StoredEvent.aggregate_type == command.aggregate_type,
            StoredEvent.aggregate_id == command.aggregate_id,
        )) or 0
        if command.expected_version is not None and current_version != command.expected_version:
            raise EventConflict(f"Versión esperada {command.expected_version}; versión actual {current_version}")

        event = StoredEvent(
            aggregate_type=command.aggregate_type,
            aggregate_id=command.aggregate_id,
            event_type=command.event_type,
            version=current_version + 1,
            actor_id=command.actor_id,
            payload=command.payload,
            metadata_json=command.metadata,
            idempotency_key=command.idempotency_key,
        )
        db.add(event)
        db.flush()
        project_shipment_event(db, event)
        db.commit()
        db.refresh(event)
        return event
    except ValueError as exc:
        db.rollback()
        raise EventConflict(str(exc)) from exc
    except IntegrityError as exc:
        db.rollback()
        if command.idempotency_key:
            previous = db.scalar(
                select(StoredEvent).where(
                    StoredEvent.idempotency_key == command.idempotency_key
                )
            )
            if previous is not None:
                matches = (
                    previous.aggregate_type == command.aggregate_type
                    and previous.aggregate_id == command.aggregate_id
                    and previous.event_type == command.event_type
                    and previous.actor_id == command.actor_id
                    and previous.payload == command.payload
                )
                if matches:
                    return previous
                raise EventConflict("La idempotency key ya fue usada con otro comando") from exc
        raise EventConflict(str(exc)) from exc
    except Exception:
        db.rollback()
        raise
