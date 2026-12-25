from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import String, and_, cast, exists, false, func, inspect, or_, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.ratings.models import ShipmentRatingRecord
from app.shipments.durations import delivery_delay_seconds
from app.shipments.models import BidRecord, ShipmentContact, ShipmentRecord
from app.shipments.schemas import BidListItem, ShipmentBidOut, ShipmentListItem
from app.shipments.visibility import exclude_route_packages
from app.vehicles.models import CarrierVehicle
from app.vehicles.schemas import CarrierVehicleOut, VehicleCrewOut


# Dominios usados exclusivamente por cuentas creadas desde pruebas automatizadas.
TEST_ACCOUNT_EMAIL_PATTERNS = (
    "%@test.local",
    "%@ex.com",
    "%@example.com",
)


def _test_account_email_condition():
    return or_(*[AppUser.email.ilike(pattern) for pattern in TEST_ACCOUNT_EMAIL_PATTERNS])


def _participant_is_test_account(column):
    return (
        select(AppUser.id)
        .where(AppUser.id == column, _test_account_email_condition())
        .correlate(ShipmentRecord)
        .exists()
    )


def exclude_test_accounts(statement):
    """Oculta envíos donde remitente, receptor o transportador sea una cuenta de prueba."""
    return statement.where(
        ~or_(
            _participant_is_test_account(ShipmentRecord.remitente_id),
            _participant_is_test_account(ShipmentRecord.destinatario_id),
            _participant_is_test_account(ShipmentRecord.transportador_id),
        )
    )


def to_list_item(
    record: ShipmentRecord,
    contact: ShipmentContact | None = None,
    carrier_name: str | None = None,
    my_rating: float | None = None,
    sender_email: str | None = None,
) -> ShipmentListItem:
    return ShipmentListItem(
        id=str(record.id),
        code=str(record.id).split("-", 1)[0].upper(),
        status=record.estado,
        service_type=(getattr(record, "service_type", None) or "ESTANDAR"),
        origin=record.dir_recogida,
        destination=record.dir_entrega,
        sender_id=str(record.remitente_id),
        recipient_id=str(record.destinatario_id) if record.destinatario_id else None,
        carrier_id=str(record.transportador_id) if record.transportador_id else None,
        carrier_name=carrier_name,
        preferred_carrier_id=(
            str(record.transportador_preferente_id)
            if record.transportador_preferente_id
            else None
        ),
        sender_name=record.nombre_resp_remitente,
        sender_email=sender_email or None,
        recipient_name=record.nombre_resp_destino,
        recipient_email=(contact.destination_email or None) if contact else None,
        recipient_not_registered=bool(record.receptor_no_registrado),
        third_party_recipient_name=record.tercero_nombre or None,
        third_party_recipient_document=record.tercero_documento or None,
        third_party_recipient_phone=record.tercero_telefono or None,
        third_party_recipient_relationship=record.tercero_parentesco or None,
        description=record.descripcion_contenido,
        cargo_nature=record.naturaleza_carga,
        weight_kg=record.peso_kg,
        distancia_km=record.distancia_km,
        declared_value=contact.declared_value_amount if contact else None,
        declared_value_currency=contact.declared_value_currency if contact else None,
        accepted_value=record.precio_aceptado,
        suggested_delivery_at=record.hora_entrega_sugerida,
        estimated_delivery_at=record.hora_entrega_estimada,
        estimated_route_seconds=record.tiempo_estimado_recorrido_segundos,
        actual_delivery_at=record.hora_entrega_real,
        pickup_delivery_seconds=record.pickup_delivery_seconds,
        delivery_delay_seconds=delivery_delay_seconds(
            record.hora_entrega_sugerida, record.hora_entrega_real
        ),
        picked_up_at=record.hora_recogida_real,
        pickup_note=record.observacion_recogida or None,
        pickup_latitude=record.recogida_latitud,
        pickup_longitude=record.recogida_longitud,
        pickup_accuracy_m=record.recogida_precision_m,
        pickup_evidence_at=record.recogida_evidencia_at,
        pickup_validated_at=record.pickup_validated_at,
        payment_timing=contact.payment_timing if contact else None,
        payment_method=contact.payment_method if contact else None,
        payment_provider=contact.payment_provider if contact else None,
        my_rating=my_rating,
        created_at=record.created_at,
    )


def _has_users_table(db: Session) -> bool:
    try:
        bind = db.get_bind()
        return bind is not None and inspect(bind).has_table("users")
    except Exception:
        return False


CARRIER_BIDS_BLOCKED_DETAIL = (
    "Tu cuenta está bloqueada para pujar por nuevos envíos debido a un incidente "
    "de fecha de entrega excedida."
)


