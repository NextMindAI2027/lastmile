"""Reconstruye la proyección de envíos desde el registro histórico."""

from sqlalchemy import delete, select

from app.db.session import Base, SessionLocal, engine
from app.events.models import ShipmentProjection, StoredEvent
from app.events.projector import project_shipment_event


def rebuild_shipment_projection() -> int:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        db.execute(delete(ShipmentProjection))
        db.flush()
        statement = select(StoredEvent).order_by(
            StoredEvent.aggregate_type, StoredEvent.aggregate_id, StoredEvent.version
        )
        events = db.scalars(statement).all()
        for event in events:
            project_shipment_event(db, event)
        db.commit()
        return len(events)


if __name__ == "__main__":
    count = rebuild_shipment_projection()
    print(f"Proyección reconstruida a partir de {count} eventos")
