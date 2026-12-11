from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.ratings.models import ShipmentRatingRecord
from app.ratings.schemas import RatingCreateCommand, RatingRead
from app.shipments.models import ShipmentRecord

router = APIRouter(tags=["calificaciones"])

AVERAGE_SCORE = (
    ShipmentRatingRecord.punctuality
    + ShipmentRatingRecord.package_condition
    + ShipmentRatingRecord.communication
) / 3.0


def _rating_out(db: Session, record: ShipmentRatingRecord) -> RatingRead:
    rated = db.get(AppUser, record.rated_user_id)
    return RatingRead(
        id=str(record.id),
        shipment_id=str(record.shipment_id),
        rater_id=str(record.rater_id),
        rated_user_id=str(record.rated_user_id),
        punctuality=int(record.punctuality),
        package_condition=int(record.package_condition),
        communication=int(record.communication),
        comment=record.comment or "",
        created_at=record.created_at,
        rating_avg=float(rated.rating_avg or 0) if rated else 0.0,
        rating_count=int(rated.rating_count or 0) if rated else 0,
    )


def _shipment_uuid(shipment_id: str) -> UUID:
    try:
        return UUID(shipment_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Envío no encontrado") from exc


def _participants(shipment: ShipmentRecord) -> set[UUID]:
    return {
        participant_id
        for participant_id in (
            shipment.remitente_id,
            shipment.destinatario_id,
            shipment.transportador_id,
        )
        if participant_id is not None
    }


def _default_rated_user(shipment: ShipmentRecord, rater_id: UUID) -> UUID | None:
    if rater_id in {shipment.remitente_id, shipment.destinatario_id}:
        return shipment.transportador_id
    if rater_id == shipment.transportador_id:
        return shipment.destinatario_id or shipment.remitente_id
    return None


@router.post(
    "/shipments/{shipment_id}/rating",
    response_model=RatingRead,
    status_code=status.HTTP_201_CREATED,
)
def create_shipment_rating(
    shipment_id: str,
    command: RatingCreateCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        rater_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, _shipment_uuid(shipment_id))
    if shipment is None:
        raise HTTPException(status_code=404, detail="Envío no encontrado")
    if rater_id not in _participants(shipment):
        raise HTTPException(
            status_code=403,
            detail="Solo los participantes del envío pueden registrar una calificación",
        )
    if shipment.estado != "ENTREGADO":
        raise HTTPException(status_code=409, detail="Solo puedes calificar envíos entregados")

    rated_user_id = command.rated_user_id or _default_rated_user(shipment, rater_id)
    if rated_user_id is None:
        raise HTTPException(status_code=409, detail="El envío no tiene un participante para calificar")
    if rated_user_id == rater_id:
        raise HTTPException(status_code=422, detail="No puedes calificarte a ti mismo")
    if rated_user_id not in _participants(shipment):
        raise HTTPException(status_code=422, detail="El usuario calificado no participa en este envío")

    rated_user = db.get(AppUser, rated_user_id)
    if rated_user is None:
        raise HTTPException(status_code=404, detail="Usuario calificado no encontrado")

    existing = db.scalar(
        select(ShipmentRatingRecord.id).where(
            ShipmentRatingRecord.shipment_id == shipment.id,
            ShipmentRatingRecord.rater_id == rater_id,
            ShipmentRatingRecord.rated_user_id == rated_user_id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Ya calificaste a este participante en este envío")

    now = datetime.now(timezone.utc)
    record = ShipmentRatingRecord(
        id=uuid4(),
        shipment_id=shipment.id,
        rater_id=rater_id,
        rated_user_id=rated_user_id,
        punctuality=command.punctuality,
        package_condition=command.package_condition,
        communication=command.communication,
        comment=command.comment.strip(),
        created_at=now,
    )
    db.add(record)

    try:
        db.flush()
        average, count = db.execute(
            select(func.avg(AVERAGE_SCORE), func.count())
            .select_from(ShipmentRatingRecord)
            .where(ShipmentRatingRecord.rated_user_id == rated_user_id)
        ).one()
        rated_user.rating_avg = Decimal(str(round(float(average or 0), 2)))
        rated_user.rating_count = int(count or 0)
        rated_user.updated_at = now
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Ya calificaste a este participante en este envío",
        ) from exc

    db.refresh(record)
    return _rating_out(db, record)


@router.get("/shipments/{shipment_id}/rating", response_model=RatingRead)
def get_my_shipment_rating(
    shipment_id: str,
    rated_user_id: UUID | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        rater_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    statement = select(ShipmentRatingRecord).where(
        ShipmentRatingRecord.shipment_id == _shipment_uuid(shipment_id),
        ShipmentRatingRecord.rater_id == rater_id,
    )
    if rated_user_id is not None:
        statement = statement.where(ShipmentRatingRecord.rated_user_id == rated_user_id)
    record = db.scalar(
        statement.order_by(
            ShipmentRatingRecord.created_at.desc(),
            ShipmentRatingRecord.id.desc(),
        ).limit(1)
    )
    if record is None:
        raise HTTPException(status_code=404, detail="Aún no has calificado este envío")
    return _rating_out(db, record)
