from __future__ import annotations

import json
import logging
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.auth.guards import require_admin
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.geo import service
from app.geo.models import GeolocationZone
from app.geo.schemas import (
    GeoConfigOut,
    GeoGeocodeCommand,
    GeoGeocodeOut,
    GeoGeofenceCommand,
    GeoGeofenceOut,
    GeoGeofenceStoreCommand,
    GeoZoneValidationCommand,
    GeoZoneValidationOut,
    GeolocationZoneOut,
    GeolocationZoneUserOut,
    GeoValidateCommand,
    GeoValidateOut,
    ShipmentGeofenceOut,
)
from app.shipments.models import ShipmentRecord

router = APIRouter(prefix="/geo", tags=["geoEasy"])
logger = logging.getLogger(__name__)
MAX_GEOLOCATION_ZONE_BYTES = 10 * 1024 * 1024


def _user_uuid(user: AuthenticatedUser) -> UUID:
    try:
        return UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc


def _shipment_for_user(
    db: Session,
    shipment_id: UUID,
    user: AuthenticatedUser,
) -> ShipmentRecord:
    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.is_admin:
        return shipment
    user_id = _user_uuid(user)
    if user_id not in {shipment.remitente_id, shipment.destinatario_id, shipment.transportador_id}:
        raise HTTPException(status_code=403, detail="No tienes acceso a este envío")
    return shipment


def _resolve_geofence_center(
    command: GeoGeofenceCommand,
) -> tuple[float, float, float, str | None, str | None]:
    radius_m = float(command.radius_m or service.DEFAULT_GEOFENCE_RADIUS_METERS)
    if command.latitude is not None and command.longitude is not None:
        return float(command.latitude), float(command.longitude), radius_m, None, None
    result = service.geocode_address(command.address or "")
    return result.latitude, result.longitude, radius_m, result.address, result.display_name


def _zone_out(
    zone: GeolocationZone,
    users: list[service.GeolocationZoneUser],
) -> GeolocationZoneOut:
    return GeolocationZoneOut(
        id=str(zone.id),
        name=zone.name,
        filename=zone.filename or "",
        department=zone.department or "",
        city=zone.city or "",
        geometry_type=zone.geometry_type or str((zone.geojson or {}).get("type", "Polygon")),
        geojson=zone.geojson or {},
        created_by_id=str(zone.created_by_id) if zone.created_by_id else None,
        created_at=zone.created_at,
        assigned_count=len(users),
        assigned_users=[
            GeolocationZoneUserOut(
                id=str(user.id),
                name=user.name,
                email=user.email,
                role=user.role,
                latitude=user.latitude,
                longitude=user.longitude,
            )
            for user in users
        ],
    )


