from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import json
import hashlib
import logging
import re

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, inspect, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.alarms.service import (
    ALARM_PRIORITY_HIGH,
    ALARM_TYPE_RECIPIENT_OUTSIDE_ZONE,
    create_system_alarm,
)
from app.auth.models import AppUser, UserRegistrationLocation
from app.auth.photos import user_photo_file
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.commissions.schemas import TrackingQueryOut
from app.commissions.service import list_shipment_settlements, record_vas_usage, settle_shipment_commissions
from app.core.config import settings
from app.geo import service as geo_service
from app.core.storage import resolve_stored_path, stored_path_for
from app.db.session import get_db
from app.referrals.models import UserReferral
from app.shipments.addresses import (
    DESTINATION_KIND,
    ORIGIN_KIND,
    persist_shipment_address,
    validate_address_data,
)
from app.shipments.attachments import (
    ATTACHMENT_KINDS,
    ATTACHMENT_SUFFIXES,
    MAX_ATTACHMENT_BYTES,
    MAX_DOCUMENTS_PER_SHIPMENT,
    assigned_document_name,
    can_download_attachment,
    normalize_document_number,
    valid_attachment_kind,
)
from app.shipments.delivery_chat import add_delivery_chat_message
from app.shipments.email_notifications import notify_shipment_transition
from app.shipments.geofence import (
    DELIVERY_LOCATION_MISMATCH_DETAIL,
    validate_delivery_geofence,
)
from app.shipments.durations import (
    calculate_route_estimate,
    elapsed_since_previous_transition,
    parse_estimated_duration_seconds,
    pickup_to_delivery_seconds,
    record_carrier_delivery_delay,
)
from app.shipments.evidence import (
    discard_pickup_evidence,
    ensure_pickup_evidence,
    store_autonomous_pickup_evidence,
    store_pickup_evidence_photos,
    store_reception_evidence,
)
from app.shipments.models import (
    BidRecord,
    DeliveryValidation,
    ShipmentAttachment,
    ShipmentContact,
    ShipmentPickupHandover,
    ShipmentRecord,
    ShipmentReturn,
    ShipmentStatusHistory,
)
from app.shipments.overdue_incidents import generate_overdue_transit_incidents

from app.shipments.qr import ensure_qr_fresh, ensure_qr_token, issue_qr_token
from app.shipments.queries import (
    CARRIER_BIDS_BLOCKED_DETAIL,
    TEST_ACCOUNT_EMAIL_PATTERNS,
    carrier_bids_blocked,
    list_available_shipments,
    list_carrier_vehicles,
    list_my_bids,
    list_shipment_bids,
    list_visible_shipments,
    shipment_bid_summary,
    shares_email_with_user,
    to_list_item,
    user_ids_share_email,
)
from app.shipments.receipt import build_receipt_pdf, build_shipment_receipt
from app.shipments.schemas import AutonomousPickupCommand, BidCreateCommand, BidListItem, BidOut, CarrierOptionOut, DeliveryValidationCommand, DeliveryValidationOut, GroupPickupCommand, GroupReceptionCommand, GroupShipmentReturnCommand, PickupEvidenceCommand, PickupHandoverOut, PickupObservationCommand, PickupQrScanCommand, PickupQrTokenOut, ReceptionObservationCommand, RecipientLookupOut, ReturnQrCommand, ReturnQrOut, ReturnQrTokenCommand, ShipmentAttachmentOut, ShipmentBidOut, ShipmentBidSummary, ShipmentCreateCommand, ShipmentListItem, ShipmentReceiptOut, ShipmentReturnCommand, ShipmentStatusHistoryItem, ThirdPartyDeliveryCommand
from app.shipping_routes.models import ShippingRoute, ShippingRoutePackage, ShippingRouteRecipient
from app.vehicles.schemas import CarrierVehicleOut

router = APIRouter(prefix="/shipments", tags=["envíos"])
bids_router = APIRouter(prefix="/bids", tags=["pujas"])

logger = logging.getLogger(__name__)
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
TRANSPORTER_ASSIGNED_CHAT_MESSAGE = "Se ha asignado el transportador al envío"
TRUST_CIRCLE_OUTSIDE_DETAIL = (
    "El destinatario del envío, no esta dentro dentro de la zona del círculo de confianza. "
    "¿Desea crear el envío de todos modos?"
)


def _table_exists(db: Session, table_name: str) -> bool:
    try:
        return inspect(db.connection()).has_table(table_name)
    except Exception:
        return False


def _recipient_trust_zone_data(
    db: Session,
    recipient_id: UUID,
) -> tuple[list[Any], UserRegistrationLocation | None]:
    zones: list[Any] = []
    if _table_exists(db, "geolocationzone") and _table_exists(db, "user_geolocation_zones"):
        try:
            zones = geo_service.get_user_geolocation_zones(db, recipient_id)
        except Exception:
            logger.exception("No fue posible consultar zonas del destinatario %s", recipient_id)
            zones = []
    if zones:
        return zones, None
    location = None
    if _table_exists(db, "userRegistrationLocation"):
        try:
            location = db.scalar(
                select(UserRegistrationLocation).where(
                    UserRegistrationLocation.user_id == recipient_id
                )
            )
        except Exception:
            logger.exception(
                "No fue posible consultar la ubicación de registro del destinatario %s",
                recipient_id,
            )
            location = None
    return zones, location


def _is_reverse_logistics(shipment: ShipmentRecord) -> bool:
    return (getattr(shipment, "service_type", None) or "ESTANDAR").upper() == "LOGISTICA_INVERSA"