def carrier_bids_blocked(db: Session, carrier_id: UUID) -> bool:
    """Indica si el transportador tiene bloqueada la creación de nuevas pujas."""
    if not _has_users_table(db):
        return False
    return bool(db.scalar(select(AppUser.bids_blocked).where(AppUser.id == carrier_id)))


def sender_email_matches(email: str | None):
    """Condición SQL: el remitente del envío tiene el correo indicado."""
    normalized = (email or "").strip().lower()
    if not normalized:
        return false()
    return (
        select(AppUser.id)
        .where(
            AppUser.id == ShipmentRecord.remitente_id,
            func.lower(AppUser.email) == normalized,
        )
        .correlate(ShipmentRecord)
        .exists()
    )


def shares_email_with_user(db: Session, user_id: UUID, email: str | None) -> bool:
    normalized = (email or "").strip().lower()
    if not normalized or not _has_users_table(db):
        return False
    other_email = db.scalar(select(AppUser.email).where(AppUser.id == user_id))
    return (other_email or "").strip().lower() == normalized


def user_ids_share_email(
    db: Session,
    first_user_id: UUID | None,
    second_user_id: UUID | None,
) -> bool:
    if first_user_id is None or second_user_id is None or not _has_users_table(db):
        return False
    rows = db.execute(
        select(AppUser.id, AppUser.email).where(
            AppUser.id.in_([first_user_id, second_user_id])
        )
    ).all()
    if len(rows) < 2:
        return False
    emails = {(email or "").strip().lower() for _, email in rows}
    return len(emails) == 1 and "" not in emails


def _sender_emails(db: Session, sender_ids: set[UUID]) -> dict[UUID, str]:
    if not sender_ids:
        return {}
    return {
        user_id: email
        for user_id, email in db.execute(
            select(AppUser.id, AppUser.email).where(AppUser.id.in_(sender_ids))
        ).all()
    }


def list_available_shipments(db: Session, user: AuthenticatedUser) -> list[ShipmentListItem]:
    """Envíos en puja que el transportista aún no ha pujado.

    El remitente es un caso particular: ve sus propios envíos en puja.
    """
    if user.is_admin:
        statement = select(ShipmentRecord).where(
            ShipmentRecord.estado == "EN_PUJA",
            ShipmentRecord.deleted_at.is_(None),
            ShipmentRecord.transportador_id.is_(None),
        )
    elif user.role == "remitente":
        statement = select(ShipmentRecord).where(
            ShipmentRecord.remitente_id == UUID(user.id),
            ShipmentRecord.estado == "EN_PUJA",
            ShipmentRecord.deleted_at.is_(None),
        )
    elif user.role == "transportista":
        carrier_id = UUID(user.id)
        if carrier_bids_blocked(db, carrier_id):
            return []
        already_bid = exists().where(
            BidRecord.shipment_id == ShipmentRecord.id,
            BidRecord.transportista_id == carrier_id,
        )
        statement = select(ShipmentRecord).where(
            ShipmentRecord.estado == "EN_PUJA",
            ShipmentRecord.deleted_at.is_(None),
            ShipmentRecord.transportador_id.is_(None),
            or_(
                ShipmentRecord.transportador_preferente_id.is_(None),
                ShipmentRecord.transportador_preferente_id == carrier_id,
            ),
            ~already_bid,
        )
        if _has_users_table(db):
            statement = statement.where(~sender_email_matches(user.email))
    else:
        return []

    statement = exclude_route_packages(statement)
    statement = (
        statement.add_columns(ShipmentContact)
        .outerjoin(ShipmentContact, ShipmentContact.shipment_id == ShipmentRecord.id)
        .order_by(ShipmentRecord.created_at.desc())
    )
    rows = db.execute(statement).all()
    sender_emails = _sender_emails(db, {record.remitente_id for record, _contact in rows})
    return [
        to_list_item(
            record,
            contact,
            sender_email=sender_emails.get(record.remitente_id),
        )
        for record, contact in rows
    ]


