from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.shipments.durations import elapsed_since_previous_transition
from app.shipments.models import ShipmentRecord, ShipmentStatusHistory
from app.shipments.visibility import route_package_exists

EXPIRED_STATUS = "VENCIDO"
EXPIRED_OBSERVATION = "Fecha de entrega deseada vencida"
NON_EXPIRABLE_STATUSES = (
    "ENTREGADO",
    "DEVOLUCION_RECIBIDA",
    "CERRADO",
    "CANCELADA",
    "VENCIDO",
)


def expire_overdue_shipments(db: Session, now: datetime | None = None) -> int:
    """Marca como vencidos los envíos cuya fecha de entrega deseada ya pasó."""
    reference = now or datetime.now(timezone.utc)
    if reference.tzinfo is None:
        reference = reference.replace(tzinfo=timezone.utc)

    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(
                ShipmentRecord.hora_entrega_sugerida.is_not(None),
                ShipmentRecord.hora_entrega_sugerida < reference,
                ShipmentRecord.deleted_at.is_(None),
                or_(
                    ShipmentRecord.transportador_id.is_(None),
                    ShipmentRecord.estado == "PENDIENTE_RECOGIDA",
                ),
                ShipmentRecord.estado.not_in(NON_EXPIRABLE_STATUSES),
                ~route_package_exists(),
            )
            .with_for_update(skip_locked=True)
        )
    )
    if not shipments:
        return 0

    for shipment in shipments:
        previous_status = shipment.estado
        elapsed_seconds = elapsed_since_previous_transition(db, shipment, reference)
        shipment.estado = EXPIRED_STATUS
        shipment.deleted_at = reference
        shipment.updated_at = reference
        db.add(
            ShipmentStatusHistory(
                id=uuid4(),
                shipment_id=shipment.id,
                from_status=previous_status,
                to_status=EXPIRED_STATUS,
                actor_id=None,
                observation=EXPIRED_OBSERVATION,
                occurred_at=reference,
                elapsed_seconds=elapsed_seconds,
            )
        )

    db.commit()
    return len(shipments)
