from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.auth.schemas import AuthenticatedUser
from app.events.models import ShipmentProjection, StoredEvent


def list_events(db: Session, aggregate_type: str, aggregate_id: str, after_version: int = 0) -> list[StoredEvent]:
    statement = (
        select(StoredEvent)
        .where(
            StoredEvent.aggregate_type == aggregate_type,
            StoredEvent.aggregate_id == aggregate_id,
            StoredEvent.version > after_version,
        )
        .order_by(StoredEvent.version)
    )
    return list(db.scalars(statement))


def list_shipments(
    db: Session,
    offset: int = 0,
    limit: int = 50,
    user: AuthenticatedUser | None = None,
) -> list[ShipmentProjection]:
    statement = select(ShipmentProjection)
    if user is not None and not user.is_admin:
        statement = statement.where(
            or_(
                ShipmentProjection.sender_id == user.id,
                ShipmentProjection.recipient_id == user.id,
                ShipmentProjection.carrier_id == user.id,
            )
        )
    statement = statement.order_by(ShipmentProjection.created_at.desc()).offset(offset).limit(limit)
    return list(db.scalars(statement))