def list_my_bids(db: Session, user: AuthenticatedUser) -> list[BidListItem]:
    """Pujas enviadas por el transportista autenticado."""
    if user.role != "transportista" and not user.is_admin:
        return []

    statement = select(BidRecord, ShipmentRecord).join(
        ShipmentRecord, ShipmentRecord.id == BidRecord.shipment_id
    )
    if not user.is_admin:
        statement = statement.where(
            BidRecord.transportista_id == UUID(user.id),
            ShipmentRecord.estado != "CERRADO",
            ShipmentRecord.deleted_at.is_(None),
            ShipmentRecord.estado != "VENCIDO",
        )
        if _has_users_table(db):
            statement = statement.where(~sender_email_matches(user.email))
    statement = exclude_route_packages(statement)
    rows = db.execute(statement.order_by(BidRecord.created_at.desc())).all()
    sender_emails = _sender_emails(db, {record.remitente_id for _bid, record in rows})

    return [
        BidListItem(
            id=str(bid.id),
            shipment_id=str(record.id),
            shipment_code=str(record.id).split("-", 1)[0].upper(),
            service_type=(getattr(record, "service_type", None) or "ESTANDAR"),
            origin=record.dir_recogida,
            destination=record.dir_entrega,
            sender_name=record.nombre_resp_remitente,
            sender_email=sender_emails.get(record.remitente_id),
            amount=bid.monto,
            currency=bid.moneda or "COP",
            status=bid.estado,
            shipment_status=record.estado,
            tiempo_entrega=bid.tiempo_entrega or "",
            shipment_suggested_delivery_at=record.hora_entrega_sugerida,
            note=bid.nota or "",
            created_at=bid.created_at,
            shipment_created_at=record.created_at,
        )
        for bid, record in rows
    ]


def list_shipment_bids(db: Session, shipment_id: UUID) -> list[ShipmentBidOut]:
    """Pujas de un envío con el nombre del transportista, de menor a mayor monto."""
    import json

    rows = db.execute(
        select(BidRecord, AppUser.name)
        .join(AppUser, AppUser.id == BidRecord.transportista_id)
        .where(BidRecord.shipment_id == shipment_id)
        .order_by(BidRecord.monto.asc(), BidRecord.created_at.asc())
    ).all()

    ratings = _carrier_ratings_last_month(db, [bid.transportista_id for bid, _ in rows])

    result = []
    for bid, name in rows:
        try:
            servicios = json.loads(bid.servicios or "[]")
            servicios = [str(item) for item in servicios] if isinstance(servicios, list) else []
        except ValueError:
            servicios = []
        rating_avg, rating_count = ratings.get(bid.transportista_id, (0.0, 0))
        result.append(
            ShipmentBidOut(
                id=bid.id,
                transportista_id=bid.transportista_id,
                transportista_nombre=name,
                monto=bid.monto,
                moneda=bid.moneda or "COP",
                estado=bid.estado,
                tiempo_entrega=bid.tiempo_entrega or "",
                servicios=servicios,
                nota=bid.nota or "",
                created_at=bid.created_at,
                rating_avg=rating_avg,
                rating_count=rating_count,
            )
        )
    return result


def _carrier_ratings_last_month(
    db: Session, carrier_ids: list[UUID]
) -> dict[UUID, tuple[float, int]]:
    """Promedio y cantidad de calificaciones de cada transportador en los últimos 30 días."""
    if not carrier_ids:
        return {}
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    score = (
        ShipmentRatingRecord.punctuality
        + ShipmentRatingRecord.package_condition
        + ShipmentRatingRecord.communication
    ) / 3.0
    rows = db.execute(
        select(
            ShipmentRatingRecord.rated_user_id,
            func.avg(score),
            func.count(ShipmentRatingRecord.id),
        )
        .where(
            ShipmentRatingRecord.rated_user_id.in_(set(carrier_ids)),
            ShipmentRatingRecord.created_at >= cutoff,
        )
        .group_by(ShipmentRatingRecord.rated_user_id)
    ).all()
    return {
        rated_user_id: (round(float(average or 0), 2), int(count or 0))
        for rated_user_id, average, count in rows
    }


def shipment_bid_summary(db: Session, shipment_id: UUID) -> tuple[int, float]:
    """Cantidad y promedio de todas las pujas registradas para un envío."""
    count, average = db.execute(
        select(func.count(BidRecord.id), func.avg(BidRecord.monto)).where(
            BidRecord.shipment_id == shipment_id
        )
    ).one()
    return int(count or 0), round(float(average or 0), 2)


def list_carrier_vehicles(db: Session, carrier_id: UUID) -> list[CarrierVehicleOut]:
    """Vehículos registrados por un transportista, con su conductor y ayudante."""
    vehicles = db.scalars(
        select(CarrierVehicle)
        .where(CarrierVehicle.carrier_id == carrier_id)
        .order_by(CarrierVehicle.created_at.asc(), CarrierVehicle.plate.asc())
    ).all()
    return [
        CarrierVehicleOut(
            id=vehicle.id,
            vehicle_type=vehicle.vehicle_type,
            plate=vehicle.plate,
            capacity_kg=vehicle.capacity_kg,
            model=vehicle.model,
            driver=(
                VehicleCrewOut(
                    name=vehicle.driver_name,
                    document=vehicle.driver_document,
                    phone=vehicle.driver_phone,
                    license=vehicle.driver_license,
                )
                if vehicle.driver_name and vehicle.driver_document and vehicle.driver_phone
                else None
            ),
            helper=(
                VehicleCrewOut(
                    name=vehicle.helper_name,
                    document=vehicle.helper_document,
                    phone=vehicle.helper_phone,
                    license=vehicle.helper_license,
                )
                if vehicle.helper_name and vehicle.helper_document and vehicle.helper_phone
                else None
            ),
        )
        for vehicle in vehicles
    ]


