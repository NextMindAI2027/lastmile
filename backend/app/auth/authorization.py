"""Autorización central por recurso para las lecturas del API."""
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.auth.schemas import AuthenticatedUser
from app.events.models import ShipmentProjection
from app.shipments.models import ShipmentRecord


def _participant_ids(*values: object | None) -> set[str]:
    return {str(value) for value in values if value is not None and str(value)}


def _ensure_participant(user: AuthenticatedUser, participant_ids: set[str]) -> None:
    if user.is_admin:
        return
    if str(user.id) not in participant_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes acceso a este envío",
        )


def ensure_shipment_projection_access(
    user: AuthenticatedUser, shipment: ShipmentProjection
) -> None:
    _ensure_participant(
        user,
        _participant_ids(shipment.sender_id, shipment.recipient_id, shipment.carrier_id),
    )


def ensure_shipment_record_access(user: AuthenticatedUser, shipment: ShipmentRecord) -> None:
    _ensure_participant(
        user,
        _participant_ids(
            shipment.remitente_id,
            shipment.destinatario_id,
            shipment.transportador_id,
        ),
    )


def ensure_event_stream_access(
    db: Session,
    user: AuthenticatedUser,
    aggregate_type: str,
    aggregate_id: str,
) -> None:
    """Valida que el usuario pueda leer el stream del agregado solicitado.

    Los administradores conservan acceso global. Un usuario solo puede leer su
    propio stream de usuario y los envíos en los que participa. El resto de
    agregados queda restringido a administradores hasta que exista una regla
    de propiedad específica.
    """
    if user.is_admin:
        return

    if aggregate_type == "user":
        if aggregate_id == user.id:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes acceso a este stream de eventos",
        )

    if aggregate_type == "shipment":
        projection = db.get(ShipmentProjection, aggregate_id)
        if projection is not None:
            ensure_shipment_projection_access(user, projection)
            return

        try:
            shipment_id = UUID(aggregate_id)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Envío no encontrado",
            ) from exc

        record = db.get(ShipmentRecord, shipment_id)
        if record is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Envío no encontrado",
            )
        ensure_shipment_record_access(user, record)
        return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="No tienes acceso a este stream de eventos",
    )