def _normalize_idempotency_key(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized or len(normalized) > 180 or "\r" in normalized or "\n" in normalized:
        raise HTTPException(status_code=422, detail="Idempotency-Key inválida")
    return normalized


def _locked_shipment(db: Session, shipment_id: UUID) -> ShipmentRecord | None:
    return db.scalar(
        select(ShipmentRecord)
        .where(ShipmentRecord.id == shipment_id)
        .with_for_update()
    )


def _find_transition_replay(
    db: Session,
    shipment_id: UUID,
    operation: str,
    idempotency_key: str | None,
) -> ShipmentStatusHistory | None:
    if idempotency_key is None:
        return None
    record = db.scalar(
        select(ShipmentStatusHistory)
        .where(ShipmentStatusHistory.idempotency_key == idempotency_key)
        .with_for_update()
    )
    if record is None:
        return None
    if record.shipment_id != shipment_id or record.operation != operation:
        raise HTTPException(
            status_code=409,
            detail="La Idempotency-Key ya fue usada para otra operación",
        )
    return record


def _shipment_creation_fingerprint(command: ShipmentCreateCommand) -> str:
    payload = command.model_dump(mode="python")
    for key, value in payload.items():
        if isinstance(value, Decimal):
            payload[key] = format(value.normalize(), "f") if value else "0"
        elif isinstance(value, datetime):
            normalized = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
            payload[key] = normalized.isoformat()
        elif isinstance(value, date):
            payload[key] = value.isoformat()
        elif isinstance(value, UUID):
            payload[key] = str(value)
        elif isinstance(value, str):
            payload[key] = value.strip()
    payload.pop("confirm_outside_trust_circle", None)
    if payload.get("service_type") == "ESTANDAR":
        payload.pop("service_type", None)
    payload["destination_email"] = payload["destination_email"].lower()
    payload["declared_value_currency"] = payload["declared_value_currency"].upper()
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


@router.get("/carriers", response_model=list[CarrierOptionOut])
def list_carrier_options(
    query: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Transportistas de confianza del remitente para elegir como preferente.

    Solo se listan los transportistas referidos por el remitente y aquellos
    que ya han realizado envíos para él.
    """
    if user.role != "remitente" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente puede consultar transportadores",
        )

    statement = select(AppUser).where(
        AppUser.role == "transportista",
        AppUser.is_active.is_(True),
        ~or_(*[AppUser.email.ilike(pattern) for pattern in TEST_ACCOUNT_EMAIL_PATTERNS]),
    )
    if not user.is_admin:
        sender_id = UUID(user.id)
        referred_ids = select(UserReferral.referred_id).where(
            UserReferral.referrer_id == sender_id
        )
        previous_carrier_ids = select(ShipmentRecord.transportador_id).where(
            ShipmentRecord.remitente_id == sender_id,
            ShipmentRecord.transportador_id.is_not(None),
        )
        statement = statement.where(
            or_(AppUser.id.in_(referred_ids), AppUser.id.in_(previous_carrier_ids)),
            func.lower(AppUser.email) != user.email.strip().lower(),
        )
    if query and query.strip():
        pattern = f"%{query.strip()}%"
        statement = statement.where(
            or_(
                AppUser.name.ilike(pattern),
                AppUser.company.ilike(pattern),
                AppUser.city.ilike(pattern),
            )
        )
    rows = db.scalars(
        statement.order_by(AppUser.rating_avg.desc(), AppUser.name.asc()).limit(100)
    )
    return [
        CarrierOptionOut(
            id=row.id,
            name=row.name,
            company=row.company,
            city=row.city,
            rating_avg=float(row.rating_avg or 0),
            rating_count=int(row.rating_count or 0),
        )
        for row in rows
    ]


@router.post("/validate-overdue-deliveries")
def validate_overdue_deliveries(
    _: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Valida entregas estimadas excedidas al iniciar la aplicación."""
    incidents = generate_overdue_transit_incidents(db)
    return {"incidents": incidents}


@router.get("/available", response_model=list[ShipmentListItem])
def get_available_shipments(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Envíos en puja donde el transportista puede ofertar."""
    return list_available_shipments(db, user)


@router.get("/recipient-lookup", response_model=RecipientLookupOut)
def lookup_recipient(
    email: str = Query(min_length=3, max_length=254),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Valida si un correo pertenece a un receptor activo antes de crear el envío."""
    if user.role not in ("remitente", "receptor") and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo el remitente puede validar destinatarios")
    normalized = email.strip().lower()
    if not EMAIL_PATTERN.fullmatch(normalized):
        raise HTTPException(status_code=422, detail="Ingresa un correo electrónico válido")
    recipient = db.scalar(
        select(AppUser).where(
            func.lower(AppUser.email) == normalized,
            AppUser.role == "destinatario",
            AppUser.is_active.is_(True),
        )
    )
    return RecipientLookupOut(
        email=normalized,
        registered=recipient is not None,
        name=recipient.name if recipient is not None else None,
        phone=recipient.phone if recipient is not None else None,
        address=recipient.address if recipient is not None else None,
    )


@bids_router.get("/mine", response_model=list[BidListItem])
def get_my_bids(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    return list_my_bids(db, user)


@bids_router.get("/{bid_id}/vehicles", response_model=list[CarrierVehicleOut])
def get_bid_vehicles(
    bid_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Vehículos registrados por el transportista que envió la puja."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    bid = db.get(BidRecord, bid_id)
    if bid is None:
        raise HTTPException(status_code=404, detail="La puja no existe")

    shipment = db.get(ShipmentRecord, bid.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    allowed = (
        user.is_admin
        or shipment.remitente_id == user_id
        or shipment.destinatario_id == user_id
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="No tienes acceso a los vehículos de esta puja")

    return list_carrier_vehicles(db, bid.transportista_id)


@router.post("/{shipment_id}/recoger", response_model=ShipmentListItem)
def complete_pickup(
    shipment_id: UUID,
    command: PickupQrScanCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Termina la recogida: el envío pasa de pendiente de recogida a en tránsito.

    Solo el transportador asignado puede confirmar la recogida con los datos
    decodificados del QR. La repetición de un escaneo válido es idempotente.
    """
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if _is_reverse_logistics(shipment):
        raise HTTPException(
            status_code=409,
            detail="La recogida de paquete usa recogida autónoma del transportista",
        )
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo el transportador puede confirmar la recogida mediante el QR")
    if not user.is_admin and (shipment.transportador_id != user_id or command.carrier_id != user_id):
        raise HTTPException(status_code=403, detail="El QR no corresponde al transportador asignado a este envío")
    expected_code = str(shipment.id).split("-", 1)[0].upper()
    if command.code.strip().upper() != expected_code:
        raise HTTPException(status_code=409, detail="El código QR no corresponde a este envío")
    if _find_transition_replay(db, shipment_id, "pickup", idempotency_key) is not None:
        return _shipment_response(db, shipment)
    if shipment.estado == "EN_TRANSITO":
        return _shipment_response(db, shipment)
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se puede recoger un envío pendiente de recogida (estado: {shipment.estado})",
        )
    if shipment.transportador_id is None:
        raise HTTPException(status_code=409, detail="El envío aún no tiene transportador asignado")
    ensure_pickup_evidence(db, shipment)
    ensure_qr_token(
        token=command.token,
        stored_hash=shipment.pickup_qr_token_hash,
        expires_at=shipment.pickup_qr_expires_at,
        used_at=shipment.pickup_qr_used_at,
        label="QR de recogida",
    )

    now = datetime.now(timezone.utc)
    shipment.pickup_qr_used_at = now
    _record_status_transition(
        db,
        shipment,
        "EN_TRANSITO",
        user_id,
        now,
        operation="pickup",
        idempotency_key=idempotency_key,
    )
    shipment.hora_recogida_real = now
    shipment.updated_at = now
    settle_shipment_commissions(db, shipment, "pickup", now)
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/recogida-autonoma", response_model=ShipmentListItem)
def complete_autonomous_pickup(
    shipment_id: UUID,
    command: AutonomousPickupCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Recogida autónoma de paquete: el transportista registra evidencia y tercero."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _is_reverse_logistics(shipment):
        raise HTTPException(
            status_code=409,
            detail="La recogida autónoma solo aplica a solicitudes de recogida de paquete",
        )
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador puede confirmar la recogida autónoma",
        )
    if not user.is_admin and shipment.transportador_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede confirmar la recogida autónoma",
        )
    if _find_transition_replay(db, shipment_id, "reverse_pickup", idempotency_key) is not None:
        return _shipment_response(db, shipment)
    existing_handover = db.scalar(
        select(ShipmentPickupHandover).where(ShipmentPickupHandover.shipment_id == shipment.id)
    )
    if shipment.estado == "EN_TRANSITO":
        if existing_handover is not None:
            return _shipment_response(db, shipment)
        raise HTTPException(
            status_code=409,
            detail="El envío ya está en tránsito pero no tiene recogida autónoma registrada",
        )
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se recoge un envío pendiente de recogida (estado: {shipment.estado})",
        )
    if shipment.transportador_id is None:
        raise HTTPException(status_code=409, detail="El envío aún no tiene transportador asignado")

    now = datetime.now(timezone.utc)
    history_note = (
        f"Recogida autónoma · Tercero: {command.handover_person_name} · "
        f"Documento {command.handover_person_document}"
    )
    if command.observation.strip():
        history_note = f"{history_note} · {command.observation.strip()}"
    try:
        store_autonomous_pickup_evidence(
            db,
            shipment.id,
            command.signature_data_url,
            command.photo_data_urls,
        )
        db.add(
            ShipmentPickupHandover(
                id=uuid4(),
                shipment_id=shipment.id,
                party_type=command.handover_party_type,
                name=command.handover_person_name,
                document=command.handover_person_document,
                phone=command.handover_person_phone.strip(),
                relationship=command.handover_relationship.strip(),
                observation=command.observation.strip(),
                recorded_by_id=user_id,
                recorded_at=now,
                created_at=now,
            )
        )
        shipment.recogida_latitud = Decimal(str(command.latitude))
        shipment.recogida_longitud = Decimal(str(command.longitude))
        shipment.recogida_precision_m = (
            Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
        )
        shipment.recogida_evidencia_at = now
        shipment.hora_recogida_real = now
        shipment.observacion_recogida = command.observation.strip()
        shipment.updated_at = now
        _record_status_transition(
            db,
            shipment,
            "EN_TRANSITO",
            user_id,
            now,
            observation=history_note,
            operation="reverse_pickup",
            idempotency_key=idempotency_key,
        )
        if shipment.pickup_validated_at is None:
            shipment.pickup_validated_at = now
        if shipment.tiempo_estimado_recorrido_segundos is None:
            accepted_bid = db.scalar(
                select(BidRecord)
                .where(
                    BidRecord.shipment_id == shipment.id,
                    BidRecord.transportista_id == shipment.transportador_id,
                    BidRecord.estado == "ACEPTADA",
                )
                .order_by(BidRecord.created_at.desc())
                .limit(1)
            )
            estimated_seconds, estimated_delivery_at = calculate_route_estimate(
                now,
                accepted_bid.tiempo_entrega if accepted_bid is not None else None,
            )
            if estimated_seconds is not None and estimated_delivery_at is not None:
                shipment.tiempo_estimado_recorrido_segundos = estimated_seconds
                shipment.hora_entrega_estimada = estimated_delivery_at
        settle_shipment_commissions(db, shipment, "pickup", now)
        db.commit()
        db.refresh(shipment)
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    notify_shipment_transition(db, shipment, "PENDIENTE_RECOGIDA", "EN_TRANSITO")
    return _shipment_response(db, shipment)


@router.get("/{shipment_id}/pickup-handover", response_model=PickupHandoverOut)
def get_pickup_handover(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc
    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(shipment, user, user_id, db=db):
        raise HTTPException(status_code=403, detail="No tienes acceso a este envío")
    handover = db.scalar(
        select(ShipmentPickupHandover).where(ShipmentPickupHandover.shipment_id == shipment.id)
    )
    if handover is None:
        raise HTTPException(status_code=404, detail="La recogida autónoma no tiene datos de quien entrega")
    return PickupHandoverOut(
        shipment_id=str(handover.shipment_id),
        party_type=handover.party_type,
        name=handover.name,
        document=handover.document,
        phone=handover.phone or "",
        relationship=handover.relationship or "",
        observation=handover.observation or "",
        recorded_by_id=str(handover.recorded_by_id) if handover.recorded_by_id else None,
        recorded_at=handover.recorded_at,
    )


@router.post("/recoger-grupal", response_model=list[ShipmentListItem])
def complete_group_pickup(
    command: GroupPickupCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Confirma la recogida de varios paquetes con un único QR de parada."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo el transportador puede confirmar la recogida")
    if not user.is_admin and command.carrier_id != user_id:
        raise HTTPException(status_code=403, detail="El QR no corresponde al transportador autenticado")

    route = db.get(ShippingRoute, command.route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta del QR no existe")
    if not user.is_admin and route.carrier_id != user_id:
        raise HTTPException(status_code=403, detail="La ruta no está asignada a este transportador")
    if (route.status or "").upper() != "PENDIENTE_RECOGIDA":
        raise HTTPException(status_code=409, detail="La ruta no está pendiente de recogida")

    recipient = db.get(ShippingRouteRecipient, command.recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada del QR no pertenece a la ruta")

    stop_package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route.id,
                ShippingRoutePackage.recipient_id == recipient.id,
            )
        )
    )
    stop_shipment_ids = {row.shipment_id for row in stop_package_rows}
    shipment_ids = list(dict.fromkeys(command.shipment_ids))
    if not set(shipment_ids).issubset(stop_shipment_ids):
        raise HTTPException(
            status_code=409,
            detail="El QR incluye paquetes que no pertenecen a la parada seleccionada",
        )

    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(shipments) != len(shipment_ids):
        raise HTTPException(status_code=404, detail="Uno o más envíos del QR no existen")

    for shipment in shipments:
        if not user.is_admin and shipment.transportador_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="El QR incluye envíos que no están asignados a este transportador",
            )
        if shipment.estado not in ("PENDIENTE_RECOGIDA", "EN_TRANSITO"):
            raise HTTPException(
                status_code=409,
                detail=f"Uno o más envíos no están pendientes de recogida (estado: {shipment.estado})",
            )
    if all(shipment.estado == "EN_TRANSITO" for shipment in shipments):
        return [_shipment_response(db, shipment) for shipment in shipments]
    for shipment in shipments:
        ensure_pickup_evidence(db, shipment)
    ensure_qr_token(
        token=command.token,
        stored_hash=recipient.pickup_qr_token_hash,
        expires_at=recipient.pickup_qr_expires_at,
        used_at=recipient.pickup_qr_used_at,
        label="QR de recogida grupal",
    )

    now = datetime.now(timezone.utc)
    recipient.pickup_qr_used_at = now
    for shipment in shipments:
        if shipment.estado != "PENDIENTE_RECOGIDA":
            continue
        if shipment.transportador_id is None:
            raise HTTPException(status_code=409, detail="Uno o más envíos no tienen transportador asignado")
        observation = f"Recogida grupal {command.group_code}".strip()
        _record_status_transition(
            db,
            shipment,
            "EN_TRANSITO",
            user_id,
            now,
            observation=observation,
            operation="group_pickup",
        )
        shipment.hora_recogida_real = now
        shipment.updated_at = now
        settle_shipment_commissions(db, shipment, "pickup", now)

    db.commit()
    for shipment in shipments:
        db.refresh(shipment)
    return [_shipment_response(db, shipment) for shipment in shipments]


@router.post("/{shipment_id}/evidencia-recogida", response_model=ShipmentListItem)
def save_pickup_evidence(
    shipment_id: UUID,
    command: PickupEvidenceCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Registra la foto y la ubicación antes de mostrar el QR de recogida."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if _is_reverse_logistics(shipment):
        raise HTTPException(
            status_code=409,
            detail="La recogida de paquete usa recogida autónoma del transportista",
        )
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede registrar la evidencia de recogida")
    if shipment.recogida_evidencia_at is not None:
        return _shipment_response(db, shipment)
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se registra evidencia antes de la recogida (estado: {shipment.estado})",
        )

    now = datetime.now(timezone.utc)
    store_pickup_evidence_photos(db, shipment.id, command.resolved_photo_urls())
    shipment.recogida_latitud = Decimal(str(command.latitude))
    shipment.recogida_longitud = Decimal(str(command.longitude))
    shipment.recogida_precision_m = (
        Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
    )
    shipment.recogida_evidencia_at = now
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/validar-recogida", response_model=ShipmentListItem)
def validate_pickup(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El remitente valida la recogida realizada por el transportador."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente puede validar la recogida del envío",
        )
    if (shipment.estado or "").strip().upper() != "EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se valida la recogida de envíos en tránsito (estado: {shipment.estado})",
        )
    now = datetime.now(timezone.utc)
    should_notify = False
    changed = False
    if shipment.pickup_validated_at is None:
        shipment.pickup_validated_at = now
        shipment.updated_at = now
        should_notify = True
        changed = True
    if shipment.tiempo_estimado_recorrido_segundos is None and shipment.pickup_validated_at is not None:
        accepted_bid = db.scalar(
            select(BidRecord)
            .where(
                BidRecord.shipment_id == shipment.id,
                BidRecord.transportista_id == shipment.transportador_id,
                BidRecord.estado == "ACEPTADA",
            )
            .order_by(BidRecord.created_at.desc())
            .limit(1)
        )
        estimated_seconds, estimated_delivery_at = calculate_route_estimate(
            shipment.pickup_validated_at,
            accepted_bid.tiempo_entrega if accepted_bid is not None else None,
        )
        if estimated_seconds is not None and estimated_delivery_at is not None:
            shipment.tiempo_estimado_recorrido_segundos = estimated_seconds
            shipment.hora_entrega_estimada = estimated_delivery_at
            shipment.updated_at = now
            changed = True
    if changed:
        db.commit()
        db.refresh(shipment)
    if should_notify:
        notify_shipment_transition(db, shipment, "PENDIENTE_RECOGIDA", "EN_TRANSITO")
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/pickup-qr", response_model=PickupQrTokenOut)
@router.post("/{shipment_id}/pickup-qr/refresh", response_model=PickupQrTokenOut)
def issue_pickup_qr(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Emite un token opaco, de un solo uso y 15 minutos para el QR de recogida."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if _is_reverse_logistics(shipment):
        raise HTTPException(
            status_code=409,
            detail="La recogida de paquete usa recogida autónoma del transportista",
        )
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede emitir el QR de recogida")
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se emite el QR antes de la recogida (estado: {shipment.estado})",
        )
    ensure_pickup_evidence(db, shipment)

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    shipment.pickup_qr_token_hash = token_hash
    shipment.pickup_qr_expires_at = expires_at
    shipment.pickup_qr_used_at = None
    shipment.updated_at = now
    db.commit()
    return PickupQrTokenOut(
        token=token,
        issued_at=issued_at,
        expires_at=expires_at,
        shipment_id=str(shipment.id),
    )


@router.delete(
    "/{shipment_id}/evidencia-recogida",
    status_code=status.HTTP_204_NO_CONTENT,
)
def discard_pickup_evidence_endpoint(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Descarta la foto y ubicación de recogida si el remitente abandona el QR."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if _is_reverse_logistics(shipment):
        raise HTTPException(
            status_code=409,
            detail="La recogida de paquete usa recogida autónoma del transportista",
        )
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede descartar la evidencia de recogida")
    if shipment.estado != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail="La recogida ya fue confirmada; no se puede descartar la evidencia",
        )

    discard_pickup_evidence(db, shipment.id)
    shipment.recogida_latitud = None
    shipment.recogida_longitud = None
    shipment.recogida_precision_m = None
    shipment.recogida_evidencia_at = None
    shipment.updated_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{shipment_id}/entregar", response_model=ShipmentListItem)
def confirm_reception(
    shipment_id: UUID,
    command: ReceptionObservationCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El receptor confirma la recepción: el envío pasa de en tránsito a entregado.

    Idempotente si el envío ya está entregado.
    """
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    allowed = user.is_admin or shipment.destinatario_id == user_id
    if not allowed:
        raise HTTPException(status_code=403, detail="Solo el destinatario puede confirmar la recepción")
    if _find_transition_replay(db, shipment_id, "reception", idempotency_key) is not None:
        return _shipment_response(db, shipment)
    if shipment.receptor_no_registrado and not user.is_admin:
        raise HTTPException(
            status_code=409,
            detail="El envío no tiene un receptor registrado; la entrega debe registrarla el transportador como EntregaTercero",
        )
    observacion = command.observacion.strip()
    signature_data_url = command.signature_data_url
    photo_data_urls = command.photo_data_urls
    if shipment.estado == "ENTREGADO":
        changed = False
        now = datetime.now(timezone.utc)
        if observacion:
            shipment.observacion_receptor = observacion
            _update_transition_observation(db, shipment.id, observacion, ("ENTREGADO",))
            changed = True
        evidence = store_reception_evidence(
            db,
            shipment.id,
            signature_data_url,
            photo_data_urls,
            actor_id=user_id,
        )
        if evidence:
            shipment.updated_at = now
            changed = True
        if changed:
            db.commit()
            db.refresh(shipment)
        return _shipment_response(db, shipment)
    if shipment.estado != "EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se confirma la recepción de envíos en tránsito (estado: {shipment.estado})",
        )
    if command.delivery_qr_generated_at is not None:
        ensure_qr_fresh(command.delivery_qr_generated_at, label="QR de entrega")

    now = datetime.now(timezone.utc)
    if settings.validate_delivery_location and not validate_delivery_geofence(
        db,
        shipment,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        actor_id=user_id,
        actor_name=user.name,
    ):
        raise HTTPException(status_code=409, detail=DELIVERY_LOCATION_MISMATCH_DETAIL)

    _record_status_transition(
        db,
        shipment,
        "ENTREGADO",
        user_id,
        now,
        observation=observacion,
        operation="reception",
        idempotency_key=idempotency_key,
    )
    store_reception_evidence(
        db,
        shipment.id,
        signature_data_url,
        photo_data_urls,
        actor_id=user_id,
    )
    shipment.observacion_receptor = observacion
    if command.latitude is not None and command.longitude is not None:
        shipment.entrega_latitud = Decimal(str(command.latitude))
        shipment.entrega_longitud = Decimal(str(command.longitude))
        shipment.entrega_precision_m = (
            Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
        )
    shipment.hora_entrega_real = now
    record_carrier_delivery_delay(db, shipment, now)
    shipment.updated_at = now
    add_delivery_chat_message(db, shipment, user_id, now)
    settle_shipment_commissions(db, shipment, "delivery", now)
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/entregar-grupal", response_model=list[ShipmentListItem])
def confirm_group_reception(
    command: GroupReceptionCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El receptor confirma la entrega de los paquetes incluidos en un QR de parada."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    route = db.get(ShippingRoute, command.route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta del QR no existe")
    recipient = db.get(ShippingRouteRecipient, command.recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada del QR no pertenece a la ruta")

    stop_package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route.id,
                ShippingRoutePackage.recipient_id == recipient.id,
            )
        )
    )
    stop_shipment_ids = {row.shipment_id for row in stop_package_rows}
    shipment_ids = list(dict.fromkeys(command.shipment_ids))
    if not set(shipment_ids).issubset(stop_shipment_ids):
        raise HTTPException(
            status_code=409,
            detail="El QR incluye paquetes que no pertenecen a la parada seleccionada",
        )

    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(shipments) != len(shipment_ids):
        raise HTTPException(status_code=404, detail="Uno o más envíos del QR no existen")

    if (
        command.delivery_qr_generated_at is not None
        and any(shipment.estado != "ENTREGADO" for shipment in shipments)
    ):
        ensure_qr_fresh(command.delivery_qr_generated_at, label="QR de entrega grupal")

    for shipment in shipments:
        if not user.is_admin and shipment.destinatario_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="Solo el destinatario de los paquetes puede confirmar la entrega",
            )
        if shipment.receptor_no_registrado and not user.is_admin:
            raise HTTPException(
                status_code=409,
                detail="Uno o más paquetes no tienen un receptor registrado",
            )
        if shipment.estado not in ("EN_TRANSITO", "ENTREGADO"):
            raise HTTPException(
                status_code=409,
                detail=f"Uno o más paquetes no están en tránsito (estado: {shipment.estado})",
            )

    now = datetime.now(timezone.utc)
    observacion = (command.observacion or "").strip()
    active_shipments = [shipment for shipment in shipments if shipment.estado != "ENTREGADO"]
    if settings.validate_delivery_location and active_shipments:
        location_failed = False
        for shipment in active_shipments:
            if not validate_delivery_geofence(
                db,
                shipment,
                latitude=command.latitude,
                longitude=command.longitude,
                accuracy_m=command.accuracy_m,
                actor_id=user_id,
                actor_name=user.name,
            ):
                location_failed = True
        if location_failed:
            raise HTTPException(status_code=409, detail=DELIVERY_LOCATION_MISMATCH_DETAIL)
    for shipment in shipments:
        if shipment.estado == "ENTREGADO":
            continue
        _record_status_transition(
            db,
            shipment,
            "ENTREGADO",
            user_id,
            now,
            observation=observacion,
            operation="group_reception",
        )
        store_reception_evidence(
            db,
            shipment.id,
            command.signature_data_url,
            command.photo_data_urls,
            actor_id=user_id,
        )
        shipment.observacion_receptor = observacion
        if command.latitude is not None and command.longitude is not None:
            shipment.entrega_latitud = Decimal(str(command.latitude))
            shipment.entrega_longitud = Decimal(str(command.longitude))
            shipment.entrega_precision_m = (
                Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
            )
        shipment.hora_entrega_real = now
        record_carrier_delivery_delay(db, shipment, now)
        shipment.updated_at = now
        add_delivery_chat_message(db, shipment, user_id, now)
        settle_shipment_commissions(db, shipment, "delivery", now)

    db.commit()
    for shipment in shipments:
        db.refresh(shipment)
    return [_shipment_response(db, shipment) for shipment in shipments]


@router.post("/{shipment_id}/devolucion", response_model=ShipmentListItem)
def return_shipment(
    shipment_id: UUID,
    command: ShipmentReturnCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El receptor rechaza el paquete: queda registrada la devolución.

    La operación guarda el comentario y los puntos de verificación no marcados,
    cambia el estado a ``DEVOLUCION`` y deja la transición en el historial para
    que el remitente reciba la notificación correspondiente.
    """
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.destinatario_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el destinatario puede rechazar la recepción")
    if _find_transition_replay(db, shipment_id, "return", idempotency_key) is not None:
        return _shipment_response(db, shipment)

    existing = db.scalar(
        select(ShipmentReturn)
        .where(ShipmentReturn.shipment_id == shipment.id)
        .with_for_update()
    )
    if shipment.estado == "DEVOLUCION":
        if existing is not None:
            return _shipment_response(db, shipment)
        raise HTTPException(
            status_code=409,
            detail="El envío ya está en devolución pero no tiene registro de rechazo",
        )
    if shipment.estado != "EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se rechazan paquetes en tránsito (estado: {shipment.estado})",
        )

    now = datetime.now(timezone.utc)
    db.add(
        ShipmentReturn(
            id=uuid4(),
            shipment_id=shipment.id,
            recipient_id=user_id,
            comment=command.comment,
            unchecked_checks=_serialize_unchecked_checks(command.unchecked_checks),
            created_at=now,
        )
    )
    _record_status_transition(
        db,
        shipment,
        "DEVOLUCION",
        user_id,
        now,
        observation=command.comment,
        operation="return",
        idempotency_key=idempotency_key,
    )
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/devolucion-grupal", response_model=list[ShipmentListItem])
def return_group_shipments(
    command: GroupShipmentReturnCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El receptor rechaza todos los paquetes de una parada y registra cada devolución."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    route = db.get(ShippingRoute, command.route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta del QR no existe")
    recipient = db.get(ShippingRouteRecipient, command.recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada del QR no pertenece a la ruta")

    stop_package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route.id,
                ShippingRoutePackage.recipient_id == recipient.id,
            )
        )
    )
    stop_shipment_ids = {row.shipment_id for row in stop_package_rows}
    shipment_ids = list(dict.fromkeys(command.shipment_ids))
    if not set(shipment_ids).issubset(stop_shipment_ids):
        raise HTTPException(
            status_code=409,
            detail="El QR incluye paquetes que no pertenecen a la parada seleccionada",
        )

    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(shipments) != len(shipment_ids):
        raise HTTPException(status_code=404, detail="Uno o más envíos del QR no existen")

    return_rows = {
        row.shipment_id: row
        for row in db.scalars(
            select(ShipmentReturn).where(ShipmentReturn.shipment_id.in_(shipment_ids))
        )
    }
    for shipment in shipments:
        if not user.is_admin and shipment.destinatario_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="Solo el destinatario de los paquetes puede rechazar la recepción",
            )
        if shipment.estado == "DEVOLUCION":
            if shipment.id not in return_rows:
                raise HTTPException(
                    status_code=409,
                    detail="Uno o más paquetes ya están en devolución sin registro de rechazo",
                )
            continue
        if shipment.estado != "EN_TRANSITO":
            raise HTTPException(
                status_code=409,
                detail=f"Uno o más paquetes no están en tránsito (estado: {shipment.estado})",
            )

    now = datetime.now(timezone.utc)
    for shipment in shipments:
        if shipment.estado == "DEVOLUCION":
            continue
        db.add(
            ShipmentReturn(
                id=uuid4(),
                shipment_id=shipment.id,
                recipient_id=user_id,
                comment=command.comment,
                unchecked_checks=_serialize_unchecked_checks(command.unchecked_checks),
                created_at=now,
            )
        )
        _record_status_transition(
            db,
            shipment,
            "DEVOLUCION",
            user_id,
            now,
            observation=command.comment,
            operation="group_return",
        )
        shipment.updated_at = now

    db.commit()
    for shipment in shipments:
        db.refresh(shipment)
    return [_shipment_response(db, shipment) for shipment in shipments]


@router.post("/{shipment_id}/devolucion-qr", response_model=ReturnQrOut)
def generate_return_qr(
    shipment_id: UUID,
    command: ReturnQrCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Genera y persiste el QR de devolución con fecha y ubicación del receptor."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.destinatario_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el destinatario puede generar el QR de devolución")
    if shipment.estado != "DEVOLUCION":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se genera el QR de devolución para envíos en devolución (estado: {shipment.estado})",
        )

    return_record = db.scalar(
        select(ShipmentReturn)
        .where(ShipmentReturn.shipment_id == shipment.id)
        .with_for_update()
    )
    if return_record is None:
        raise HTTPException(
            status_code=409,
            detail="El envío no tiene un registro de devolución",
        )

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    return_record.qr_generated_at = now
    return_record.return_qr_token_hash = token_hash
    return_record.return_qr_expires_at = expires_at
    return_record.return_qr_used_at = None
    return_record.qr_latitude = Decimal(str(command.latitude))
    return_record.qr_longitude = Decimal(str(command.longitude))
    return_record.qr_accuracy_m = (
        Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
    )

    code = str(shipment.id).split("-", 1)[0].upper()
    payload = json.dumps(
        {
            "tipo": "EC1_DEVOLUCION",
            "envio": {"id": str(shipment.id), "codigo": code},
            "fecha": now.isoformat(),
            "token": token,
            "ubicacion": {
                "lat": command.latitude,
                "lng": command.longitude,
                "precision": command.accuracy_m,
            },
            "receptor": {"nombre": shipment.nombre_resp_destino},
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    shipment.updated_at = now
    db.commit()

    return ReturnQrOut(
        shipment_id=str(shipment.id),
        code=code,
        status=shipment.estado,
        generated_at=issued_at,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        payload=payload,
        token=token,
    )


@router.post("/{shipment_id}/aceptar-devolucion", response_model=ShipmentListItem)
def accept_return(
    shipment_id: UUID,
    command: ReturnQrTokenCommand | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El transportador asignado acepta la devolución leyendo el QR del receptor."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador puede aceptar una devolución",
        )
    if not user.is_admin and shipment.transportador_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede aceptar la devolución",
        )
    if _find_transition_replay(db, shipment_id, "return_accept", idempotency_key) is not None:
        return _shipment_response(db, shipment)

    return_record = db.scalar(
        select(ShipmentReturn)
        .where(ShipmentReturn.shipment_id == shipment.id)
        .with_for_update()
    )
    if shipment.estado == "DEVOLUCION_EN_TRANSITO":
        if return_record is not None and return_record.accepted_at is not None:
            return _shipment_response(db, shipment)
        raise HTTPException(
            status_code=409,
            detail="El envío ya está en tránsito de devolución pero no tiene aceptación registrada",
        )
    if shipment.estado != "DEVOLUCION":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se acepta la devolución de envíos pendientes de devolución (estado: {shipment.estado})",
        )
    if return_record is None or return_record.qr_generated_at is None:
        raise HTTPException(
            status_code=409,
            detail="El receptor aún no ha generado el QR de devolución",
        )
    ensure_qr_token(
        token=command.token if command else None,
        stored_hash=return_record.return_qr_token_hash,
        expires_at=return_record.return_qr_expires_at,
        used_at=return_record.return_qr_used_at,
        label="QR de devolución",
    )

    now = datetime.now(timezone.utc)
    return_record.return_qr_used_at = now
    return_record.accepted_at = now
    return_record.carrier_id = user_id
    _record_status_transition(
        db,
        shipment,
        "DEVOLUCION_EN_TRANSITO",
        user_id,
        now,
        observation="Devolución aceptada por el transportador",
        operation="return_accept",
        idempotency_key=idempotency_key,
    )
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/devolucion-entrega-qr", response_model=ReturnQrOut)
def generate_return_delivery_qr(
    shipment_id: UUID,
    command: ReturnQrCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El transportador genera el QR para entregar la devolución al remitente."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador puede generar el QR de entrega de devolución",
        )
    if not user.is_admin and shipment.transportador_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede generar el QR de entrega de devolución",
        )
    if shipment.estado != "DEVOLUCION_EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se entrega la devolución de envíos en tránsito de devolución (estado: {shipment.estado})",
        )

    return_record = db.scalar(
        select(ShipmentReturn)
        .where(ShipmentReturn.shipment_id == shipment.id)
        .with_for_update()
    )
    if return_record is None or return_record.accepted_at is None:
        raise HTTPException(
            status_code=409,
            detail="La devolución aún no ha sido aceptada por el transportador",
        )

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    return_record.delivery_qr_generated_at = now
    return_record.return_delivery_qr_token_hash = token_hash
    return_record.return_delivery_qr_expires_at = expires_at
    return_record.return_delivery_qr_used_at = None
    return_record.delivery_qr_latitude = Decimal(str(command.latitude))
    return_record.delivery_qr_longitude = Decimal(str(command.longitude))
    return_record.delivery_qr_accuracy_m = (
        Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
    )

    code = str(shipment.id).split("-", 1)[0].upper()
    payload = json.dumps(
        {
            "tipo": "EC1_DEVOLUCION_ENTREGA",
            "envio": {"id": str(shipment.id), "codigo": code},
            "fecha": now.isoformat(),
            "token": token,
            "ubicacion": {
                "lat": command.latitude,
                "lng": command.longitude,
                "precision": command.accuracy_m,
            },
            "transportador": {"id": str(user_id), "nombre": user.name},
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    shipment.updated_at = now
    db.commit()

    return ReturnQrOut(
        shipment_id=str(shipment.id),
        code=code,
        status=shipment.estado,
        generated_at=issued_at,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        payload=payload,
        token=token,
    )


@router.post("/{shipment_id}/recibir-devolucion", response_model=ShipmentListItem)
def receive_return(
    shipment_id: UUID,
    command: ReturnQrTokenCommand | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El remitente confirma que recibió la devolución leyendo el QR del transportador."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente puede recibir la devolución",
        )
    if _find_transition_replay(db, shipment_id, "return_received", idempotency_key) is not None:
        return _shipment_response(db, shipment)

    return_record = db.scalar(
        select(ShipmentReturn)
        .where(ShipmentReturn.shipment_id == shipment.id)
        .with_for_update()
    )
    if shipment.estado == "DEVOLUCION_RECIBIDA":
        if return_record is not None and return_record.received_at is not None:
            return _shipment_response(db, shipment)
        raise HTTPException(
            status_code=409,
            detail="La devolución ya fue recibida pero no tiene registro de recepción",
        )
    if shipment.estado != "DEVOLUCION_EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se recibe una devolución en tránsito (estado: {shipment.estado})",
        )
    if return_record is None or return_record.delivery_qr_generated_at is None:
        raise HTTPException(
            status_code=409,
            detail="El transportador aún no ha generado el QR de entrega de la devolución",
        )
    ensure_qr_token(
        token=command.token if command else None,
        stored_hash=return_record.return_delivery_qr_token_hash,
        expires_at=return_record.return_delivery_qr_expires_at,
        used_at=return_record.return_delivery_qr_used_at,
        label="QR de entrega de la devolución",
    )

    now = datetime.now(timezone.utc)
    return_record.return_delivery_qr_used_at = now
    return_record.received_at = now
    return_record.received_by = user_id
    _record_status_transition(
        db,
        shipment,
        "DEVOLUCION_RECIBIDA",
        user_id,
        now,
        observation="Devolución recibida por el remitente",
        operation="return_received",
        idempotency_key=idempotency_key,
    )
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/entregar-tercero", response_model=ShipmentListItem)
def confirm_third_party_delivery(
    shipment_id: UUID,
    command: ThirdPartyDeliveryCommand,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El transportador registra la entrega a un receptor que no tiene cuenta."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo el transportador puede registrar una entrega a tercero")
    if not user.is_admin and shipment.transportador_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el transportador asignado puede entregar este envío")
    if _find_transition_replay(db, shipment_id, "third_party_delivery", idempotency_key) is not None:
        return _shipment_response(db, shipment)
    if not shipment.receptor_no_registrado:
        raise HTTPException(
            status_code=409,
            detail="El envío tiene un receptor registrado; la entrega se confirma con el QR del receptor",
        )
    if shipment.estado == "ENTREGADO":
        return _shipment_response(db, shipment)
    if shipment.estado != "EN_TRANSITO":
        raise HTTPException(
            status_code=409,
            detail=f"Solo se entrega un envío en tránsito (estado: {shipment.estado})",
        )

    recipient_name = command.recipient_name.strip()
    recipient_document = command.recipient_document.strip()
    recipient_phone = command.recipient_phone.strip()
    recipient_relationship = command.recipient_relationship.strip()
    observacion = command.observacion.strip()
    now = datetime.now(timezone.utc)
    history_note = f"Entrega a tercero: {recipient_name} · Documento {recipient_document}"
    if recipient_relationship:
        history_note += f" · {recipient_relationship}"
    if observacion:
        history_note += f" · {observacion}"

    if settings.validate_delivery_location and not validate_delivery_geofence(
        db,
        shipment,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        actor_id=user_id,
        actor_name=user.name,
        address=command.address,
    ):
        raise HTTPException(status_code=409, detail=DELIVERY_LOCATION_MISMATCH_DETAIL)

    _record_status_transition(
        db,
        shipment,
        "ENTREGADO",
        user_id,
        now,
        observation=history_note,
        operation="third_party_delivery",
        idempotency_key=idempotency_key,
    )
    store_reception_evidence(
        db,
        shipment.id,
        command.signature_data_url,
        command.photo_data_urls,
        actor_id=user_id,
    )
    shipment.receptor_no_registrado = True
    shipment.tercero_nombre = recipient_name
    shipment.tercero_documento = recipient_document
    shipment.tercero_telefono = recipient_phone
    shipment.tercero_parentesco = recipient_relationship
    shipment.entrega_latitud = Decimal(str(command.latitude)) if command.latitude is not None else None
    shipment.entrega_longitud = Decimal(str(command.longitude)) if command.longitude is not None else None
    shipment.entrega_precision_m = (
        Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
    )
    shipment.entrega_direccion = command.address.strip() or None
    shipment.observacion_receptor = observacion
    shipment.hora_entrega_real = now
    record_carrier_delivery_delay(db, shipment, now)
    shipment.updated_at = now
    add_delivery_chat_message(db, shipment, user_id, now)
    settle_shipment_commissions(db, shipment, "delivery", now)
    db.commit()
    db.refresh(shipment)
    notify_shipment_transition(db, shipment, "EN_TRANSITO", "ENTREGADO")
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/cerrar", response_model=ShipmentListItem)
def close_shipment(
    shipment_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Cierra un envío entregado o una devolución recibida; deja de aparecer en dashboards y operaciones."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede cerrar el envío")
    if _find_transition_replay(db, shipment_id, "close", idempotency_key) is not None:
        return _shipment_response(db, shipment)
    if shipment.estado == "CERRADO":
        return _shipment_response(db, shipment)
    if shipment.estado not in ("ENTREGADO", "DEVOLUCION_RECIBIDA"):
        raise HTTPException(
            status_code=409,
            detail=f"Solo se pueden cerrar envíos entregados o devoluciones recibidas (estado: {shipment.estado})",
        )

    now = datetime.now(timezone.utc)
    _record_status_transition(
        db,
        shipment,
        "CERRADO",
        user_id,
        now,
        operation="close",
        idempotency_key=idempotency_key,
    )
    shipment.updated_at = now
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


@router.post("/{shipment_id}/observacion-recogida", response_model=ShipmentListItem)
def save_pickup_observation(
    shipment_id: UUID,
    command: PickupObservationCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Observación del remitente sobre la recogida (envío ya en tránsito)."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    allowed = (
        user.is_admin
        or shipment.remitente_id == user_id
        or shipment.transportador_id == user_id
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="No puedes registrar observaciones de esta solicitud")
    if shipment.estado not in ("PENDIENTE_RECOGIDA", "EN_TRANSITO"):
        raise HTTPException(
            status_code=409,
            detail=f"Solo se registran observaciones de recogida en envíos recogidos o pendientes de recogida (estado: {shipment.estado})",
        )

    observacion = command.observacion.strip()
    if not observacion:
        raise HTTPException(status_code=422, detail="La observación no puede estar vacía")

    shipment.observacion_recogida = observacion
    _update_transition_observation(
        db,
        shipment.id,
        observacion,
        ("EN_TRANSITO", "PENDIENTE_RECOGIDA"),
    )
    shipment.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(shipment)
    return _shipment_response(db, shipment)


def _shipment_response(db: Session, shipment: ShipmentRecord) -> ShipmentListItem:
    contact = db.scalar(select(ShipmentContact).where(ShipmentContact.shipment_id == shipment.id))
    carrier_name = None
    if shipment.transportador_id is not None:
        carrier_name = db.scalar(select(AppUser.name).where(AppUser.id == shipment.transportador_id))
    sender_email = db.scalar(select(AppUser.email).where(AppUser.id == shipment.remitente_id))
    return to_list_item(shipment, contact, carrier_name, sender_email=sender_email)


def _update_transition_observation(
    db: Session,
    shipment_id: UUID,
    observation: str,
    statuses: tuple[str, ...],
) -> None:
    """Adjunta una observación a la transición más reciente de los estados indicados."""
    if not observation:
        return
    record = db.scalar(
        select(ShipmentStatusHistory)
        .where(
            ShipmentStatusHistory.shipment_id == shipment_id,
            ShipmentStatusHistory.to_status.in_(statuses),
        )
        .order_by(ShipmentStatusHistory.occurred_at.desc(), ShipmentStatusHistory.id.desc())
        .limit(1)
    )
    if record is not None:
        record.observation = observation


def _serialize_unchecked_checks(keys: list[str]) -> str:
    """Guarda los checks no marcados en el orden recibido y sin duplicados."""
    return json.dumps(list(dict.fromkeys(keys)), ensure_ascii=False)


def _record_status_transition(
    db: Session,
    shipment: ShipmentRecord,
    to_status: str,
    actor_id: UUID | None,
    occurred_at: datetime | None = None,
    from_status: str | None = None,
    observation: str | None = None,
    operation: str | None = None,
    idempotency_key: str | None = None,
) -> None:
    """Registra y aplica una transición; el commit lo hace la operación llamadora."""
    previous_status = shipment.estado if from_status is None else from_status
    normalized_status = to_status.strip().upper()
    if previous_status == normalized_status and from_status is None:
        return
    occurred = occurred_at or datetime.now(timezone.utc)
    elapsed_seconds = elapsed_since_previous_transition(db, shipment, occurred)
    db.add(
        ShipmentStatusHistory(
            id=uuid4(),
            shipment_id=shipment.id,
            from_status=previous_status,
            to_status=normalized_status,
            actor_id=actor_id,
            observation=(observation or "").strip(),
            occurred_at=occurred,
            elapsed_seconds=elapsed_seconds,
            operation=operation,
            idempotency_key=idempotency_key,
        )
    )
    if normalized_status == "ENTREGADO":
        shipment.pickup_delivery_seconds = pickup_to_delivery_seconds(db, shipment, occurred)
    shipment.estado = normalized_status


def _attachment_response(record: ShipmentAttachment) -> ShipmentAttachmentOut:
    return ShipmentAttachmentOut(
        id=record.id,
        shipment_id=record.shipment_id,
        kind=record.kind,
        original_name=record.original_name,
        stored_name=record.stored_name,
        file_path=record.file_path,
        content_type=record.content_type or "",
        document_number=record.document_number or "",
        physical_document=bool(record.physical_document),
        size_bytes=record.size_bytes,
        created_at=record.created_at,
    )


def _can_access_shipment(
    shipment: ShipmentRecord,
    user: AuthenticatedUser,
    user_id: UUID,
    *,
    db: Session | None = None,
    allow_carrier_discovery: bool = False,
) -> bool:
    if user.is_admin:
        return True
    if (
        user.role == "transportista"
        and db is not None
        and shares_email_with_user(db, shipment.remitente_id, user.email)
    ):
        return False
    if (
        shipment.remitente_id == user_id
        or shipment.destinatario_id == user_id
        or shipment.transportador_id == user_id
    ):
        return True
    if not allow_carrier_discovery or user.role != "transportista":
        return False
    if shipment.estado == "EN_PUJA" and shipment.transportador_id is None:
        return True
    return False


@router.get("/{shipment_id}/timeline", response_model=list[ShipmentStatusHistoryItem])
def get_shipment_timeline(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Devuelve todas las transiciones persistidas del envío en orden cronológico."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(
        shipment, user, user_id, db=db, allow_carrier_discovery=True
    ):
        raise HTTPException(status_code=403, detail="No tienes acceso al historial de este envío")

    records = db.scalars(
        select(ShipmentStatusHistory)
        .where(ShipmentStatusHistory.shipment_id == shipment_id)
        .order_by(ShipmentStatusHistory.occurred_at.asc(), ShipmentStatusHistory.id.asc())
    ).all()
    return [
        ShipmentStatusHistoryItem(
            id=str(record.id),
            shipment_id=str(record.shipment_id),
            from_status=record.from_status,
            to_status=record.to_status,
            actor_id=str(record.actor_id) if record.actor_id else None,
            observation=record.observation or None,
            occurred_at=record.occurred_at,
            elapsed_seconds=record.elapsed_seconds,
        )
        for record in records
    ]


@router.post("/{shipment_id}/tracking-query", response_model=TrackingQueryOut)
def record_tracking_query(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Registra una consulta de tracking y liquida el excedente VAS si aplica."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(
        shipment, user, user_id, db=db, allow_carrier_discovery=True
    ):
        raise HTTPException(status_code=403, detail="No tienes acceso al seguimiento de este envío")

    result = record_vas_usage(db, shipment, user_id, "tracking")
    db.commit()
    return TrackingQueryOut(
        shipment_id=result.shipment_id,
        query_number=result.sequence,
        free_limit=result.free_limit,
        billable=result.billable,
        charged=result.charged,
        settlement_id=result.settlement_id,
        tariff_name=result.tariff_name,
        total_amount=result.total_amount,
        currency=result.currency,
    )


@router.post("/{shipment_id}/validacion-entrega", response_model=DeliveryValidationOut)
def save_delivery_validation(
    shipment_id: UUID,
    command: DeliveryValidationCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Guarda el comentario del transportador junto con los tiempos de entrega."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo el transportador puede validar la entrega")
    if not user.is_admin and shipment.transportador_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el transportador asignado puede validar la entrega")
    if (shipment.estado or "").strip().upper() != "ENTREGADO":
        raise HTTPException(
            status_code=409,
            detail="Solo se valida la entrega de envíos entregados",
        )

    delivered_at = shipment.hora_entrega_real or datetime.now(timezone.utc)
    picked_up_at = shipment.hora_recogida_real
    elapsed_seconds = shipment.pickup_delivery_seconds
    if elapsed_seconds is None and picked_up_at is not None:
        elapsed_seconds = max(0, int((delivered_at - picked_up_at).total_seconds()))

    accepted_bid = db.scalar(
        select(BidRecord)
        .where(
            BidRecord.shipment_id == shipment.id,
            BidRecord.transportista_id == shipment.transportador_id,
            BidRecord.estado == "ACEPTADA",
        )
        .order_by(BidRecord.created_at.desc())
        .limit(1)
    )
    estimated_seconds = parse_estimated_duration_seconds(
        accepted_bid.tiempo_entrega if accepted_bid is not None else None
    )
    difference_seconds = (
        elapsed_seconds - estimated_seconds
        if elapsed_seconds is not None and estimated_seconds is not None
        else None
    )

    now = datetime.now(timezone.utc)
    record = db.scalar(
        select(DeliveryValidation).where(DeliveryValidation.shipment_id == shipment.id)
    )
    is_new_validation = record is None
    if record is None:
        record = DeliveryValidation(
            id=uuid4(),
            shipment_id=shipment.id,
            created_at=now,
        )
        db.add(record)

    record.carrier_id = shipment.transportador_id
    record.picked_up_at = picked_up_at
    record.delivered_at = delivered_at
    record.elapsed_seconds = elapsed_seconds
    record.estimated_seconds = estimated_seconds
    record.difference_seconds = difference_seconds
    record.comment = command.comment.strip()
    record.updated_at = now
    db.commit()
    db.refresh(record)

    if is_new_validation:
        delivery_operation = db.scalar(
            select(ShipmentStatusHistory.operation)
            .where(
                ShipmentStatusHistory.shipment_id == shipment.id,
                ShipmentStatusHistory.to_status == "ENTREGADO",
            )
            .order_by(
                ShipmentStatusHistory.occurred_at.desc(),
                ShipmentStatusHistory.id.desc(),
            )
            .limit(1)
        )
        if delivery_operation in (None, "reception", "group_reception"):
            notify_shipment_transition(db, shipment, "EN_TRANSITO", "ENTREGADO")

    return DeliveryValidationOut(
        shipment_id=str(record.shipment_id),
        picked_up_at=record.picked_up_at,
        delivered_at=record.delivered_at,
        elapsed_seconds=record.elapsed_seconds,
        estimated_seconds=record.estimated_seconds,
        difference_seconds=record.difference_seconds,
        comment=record.comment,
        updated_at=record.updated_at,
    )


@router.get("/{shipment_id}/receipt", response_model=ShipmentReceiptOut)
def get_shipment_receipt(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    return build_shipment_receipt(db, shipment, user_id, user.is_admin)


@router.get("/{shipment_id}/receipt.pdf")
def download_shipment_receipt(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    receipt = build_shipment_receipt(db, shipment, user_id, user.is_admin)
    try:
        content = build_receipt_pdf(receipt, db)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="No fue posible generar el recibo en PDF") from exc
    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="recibo_{receipt.code}.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/{shipment_id}/carrier-photo")
def get_shipment_carrier_photo(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(shipment, user, user_id, db=db):
        raise HTTPException(status_code=403, detail="No tienes acceso a los datos del transportador")
    if shipment.transportador_id is None:
        raise HTTPException(status_code=404, detail="El envío no tiene transportador asignado")
    carrier = db.get(AppUser, shipment.transportador_id)
    if carrier is None or not carrier.is_active:
        raise HTTPException(status_code=404, detail="El transportador no está disponible")
    photo = user_photo_file(carrier.photo_path)
    if photo is None:
        raise HTTPException(status_code=404, detail="El transportador no tiene fotografía registrada")
    path, media_type = photo
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store"},
    )


@router.get("/{shipment_id}/attachments/{attachment_id}/file")
def download_shipment_attachment(
    shipment_id: UUID,
    attachment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(shipment, user, user_id, db=db):
        raise HTTPException(status_code=403, detail="No tienes acceso a los adjuntos de esta solicitud")

    record = db.get(ShipmentAttachment, attachment_id)
    if record is None or record.shipment_id != shipment_id:
        raise HTTPException(status_code=404, detail="El adjunto no existe")
    if not can_download_attachment(
        record.kind,
        is_sender=shipment.remitente_id == user_id,
        is_recipient=shipment.destinatario_id == user_id,
        is_admin=bool(user.is_admin),
    ):
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente y el receptor del envío pueden descargar los anexos",
        )

    documents_root = settings.documents_path.resolve()
    absolute_path = resolve_stored_path(record.file_path).resolve()
    if not absolute_path.is_relative_to(documents_root) or not absolute_path.is_file():
        raise HTTPException(status_code=404, detail="El archivo del adjunto no está disponible")
    return FileResponse(
        absolute_path,
        media_type=record.content_type or "application/octet-stream",
        filename=record.original_name or record.stored_name,
    )


@router.post("/{shipment_id}/attachments", response_model=ShipmentAttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_shipment_attachment(
    shipment_id: UUID,
    kind: str = Form(...),
    document_number: str = Form(""),
    physical_document: bool = Form(False),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Guarda un documento del envío con el estándar ID_TIPO_NÚMERO_FECHA."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = _locked_shipment(db, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede adjuntar documentos de esta solicitud")
    if shipment.estado == "CERRADO":
        raise HTTPException(status_code=409, detail="El envío está cerrado y no admite nuevos adjuntos")

    normalized_kind = valid_attachment_kind(kind)
    if normalized_kind is None:
        raise HTTPException(status_code=422, detail="Tipo de adjunto inválido (remision, factura, nota_credito u otro)")

    normalized_number = normalize_document_number(document_number)
    if len(normalized_number) < 3:
        raise HTTPException(status_code=422, detail="El número de documento debe tener al menos 3 caracteres")
    if len(normalized_number) > 80:
        raise HTTPException(status_code=422, detail="El número de documento no puede superar 80 caracteres")

    original_name = Path(file.filename or "").name.strip()
    suffix = Path(original_name).suffix.lower()
    if not original_name or suffix not in ATTACHMENT_SUFFIXES:
        raise HTTPException(status_code=422, detail="Solo se permiten archivos PDF, JPG, PNG, DOC, DOCX, XLS o XLSX")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=422, detail="El archivo está vacío")
    if len(content) > MAX_ATTACHMENT_BYTES:
        raise HTTPException(status_code=413, detail="El archivo supera el límite de 10 MB")

    existing_count = db.scalar(
        select(func.count())
        .select_from(ShipmentAttachment)
        .where(
            ShipmentAttachment.shipment_id == shipment_id,
            ShipmentAttachment.kind.in_(tuple(ATTACHMENT_KINDS)),
        )
    )
    if int(existing_count or 0) >= MAX_DOCUMENTS_PER_SHIPMENT:
        raise HTTPException(
            status_code=409,
            detail=f"El envío ya alcanzó el máximo de {MAX_DOCUMENTS_PER_SHIPMENT} documentos",
        )

    documents_dir = settings.documents_path
    documents_dir.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)
    stored_name = assigned_document_name(shipment_id, normalized_kind, normalized_number, suffix, now)
    base_name = Path(stored_name).stem
    counter = 2
    while (documents_dir / stored_name).exists() or db.scalar(
        select(ShipmentAttachment.id).where(ShipmentAttachment.stored_name == stored_name)
    ):
        stored_name = f"{base_name}_{counter}{suffix}"
        counter += 1

    absolute_path = documents_dir / stored_name
    try:
        absolute_path.write_bytes(content)
    except OSError as exc:
        raise HTTPException(status_code=500, detail="No fue posible guardar el adjunto") from exc

    record = ShipmentAttachment(
        id=uuid4(),
        shipment_id=shipment_id,
        kind=normalized_kind,
        original_name=original_name,
        stored_name=stored_name,
        file_path=stored_path_for(absolute_path),
        content_type=file.content_type or "",
        document_number=normalized_number,
        physical_document=bool(physical_document),
        size_bytes=len(content),
        created_at=now,
    )
    try:
        db.add(record)
        record_vas_usage(
            db,
            shipment,
            user_id,
            "documents",
            reference_id=str(record.id),
        )
        db.commit()
        db.refresh(record)
    except IntegrityError as exc:
        db.rollback()
        absolute_path.unlink(missing_ok=True)
        raise HTTPException(status_code=409, detail="No fue posible registrar el adjunto") from exc
    return _attachment_response(record)


@router.get("/{shipment_id}/attachments", response_model=list[ShipmentAttachmentOut])
def get_shipment_attachments(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc
    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(shipment, user, user_id, db=db):
        raise HTTPException(status_code=403, detail="No tienes acceso a los adjuntos de esta solicitud")
    records = db.scalars(
        select(ShipmentAttachment)
        .where(ShipmentAttachment.shipment_id == shipment_id)
        .order_by(ShipmentAttachment.created_at.asc())
    ).all()
    return [_attachment_response(record) for record in records]


@router.get("/{shipment_id}/bids", response_model=list[ShipmentBidOut])
def get_shipment_bids(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Pujas recibidas por un envío. Solo el remitente dueño, el destinatario o un administrador."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    allowed = (
        user.is_admin
        or shipment.remitente_id == user_id
        or shipment.destinatario_id == user_id
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="No tienes acceso a las pujas de esta solicitud")
    return list_shipment_bids(db, shipment_id)


@router.get("/{shipment_id}/bids/summary", response_model=ShipmentBidSummary)
def get_shipment_bids_summary(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Promedio y cantidad de pujas del envío, visible también para transportadores."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not _can_access_shipment(
        shipment,
        user,
        user_id,
        allow_carrier_discovery=True,
    ):
        raise HTTPException(status_code=403, detail="No tienes acceso a las pujas de esta solicitud")
    count, average = shipment_bid_summary(db, shipment_id)
    return ShipmentBidSummary(count=count, average=average)


@router.get("/visible", response_model=list[ShipmentListItem])
def get_visible_shipments(
    status: str | None = Query(default=None, max_length=40),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    shipment_id: str | None = Query(default=None, max_length=80),
    include_closed: bool = Query(default=False),
    exclude_test: bool = Query(default=False),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=400, detail="El rango de fechas no es válido")
    return list_visible_shipments(
        db,
        user,
        status_filter=status,
        date_from=date_from,
        date_to=date_to,
        shipment_id=shipment_id,
        include_closed=include_closed,
        offset=offset,
        limit=limit,
        exclude_test=exclude_test,
    )


def _decode_servicios(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        value = json.loads(raw)
    except ValueError:
        return []
    return [str(item) for item in value] if isinstance(value, list) else []


def _delivery_window(
    delivery_date: date | None,
    now: datetime,
    delivery_datetime: datetime | None = None,
) -> tuple[datetime | None, datetime, datetime]:
    if delivery_datetime is not None:
        suggested = delivery_datetime
        if suggested.tzinfo is None:
            suggested = suggested.replace(tzinfo=timezone.utc)
        day = delivery_date or suggested.date()
        return suggested, datetime.combine(day, time(8, 0), tzinfo=timezone.utc), datetime.combine(
            day, time(18, 0), tzinfo=timezone.utc
        )
    if delivery_date is None:
        return None, now, now + timedelta(days=1)
    suggested = datetime.combine(delivery_date, time(12, 0), tzinfo=timezone.utc)
    return suggested, datetime.combine(delivery_date, time(8, 0), tzinfo=timezone.utc), datetime.combine(
        delivery_date, time(18, 0), tzinfo=timezone.utc
    )


@router.post("", response_model=ShipmentListItem, status_code=status.HTTP_201_CREATED)
def create_shipment(
    command: ShipmentCreateCommand,
    response: Response,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    is_reverse_request = command.service_type == "LOGISTICA_INVERSA"
    if is_reverse_request:
        if user.role != "receptor" and not user.is_admin:
            raise HTTPException(
                status_code=403,
                detail="Solo los receptores pueden crear solicitudes de recogida de paquete",
            )
    elif user.role != "remitente" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los remitentes pueden crear solicitudes de entrega")
    try:
        sender_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    preferred_carrier_id = command.preferred_carrier_id
    if preferred_carrier_id is not None:
        preferred_carrier = db.get(AppUser, preferred_carrier_id)
        if (
            preferred_carrier is None
            or preferred_carrier.role != "transportista"
            or not preferred_carrier.is_active
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="El transportador preferente no existe o no está activo",
            )
        if (
            (preferred_carrier.email or "").strip().lower()
            == user.email.strip().lower()
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No puedes seleccionar tu propio perfil como transportador preferente",
            )

    fingerprint = _shipment_creation_fingerprint(command)
    existing = db.scalar(
        select(ShipmentRecord).where(
            ShipmentRecord.remitente_id == sender_id,
            ShipmentRecord.creation_fingerprint == fingerprint,
        )
    )
    if existing is not None:
        existing_contact = db.get(ShipmentContact, existing.id)
        response.status_code = status.HTTP_200_OK
        response.headers["Idempotency-Replayed"] = "true"
        return to_list_item(existing, existing_contact, sender_email=user.email)

    now = datetime.now(timezone.utc)
    suggested, receive_from, receive_until = _delivery_window(
        command.delivery_date, now, command.delivery_datetime
    )

    recipient_id = None
    recipient: AppUser | None = None
    recipient_email = command.destination_email.strip().lower()
    if recipient_email:
        recipient = db.scalar(
            select(AppUser).where(
                func.lower(AppUser.email) == recipient_email,
                AppUser.role == "destinatario",
                AppUser.is_active.is_(True),
            )
        )
        if recipient is not None:
            recipient_id = recipient.id

    origin_address = validate_address_data(
        department=command.origin_address_data.department,
        city=command.origin_address_data.city,
        address_line=command.origin_address_data.address_line,
        country_code=command.origin_address_data.country_code,
    )
    destination_address = validate_address_data(
        department=command.destination_address_data.department,
        city=command.destination_address_data.city,
        address_line=command.destination_address_data.address_line,
        country_code=command.destination_address_data.country_code,
    )
    recipient_zones: list[Any] = []
    recipient_location: UserRegistrationLocation | None = None
    if recipient is not None:
        recipient_zones, recipient_location = _recipient_trust_zone_data(db, recipient.id)

    is_reverse_self = (
        is_reverse_request
        and recipient is not None
        and recipient.id == sender_id
    )
    if is_reverse_request and not is_reverse_self:
        raise HTTPException(
            status_code=422,
            detail="La solicitud de recogida solo puede entregarse al receptor que la crea",
        )
    gps_destination_center: tuple[float, float] | None = None
    if (
        is_reverse_self
        and command.destination_latitude is not None
        and command.destination_longitude is not None
    ):
        gps_destination_center = (
            float(command.destination_latitude),
            float(command.destination_longitude),
        )

    geofence_center: tuple[float, float] | None = None
    needs_destination_center = (
        settings.validate_delivery_location
        or bool(recipient_zones)
        or recipient_location is not None
        or gps_destination_center is not None
    )
    if needs_destination_center:
        try:
            geocoded = geo_service.geocode_address(destination_address.formatted_address)
            geofence_center = (geocoded.latitude, geocoded.longitude)
        except geo_service.GeoEasyError as exc:
            if gps_destination_center is not None:
                geofence_center = gps_destination_center
                logger.warning(
                    "No fue posible geocodificar el destino; se usa la ubicación GPS capturada: %s",
                    exc.detail,
                )
            elif settings.validate_delivery_location:
                raise HTTPException(
                    status_code=exc.status_code,
                    detail=f"No se pudo crear la geocerca de entrega: {exc.detail}",
                ) from exc
            else:
                logger.warning(
                    "No fue posible geocodificar el destino para validar el círculo de confianza: %s",
                    exc.detail,
                )

    recipient_outside_trust_circle = False
    if recipient is not None and geofence_center is not None:
        center_latitude, center_longitude = geofence_center
        if recipient_zones:
            recipient_outside_trust_circle = not any(
                geo_service.point_in_local_polygon(
                    zone.geojson or {},
                    center_latitude,
                    center_longitude,
                )
                for zone in recipient_zones
            )
        elif recipient_location is not None:
            recipient_outside_trust_circle = not geo_service.is_point_within_trust_circle(
                float(recipient_location.latitude),
                float(recipient_location.longitude),
                center_latitude,
                center_longitude,
            )
    if recipient_outside_trust_circle and not command.confirm_outside_trust_circle:
        raise HTTPException(status_code=409, detail=TRUST_CIRCLE_OUTSIDE_DETAIL)

    record = ShipmentRecord(
        id=uuid4(),
        nombre_resp_remitente=command.origin_contact.strip() or user.name,
        empresa_remitente="",
        dir_recogida=origin_address.formatted_address,
        hora_recogida=now,
        prioridad="MISMO_DIA",
        hora_entrega_sugerida=suggested,
        dias_entrega=None,
        peso_kg=command.weight_kg,
        distancia_km=command.distancia_km,
        alto_cm=command.dimension_height_cm or Decimal("0"),
        ancho_cm=command.dimension_width_cm or Decimal("0"),
        largo_cm=command.dimension_length_cm or Decimal("0"),
        descripcion_contenido=command.description.strip(),
        naturaleza_carga=command.cargo_nature,
        nota_paquete="",
        nombre_resp_destino=(
            command.destination_contact.strip() or destination_address.formatted_address
        ),
        empresa_destino="",
        hora_recibo_desde=receive_from,
        hora_recibo_hasta=receive_until,
        dir_entrega=destination_address.formatted_address,
        precio_aceptado=None,
        moneda="COP",
        estado="EN_PUJA",
        service_type=command.service_type,
        estado_paquete_entrega="",
        observacion_receptor="",
        created_at=now,
        updated_at=now,
        destinatario_id=recipient_id,
        receptor_no_registrado=recipient_id is None,
        tercero_nombre="",
        tercero_documento="",
        tercero_telefono="",
        tercero_parentesco="",
        remitente_id=sender_id,
        creation_fingerprint=fingerprint,
        transportador_id=None,
        transportador_preferente_id=preferred_carrier_id,
    )
    contact = ShipmentContact(
        shipment_id=record.id,
        declared_value_amount=command.declared_value,
        declared_value_currency=(command.declared_value_currency or "COP").upper(),
        origin_contact=command.origin_contact.strip(),
        origin_phone=command.origin_phone.strip(),
        destination_contact=command.destination_contact.strip(),
        destination_phone=command.destination_phone.strip(),
        destination_email=recipient_email,
        payment_timing=command.payment_timing,
        payment_method=command.payment_method,
        payment_provider=command.payment_provider or "",
        created_at=now,
        updated_at=now,
    )

    try:
        db.add(record)
        db.flush()
        persist_shipment_address(db, record.id, ORIGIN_KIND, origin_address, now)
        persist_shipment_address(db, record.id, DESTINATION_KIND, destination_address, now)
        if geofence_center is not None:
            try:
                with db.begin_nested():
                    geo_service.store_shipment_geofence(
                        db,
                        record.id,
                        geofence_center[0],
                        geofence_center[1],
                    )
            except geo_service.GeoEasyError as exc:
                if gps_destination_center is not None and gps_destination_center != geofence_center:
                    try:
                        geo_service.store_shipment_geofence(
                            db,
                            record.id,
                            gps_destination_center[0],
                            gps_destination_center[1],
                        )
                        geofence_center = gps_destination_center
                    except geo_service.GeoEasyError as retry_exc:
                        db.rollback()
                        raise HTTPException(
                            status_code=retry_exc.status_code,
                            detail=f"No se pudo crear la geocerca de entrega: {retry_exc.detail}",
                        ) from retry_exc
                else:
                    db.rollback()
                    raise HTTPException(
                        status_code=exc.status_code,
                        detail=f"No se pudo crear la geocerca de entrega: {exc.detail}",
                    ) from exc
        if recipient_outside_trust_circle and recipient is not None:
            shipment_code = str(record.id).split("-", 1)[0].upper()
            create_system_alarm(
                db,
                priority=ALARM_PRIORITY_HIGH,
                alarm_type=ALARM_TYPE_RECIPIENT_OUTSIDE_ZONE,
                title=f"Destinatario fuera de zona de geolocalización · envío {shipment_code}",
                description=(
                    "El destinatario del envío no está dentro de la zona del círculo de confianza."
                ),
                shipment_id=record.id,
                details={
                    "recipient_id": str(recipient.id),
                    "recipient_name": recipient.name,
                    "recipient_email": recipient.email,
                    "destination_address": destination_address.formatted_address,
                    "destination_latitude": geofence_center[0] if geofence_center else None,
                    "destination_longitude": geofence_center[1] if geofence_center else None,
                    "zone_names": [zone.name for zone in recipient_zones],
                },
                created_at=now,
            )
        db.add(
            ShipmentStatusHistory(
                id=uuid4(),
                shipment_id=record.id,
                from_status=None,
                to_status="EN_PUJA",
                actor_id=sender_id,
                observation=command.payment_observation.strip(),
                occurred_at=now,
                elapsed_seconds=0,
            )
        )
        db.add(contact)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        existing = db.scalar(
            select(ShipmentRecord).where(
                ShipmentRecord.remitente_id == sender_id,
                ShipmentRecord.creation_fingerprint == fingerprint,
            )
        )
        if existing is not None:
            existing_contact = db.get(ShipmentContact, existing.id)
            response.status_code = status.HTTP_200_OK
            response.headers["Idempotency-Replayed"] = "true"
            return to_list_item(existing, existing_contact, sender_email=user.email)
        raise HTTPException(status_code=409, detail="No fue posible crear la solicitud de entrega") from exc
    db.refresh(record)
    return to_list_item(record, contact, sender_email=user.email)

@bids_router.post("", response_model=BidOut, status_code=status.HTTP_201_CREATED)
def create_bid(
    command: BidCreateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportistas pueden enviar pujas")
    try:
        transportista_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc
    if carrier_bids_blocked(db, transportista_id):
        raise HTTPException(status_code=403, detail=CARRIER_BIDS_BLOCKED_DETAIL)

    shipment = db.get(ShipmentRecord, command.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if shipment.estado != "EN_PUJA":
        raise HTTPException(
            status_code=409,
            detail=f"La solicitud ya no está disponible para pujar (estado: {shipment.estado})",
        )
    if not user.is_admin and (
        shipment.remitente_id == transportista_id
        or shares_email_with_user(db, shipment.remitente_id, user.email)
    ):
        raise HTTPException(status_code=400, detail="No puedes pujar por tu propia solicitud de entrega")

    existing = db.scalar(
        select(BidRecord).where(
            BidRecord.shipment_id == command.shipment_id,
            BidRecord.transportista_id == transportista_id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Ya has pujado por esta solicitud de entrega")
    if shipment.transportador_id == transportista_id:
        raise HTTPException(status_code=409, detail="Ya eres el transportista asignado de esta solicitud")

    now = datetime.now(timezone.utc)
    if (
        shipment.transportador_preferente_id is not None
        and shipment.transportador_preferente_id != transportista_id
    ):
        raise HTTPException(
            status_code=409,
            detail="El envío está reservado para un transportador preferente",
        )

    bid = BidRecord(
        id=uuid4(),
        monto=command.monto,
        moneda=command.moneda.upper(),
        estado="OFRECIDA",
        nota=command.nota.strip(),
        servicios=json.dumps([s.strip() for s in command.servicios if s.strip()], ensure_ascii=False),
        tiempo_entrega=command.tiempo_entrega.strip(),
        created_at=now,
        shipment_id=command.shipment_id,
        transportista_id=transportista_id,
    )

    db.add(bid)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Ya has pujado por esta solicitud de entrega") from exc
    db.refresh(bid)

    return BidOut(
        id=bid.id,
        shipment_id=bid.shipment_id,
        shipment_code=str(shipment.id).split("-", 1)[0].upper(),
        monto=bid.monto,
        moneda=bid.moneda,
        estado=bid.estado,
        tiempo_entrega=bid.tiempo_entrega,
        servicios=_decode_servicios(bid.servicios),
        nota=bid.nota,
        created_at=bid.created_at,
    )


@bids_router.post("/{bid_id}/accept", response_model=BidOut)
def accept_bid(
    bid_id: UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """El remitente acepta una puja: el envío pasa a pendiente de recogida."""
    try:
        user_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    idempotency_key = _normalize_idempotency_key(idempotency_key)
    bid = db.scalar(
        select(BidRecord)
        .where(BidRecord.id == bid_id)
        .with_for_update()
    )
    if bid is None:
        raise HTTPException(status_code=404, detail="La puja no existe")

    shipment = _locked_shipment(db, bid.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if not user.is_admin and shipment.remitente_id != user_id:
        raise HTTPException(status_code=403, detail="Solo el remitente puede aceptar pujas de su solicitud")
    if not user.is_admin and user_ids_share_email(
        db, bid.transportista_id, shipment.remitente_id
    ):
        raise HTTPException(status_code=409, detail="No puedes transportar tu propia solicitud de entrega")
    replayed = _find_transition_replay(
        db,
        shipment.id,
        "accept_bid",
        idempotency_key,
    )
    if replayed is None and bid.estado != "OFRECIDA":
        raise HTTPException(status_code=409, detail="Solo puedes aceptar pujas que siguen vigentes")
    if replayed is None and shipment.estado != "EN_PUJA":
        raise HTTPException(
            status_code=409,
            detail=f"La solicitud ya no está disponible (estado: {shipment.estado})",
        )

    if replayed is None:
        bid.estado = "ACEPTADA"
        db.execute(
            update(BidRecord)
            .where(BidRecord.shipment_id == shipment.id, BidRecord.id != bid.id, BidRecord.estado == "OFRECIDA")
            .values(estado="RECHAZADA")
        )
        _record_status_transition(
            db,
            shipment,
            "PENDIENTE_RECOGIDA",
            user_id,
            operation="accept_bid",
            idempotency_key=idempotency_key,
        )
        shipment.transportador_id = bid.transportista_id
        shipment.transportador_preferente_id = None
        shipment.transportador_preferente_expira_at = None
        shipment.precio_aceptado = bid.monto
        shipment.moneda = bid.moneda
        assigned_at = datetime.now(timezone.utc)
        shipment.updated_at = assigned_at
        db.add(
            ChatMessageRecord(
                id=uuid4(),
                shipment_id=shipment.id,
                author_id=user_id,
                body=TRANSPORTER_ASSIGNED_CHAT_MESSAGE,
                attachments=[],
                created_at=assigned_at,
            )
        )
        db.commit()
    db.refresh(bid)

    return BidOut(
        id=bid.id,
        shipment_id=bid.shipment_id,
        shipment_code=str(shipment.id).split("-", 1)[0].upper(),
        monto=bid.monto,
        moneda=bid.moneda,
        estado=bid.estado,
        tiempo_entrega=bid.tiempo_entrega,
        servicios=_decode_servicios(bid.servicios),
        nota=bid.nota,
        created_at=bid.created_at,
    )


@bids_router.delete("/{bid_id}", status_code=status.HTTP_204_NO_CONTENT)
def withdraw_bid(
    bid_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        transportista_id = UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc

    bid = db.get(BidRecord, bid_id)
    if bid is None:
        raise HTTPException(status_code=404, detail="La puja no existe")
    if bid.transportista_id != transportista_id:
        raise HTTPException(status_code=403, detail="Solo puedes retirar tus propias pujas")
    if bid.estado != "OFRECIDA":
        raise HTTPException(status_code=409, detail="Solo puedes retirar pujas que siguen vigente")

    shipment = db.get(ShipmentRecord, bid.shipment_id)
    db.delete(bid)
    if shipment is not None and shipment.transportador_preferente_id == transportista_id:
        shipment.transportador_preferente_id = None
        shipment.transportador_preferente_expira_at = None
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