def list_visible_shipments(
    db: Session,
    user: AuthenticatedUser,
    status_filter: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    shipment_id: str | None = None,
    include_closed: bool = False,
    offset: int = 0,
    limit: int = 200,
    exclude_test: bool = False,
) -> list[ShipmentListItem]:
    statement = select(ShipmentRecord)
    if user.is_admin:
        pass
    elif user.role == "remitente":
        statement = statement.where(ShipmentRecord.remitente_id == UUID(user.id))
    elif user.role == "receptor":
        recipient_id = UUID(user.id)
        statement = statement.where(
            or_(
                ShipmentRecord.destinatario_id == recipient_id,
                and_(
                    ShipmentRecord.service_type == "LOGISTICA_INVERSA",
                    ShipmentRecord.remitente_id == recipient_id,
                ),
            )
        )
    elif user.role == "transportista":
        statement = statement.where(
            ShipmentRecord.transportador_id == UUID(user.id),
        )
        if _has_users_table(db):
            statement = statement.where(~sender_email_matches(user.email))
    elif not user.is_admin:
        return []

    if not user.is_admin:
        statement = statement.where(
            ShipmentRecord.deleted_at.is_(None),
            ShipmentRecord.estado != "VENCIDO",
        )

    if not (shipment_id and shipment_id.strip()):
        statement = exclude_route_packages(statement)

    if exclude_test:
        statement = exclude_test_accounts(statement)

    normalized_status = status_filter.strip().upper().replace(" ", "_") if status_filter else None
    if not user.is_admin and not include_closed:
        statement = statement.where(ShipmentRecord.estado != "CERRADO")
    if status_filter:
        if normalized_status == "EN_TRANSITO":
            statement = statement.where(
                ShipmentRecord.estado.in_(
                    ("EN_TRANSITO", "DEVOLUCION", "DEVOLUCION_EN_TRANSITO")
                )
            )
        else:
            statement = statement.where(
                ShipmentRecord.estado == normalized_status
            )
    if date_from:
        statement = statement.where(
            func.date(func.coalesce(ShipmentRecord.hora_entrega_real, ShipmentRecord.created_at)) >= date_from
        )
    if date_to:
        statement = statement.where(
            func.date(func.coalesce(ShipmentRecord.hora_entrega_real, ShipmentRecord.created_at)) <= date_to
        )
    if shipment_id and shipment_id.strip():
        statement = statement.where(
            cast(ShipmentRecord.id, String).ilike(f"%{shipment_id.strip()}%")
        )

    # Se conserva el statement filtrado y se le agrega la columna del contacto.
    statement = (
        statement.add_columns(ShipmentContact)
        .outerjoin(ShipmentContact, ShipmentContact.shipment_id == ShipmentRecord.id)
        .order_by(ShipmentRecord.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    rows = db.execute(statement).all()
    sender_emails = _sender_emails(db, {record.remitente_id for record, _contact in rows})
    carrier_ids = {record.transportador_id for record, _contact in rows if record.transportador_id}
    carrier_names: dict = {}
    if carrier_ids:
        carrier_names = {
            user_id: name
            for user_id, name in db.execute(
                select(AppUser.id, AppUser.name).where(AppUser.id.in_(carrier_ids))
            ).all()
        }
    rating_by_shipment: dict = {}
    if rows:
        rating_rows = db.scalars(
            select(ShipmentRatingRecord).where(
                ShipmentRatingRecord.shipment_id.in_([record.id for record, _contact in rows]),
                ShipmentRatingRecord.rater_id == UUID(user.id),
            )
        ).all()
        carrier_by_shipment = {record.id: record.transportador_id for record, _contact in rows}
        rating_by_shipment = {
            rating.shipment_id: (
                int(rating.punctuality) + int(rating.package_condition) + int(rating.communication)
            ) / 3
            for rating in rating_rows
            if carrier_by_shipment.get(rating.shipment_id) == rating.rated_user_id
        }
    return [
        to_list_item(
            record,
            contact,
            carrier_names.get(record.transportador_id),
            rating_by_shipment.get(record.id),
            sender_emails.get(record.remitente_id),
        )
        for record, contact in rows
    ]