@router.get("/config", response_model=GeoConfigOut)
def get_geo_config(
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoConfigOut:
    return GeoConfigOut(
        validate_delivery_location=bool(settings.validate_delivery_location),
        radius_m=float(service.DEFAULT_GEOFENCE_RADIUS_METERS),
    )


@router.post("/geocode", response_model=GeoGeocodeOut)
def geocode_address_endpoint(
    command: GeoGeocodeCommand,
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeocodeOut:
    try:
        result = service.geocode_address(command.address)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoGeocodeOut(
        address=result.address,
        display_name=result.display_name,
        latitude=result.latitude,
        longitude=result.longitude,
    )


@router.post("/validate-zone", response_model=GeoZoneValidationOut)
def validate_zone_endpoint(
    command: GeoZoneValidationCommand,
    db: Session = Depends(get_db),
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoZoneValidationOut:
    try:
        zone_names = service.find_geolocation_zones_containing_address(
            db,
            command.address,
            command.department,
            command.city,
        )
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoZoneValidationOut(inside=bool(zone_names), zone_names=zone_names)


@router.post("/geofence", response_model=GeoGeofenceOut)
def create_geofence_endpoint(
    command: GeoGeofenceCommand,
    db: Session = Depends(get_db),
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeofenceOut:
    try:
        latitude, longitude, radius_m, address, display_name = _resolve_geofence_center(command)
        polygon = service.create_circular_polygon(db, latitude, longitude, radius_m)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoGeofenceOut(
        latitude=latitude,
        longitude=longitude,
        radius_m=radius_m,
        address=address,
        display_name=display_name,
        polygon=polygon,
    )


@router.get("/geolocation-zones", response_model=list[GeolocationZoneOut])
def list_geolocation_zones_endpoint(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_admin),
) -> list[GeolocationZoneOut]:
    try:
        zones = service.list_geolocation_zones(db)
        users_by_zone = service.get_geolocation_zone_users(db, [zone.id for zone in zones])
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return [_zone_out(zone, users_by_zone.get(zone.id, [])) for zone in zones]


@router.post(
    "/geolocation-zones",
    response_model=GeolocationZoneOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_geolocation_zone_endpoint(
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    department: str | None = Form(default=None),
    city: str | None = Form(default=None),
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_admin),
) -> GeolocationZoneOut:
    original_filename = Path(file.filename or "").name.strip()
    if not original_filename or not original_filename.lower().endswith(".geojson"):
        raise HTTPException(
            status_code=422,
            detail="Solo se permiten archivos con extensión .geojson",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=422, detail="El archivo GeoJSON está vacío")
    if len(content) > MAX_GEOLOCATION_ZONE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="El archivo GeoJSON supera el límite de 10 MB",
        )
    try:
        payload = json.loads(content.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=422,
            detail="El archivo no contiene un GeoJSON válido",
        ) from exc
    admin_uuid = _user_uuid(admin)
    try:
        zone, _assigned_user_ids = service.create_geolocation_zone(
            db,
            payload,
            filename=original_filename,
            name=name,
            department=department,
            city=city,
            created_by_id=admin_uuid,
        )
        db.commit()
    except service.GeoEasyError as exc:
        db.rollback()
        raise service.as_http_exception(exc) from exc
    except Exception as exc:
        db.rollback()
        logger.exception("No fue posible crear la zona de geolocalización")
        raise HTTPException(
            status_code=500,
            detail="No fue posible crear la zona de geolocalización",
        ) from exc
    db.refresh(zone)
    try:
        users_by_zone = service.get_geolocation_zone_users(db, [zone.id])
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return _zone_out(zone, users_by_zone.get(zone.id, []))


@router.get(
    "/geolocation-zones/{zone_id}/users",
    response_model=list[GeolocationZoneUserOut],
)
def get_geolocation_zone_users_endpoint(
    zone_id: UUID,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_admin),
) -> list[GeolocationZoneUserOut]:
    try:
        zone = service.get_geolocation_zone(db, zone_id)
        users_by_zone = service.get_geolocation_zone_users(db, [zone.id])
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return [
        GeolocationZoneUserOut(
            id=str(user.id),
            name=user.name,
            email=user.email,
            role=user.role,
            latitude=user.latitude,
            longitude=user.longitude,
        )
        for user in users_by_zone.get(zone.id, [])
    ]


@router.get("/shipments/{shipment_id}/geofence", response_model=ShipmentGeofenceOut)
def get_shipment_geofence_endpoint(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> ShipmentGeofenceOut:
    shipment = _shipment_for_user(db, shipment_id, user)
    try:
        polygon = service.get_shipment_geofence(db, shipment.id)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return ShipmentGeofenceOut(
        shipment_id=str(shipment.id),
        code=str(shipment.id).split("-", 1)[0].upper(),
        has_geofence=polygon is not None,
        polygon=polygon,
    )


@router.post("/shipments/{shipment_id}/geofence", response_model=GeoGeofenceOut)
def create_shipment_geofence_endpoint(
    shipment_id: UUID,
    command: GeoGeofenceStoreCommand | None = None,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeofenceOut:
    shipment = _shipment_for_user(db, shipment_id, user)
    if not user.is_admin and shipment.remitente_id != _user_uuid(user):
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente o un administrador pueden modificar la geocerca",
        )
    has_coordinates = (
        command is not None
        and command.latitude is not None
        and command.longitude is not None
    )
    address = (command.address if command is not None else None) or ""
    if not has_coordinates and not address.strip():
        address = shipment.dir_entrega
    resolved_command = GeoGeofenceCommand(
        address=address if address.strip() else None,
        latitude=command.latitude if has_coordinates and command is not None else None,
        longitude=command.longitude if has_coordinates and command is not None else None,
        radius_m=command.radius_m if command is not None else None,
    )
    try:
        latitude, longitude, radius_m, geocoded_address, display_name = _resolve_geofence_center(
            resolved_command
        )
        if not geocoded_address and address.strip():
            geocoded_address = address.strip()
        polygon = service.store_shipment_geofence(
            db,
            shipment.id,
            latitude,
            longitude,
            radius_m,
        )
        db.commit()
    except service.GeoEasyError as exc:
        db.rollback()
        raise service.as_http_exception(exc) from exc
    return GeoGeofenceOut(
        latitude=latitude,
        longitude=longitude,
        radius_m=radius_m,
        address=geocoded_address,
        display_name=display_name,
        polygon=polygon,
    )


@router.post("/validate", response_model=GeoValidateOut)
def validate_location_endpoint(
    command: GeoValidateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> GeoValidateOut:
    if command.shipment_id is not None:
        shipment = _shipment_for_user(db, command.shipment_id, user)
        try:
            inside = service.point_in_shipment_geofence(
                db,
                shipment.id,
                command.latitude,
                command.longitude,
            )
        except service.GeoEasyError as exc:
            raise service.as_http_exception(exc) from exc
        return GeoValidateOut(
            shipment_id=str(shipment.id),
            latitude=command.latitude,
            longitude=command.longitude,
            has_geofence=inside is not None,
            inside=bool(inside),
        )
    if not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=(
                "Indica shipment_id o usa una cuenta administrador para consultar "
                "todas las geocercas"
            ),
        )
    try:
        matches = service.find_shipments_containing_point(
            db,
            command.latitude,
            command.longitude,
        )
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoValidateOut(
        latitude=command.latitude,
        longitude=command.longitude,
        has_geofence=True,
        inside=bool(matches),
        matching_shipments=[str(item) for item in matches],
    )
