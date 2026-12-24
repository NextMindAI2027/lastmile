from __future__ import annotations

import json
import logging
import math
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from fastapi import HTTPException
from geopy.exc import (
    GeocoderAuthenticationFailure,
    GeocoderQuotaExceeded,
    GeocoderServiceError,
    GeocoderTimedOut,
    GeocoderUnavailable,
)
from geopy.geocoders import Nominatim
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.auth.models import AppUser, UserRegistrationLocation
from app.auth.security import normalize_role
from app.geo.models import GeolocationZone, UserGeolocationZone

logger = logging.getLogger(__name__)

DEFAULT_GEOFENCE_RADIUS_METERS = 200.0
PROJECT_ROOT = Path(__file__).resolve().parents[3]
NOMINATIM_USER_AGENT = "EnvioFacil-geoEasy/1.0 (https://enviofacil.tech)"
NOMINATIM_TIMEOUT_SECONDS = 10.0
_NOMINATIM_MIN_INTERVAL_SECONDS = 1.0
_geocoder_lock = threading.Lock()
_last_nominatim_call = 0.0


class GeoEasyError(Exception):
    status_code = 500

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class GeoEasyAddressNotFoundError(GeoEasyError):
    status_code = 422


class GeoEasyServiceError(GeoEasyError):
    status_code = 502


class GeoEasyGeofenceError(GeoEasyError):
    status_code = 500


class GeoEasyLocalPolygonError(GeoEasyError):
    status_code = 422


class GeoEasyZoneNotFoundError(GeoEasyError):
    status_code = 404


@dataclass(frozen=True, slots=True)
class GeocodeResult:
    address: str
    display_name: str
    latitude: float
    longitude: float


@dataclass(frozen=True, slots=True)
class GeolocationZoneUser:
    id: UUID
    name: str
    email: str
    role: str
    latitude: float | None
    longitude: float | None


def as_http_exception(error: GeoEasyError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=error.detail)


def _wait_for_nominatim_slot() -> None:
    global _last_nominatim_call
    with _geocoder_lock:
        elapsed = time.monotonic() - _last_nominatim_call
        remaining = _NOMINATIM_MIN_INTERVAL_SECONDS - elapsed
        if remaining > 0:
            time.sleep(remaining)
        _last_nominatim_call = time.monotonic()


def _nominatim_geocode(address: str):
    geocoder = Nominatim(
        user_agent=NOMINATIM_USER_AGENT,
        timeout=NOMINATIM_TIMEOUT_SECONDS,
    )
    return geocoder.geocode(
        address,
        exactly_one=True,
        addressdetails=True,
        language="es",
    )


def geocode_address(address: str) -> GeocodeResult:
    """Convierte una dirección legible en coordenadas usando Nominatim (geopy)."""
    cleaned = " ".join((address or "").split())
    if len(cleaned) < 3:
        raise GeoEasyAddressNotFoundError("Ingresa una dirección válida para geocodificar")
    _wait_for_nominatim_slot()
    try:
        location = _nominatim_geocode(cleaned)
    except (
        GeocoderTimedOut,
        GeocoderUnavailable,
        GeocoderServiceError,
        GeocoderQuotaExceeded,
        GeocoderAuthenticationFailure,
    ) as exc:
        logger.warning("Nominatim no respondió para %r: %s", cleaned, exc)
        raise GeoEasyServiceError(
            "No fue posible conectar con el servicio de geocodificación Nominatim"
        ) from exc
    except Exception as exc:
        logger.exception("Error inesperado consultando Nominatim para %r", cleaned)
        raise GeoEasyServiceError(
            "No fue posible conectar con el servicio de geocodificación Nominatim"
        ) from exc
    if location is None or location.latitude is None or location.longitude is None:
        raise GeoEasyAddressNotFoundError(
            f"No se encontró la dirección: {cleaned}"
        )
    return GeocodeResult(
        address=cleaned,
        display_name=str(location.address or cleaned),
        latitude=float(location.latitude),
        longitude=float(location.longitude),
    )


def _resolve_local_geojson_path(file_path: str | Path) -> Path:
    if not isinstance(file_path, (str, Path)):
        raise GeoEasyLocalPolygonError(
            "El polígono local debe recibir una ruta de archivo .geojson"
        )
    raw_path = Path(file_path)
    if raw_path.suffix.lower() != ".geojson":
        raise GeoEasyLocalPolygonError(
            "El archivo del polígono local debe tener extensión .geojson"
        )
    candidates = [raw_path] if raw_path.is_absolute() else [PROJECT_ROOT / raw_path, raw_path]
    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()
    raise GeoEasyLocalPolygonError(f"No se encontró el archivo GeoJSON: {file_path}")


def _normalize_geojson_position(position: Any) -> list[float]:
    if not isinstance(position, (list, tuple)) or len(position) < 2:
        raise GeoEasyLocalPolygonError(
            "Cada posición del polígono debe incluir longitud y latitud"
        )
    longitude, latitude = position[0], position[1]
    for value in (longitude, latitude):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise GeoEasyLocalPolygonError(
                "Las coordenadas del polígono deben ser números"
            )
        if not math.isfinite(float(value)):
            raise GeoEasyLocalPolygonError(
                "Las coordenadas del polígono deben ser finitas"
            )
    longitude = float(longitude)
    latitude = float(latitude)
    if not -180.0 <= longitude <= 180.0:
        raise GeoEasyLocalPolygonError(
            "La longitud del polígono debe estar entre -180 y 180"
        )
    if not -90.0 <= latitude <= 90.0:
        raise GeoEasyLocalPolygonError(
            "La latitud del polígono debe estar entre -90 y 90"
        )
    return [longitude, latitude]


def _normalize_geojson_ring(ring: Any) -> list[list[float]]:
    if not isinstance(ring, (list, tuple)) or len(ring) < 3:
        raise GeoEasyLocalPolygonError(
            "Cada anillo del polígono debe tener al menos 3 posiciones"
        )
    positions = [_normalize_geojson_position(position) for position in ring]
    if positions[0] != positions[-1]:
        positions.append(list(positions[0]))
    if len(positions) < 4:
        raise GeoEasyLocalPolygonError(
            "Cada anillo del polígono debe tener al menos 3 posiciones distintas"
        )
    return positions


def _normalize_geojson_polygon(coordinates: Any) -> list[list[list[float]]]:
    if not isinstance(coordinates, (list, tuple)) or not coordinates:
        raise GeoEasyLocalPolygonError(
            "El polígono debe contener al menos un anillo de coordenadas"
        )
    return [_normalize_geojson_ring(ring) for ring in coordinates]


def _extract_geojson_polygons(payload: Any) -> list[list[list[list[float]]]]:
    if not isinstance(payload, dict):
        raise GeoEasyLocalPolygonError("El archivo GeoJSON debe contener un objeto")
    geometry_type = payload.get("type")
    if geometry_type == "FeatureCollection":
        features = payload.get("features")
        if not isinstance(features, list) or not features:
            raise GeoEasyLocalPolygonError(
                "El FeatureCollection debe contener al menos una característica"
            )
        polygons: list[list[list[list[float]]]] = []
        for feature in features:
            if not isinstance(feature, dict):
                raise GeoEasyLocalPolygonError("Cada característica del GeoJSON debe ser un objeto")
            geometry = feature.get("geometry")
            if geometry is None:
                continue
            polygons.extend(_extract_geojson_polygons(geometry))
        if not polygons:
            raise GeoEasyLocalPolygonError("El GeoJSON no contiene ningún polígono")
        return polygons
    if geometry_type == "Feature":
        geometry = payload.get("geometry")
        if geometry is None:
            raise GeoEasyLocalPolygonError("La característica del GeoJSON no tiene geometría")
        return _extract_geojson_polygons(geometry)
    if geometry_type == "GeometryCollection":
        geometries = payload.get("geometries")
        if not isinstance(geometries, list) or not geometries:
            raise GeoEasyLocalPolygonError(
                "La colección de geometrías debe contener al menos una geometría"
            )
        polygons = []
        for geometry in geometries:
            polygons.extend(_extract_geojson_polygons(geometry))
        if not polygons:
            raise GeoEasyLocalPolygonError("El GeoJSON no contiene ningún polígono")
        return polygons
    if geometry_type == "Polygon":
        return [_normalize_geojson_polygon(payload.get("coordinates"))]
    if geometry_type == "MultiPolygon":
        coordinates = payload.get("coordinates")
        if not isinstance(coordinates, (list, tuple)) or not coordinates:
            raise GeoEasyLocalPolygonError(
                "El MultiPolygon debe contener al menos un polígono"
            )
        return [_normalize_geojson_polygon(polygon) for polygon in coordinates]
    raise GeoEasyLocalPolygonError(
        f"Tipo de geometría GeoJSON no soportado: {geometry_type!r}"
    )


def _normalize_geojson_payload(payload: Any) -> dict[str, Any]:
    polygons = _extract_geojson_polygons(payload)
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


def setLocalPolygon(file_path: str | Path) -> dict[str, Any]:
    """Carga un archivo .geojson local y crea un polígono EPSG:4326 para validar una zona."""
    path = _resolve_local_geojson_path(file_path)
    try:
        payload = json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise GeoEasyLocalPolygonError(
            f"El archivo {path.name} no contiene JSON válido"
        ) from exc
    except OSError as exc:
        raise GeoEasyLocalPolygonError(
            f"No fue posible leer el archivo {path.name}"
        ) from exc
    return _normalize_geojson_payload(payload)


def _geojson_property_name(properties: Any) -> str:
    if not isinstance(properties, dict):
        return ""
    for key, value in properties.items():
        if str(key).strip().lower() in {"name", "nombre", "title", "titulo"}:
            if isinstance(value, str) and value.strip():
                return value.strip()
    return ""


def _extract_geojson_name(payload: Any) -> str:
    if not isinstance(payload, dict):
        return ""
    if payload.get("type") == "FeatureCollection":
        features = payload.get("features")
        if isinstance(features, list):
            for feature in features:
                if isinstance(feature, dict):
                    name = _geojson_property_name(feature.get("properties"))
                    if name:
                        return name
        return ""
    if payload.get("type") == "Feature":
        return _geojson_property_name(payload.get("properties"))
    return _geojson_property_name(payload.get("properties"))


def _resolve_zone_name(payload: Any, filename: str, requested_name: str | None) -> str:
    name = (requested_name or "").strip()
    if not name:
        name = _extract_geojson_name(payload)
    if not name:
        name = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
    return (name or "Zona sin nombre")[:160]


def _point_on_segment(
    longitude: float,
    latitude: float,
    start: list[float],
    end: list[float],
) -> bool:
    start_x, start_y = start[0], start[1]
    end_x, end_y = end[0], end[1]
    cross = (longitude - start_x) * (end_y - start_y) - (latitude - start_y) * (
        end_x - start_x
    )
    if abs(cross) > 1e-12:
        return False
    dot = (longitude - start_x) * (longitude - end_x) + (latitude - start_y) * (
        latitude - end_y
    )
    return dot <= 1e-12


def _point_in_ring(longitude: float, latitude: float, ring: list[list[float]]) -> bool:
    if len(ring) < 4:
        return False
    inside = False
    previous = ring[-1]
    for current in ring:
        if _point_on_segment(longitude, latitude, previous, current):
            return True
        previous_y, current_y = previous[1], current[1]
        if (previous_y > latitude) != (current_y > latitude):
            intersection_x = (
                (current[0] - previous[0])
                * (latitude - previous_y)
                / (current_y - previous_y)
                + previous[0]
            )
            if longitude < intersection_x:
                inside = not inside
        previous = current
    return inside


def _point_in_polygon_coordinates(
    longitude: float,
    latitude: float,
    rings: Any,
) -> bool:
    if not isinstance(rings, (list, tuple)) or not rings:
        return False
    exterior = rings[0]
    if not isinstance(exterior, list) or not _point_in_ring(longitude, latitude, exterior):
        return False
    for hole in rings[1:]:
        if isinstance(hole, list) and _point_in_ring(longitude, latitude, hole):
            return False
    return True


def _point_in_geojson_polygon(
    longitude: float,
    latitude: float,
    polygon: dict[str, Any],
) -> bool:
    if not isinstance(polygon, dict):
        return False
    geometry_type = polygon.get("type")
    if geometry_type == "Polygon":
        return _point_in_polygon_coordinates(
            longitude,
            latitude,
            polygon.get("coordinates"),
        )
    if geometry_type == "MultiPolygon":
        coordinates = polygon.get("coordinates")
        return isinstance(coordinates, list) and any(
            _point_in_polygon_coordinates(longitude, latitude, rings)
            for rings in coordinates
        )
    return False


def point_in_local_polygon(
    polygon: dict[str, Any],
    latitude: float,
    longitude: float,
) -> bool:
    """Comprueba si una coordenada está dentro de un Polygon o MultiPolygon GeoJSON."""
    return _point_in_geojson_polygon(float(longitude), float(latitude), polygon)


def distance_meters(
    latitude_a: float,
    longitude_a: float,
    latitude_b: float,
    longitude_b: float,
) -> float:
    """Distancia geodésica aproximada (haversine) en metros."""
    earth_radius_m = 6_371_000.0
    lat_a = math.radians(float(latitude_a))
    lat_b = math.radians(float(latitude_b))
    delta_lat = lat_b - lat_a
    delta_lon = math.radians(float(longitude_b) - float(longitude_a))
    haversine = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat_a) * math.cos(lat_b) * math.sin(delta_lon / 2) ** 2
    )
    return 2 * earth_radius_m * math.asin(min(1.0, math.sqrt(haversine)))


def is_point_within_trust_circle(
    center_latitude: float,
    center_longitude: float,
    latitude: float,
    longitude: float,
    radius_m: float = DEFAULT_GEOFENCE_RADIUS_METERS,
) -> bool:
    """Comprueba si un punto está dentro del radio del círculo de confianza."""
    return distance_meters(
        center_latitude,
        center_longitude,
        latitude,
        longitude,
    ) <= max(0.0, float(radius_m))


def _store_geolocation_zone_geometry(db: Session, zone: GeolocationZone) -> None:
    try:
        bind = db.get_bind()
    except Exception as exc:
        raise GeoEasyGeofenceError(
            "No fue posible determinar la conexión de la base de datos"
        ) from exc
    if getattr(getattr(bind, "dialect", None), "name", None) != "postgresql":
        return
    try:
        db.execute(
            text(
                """
                UPDATE geolocationzone
                SET geom = ST_Multi(
                    ST_SetSRID(
                        ST_GeomFromGeoJSON(CAST(:geojson AS text)),
                        4326
                    )
                )
                WHERE id = :zone_id
                """
            ),
            {"geojson": json.dumps(zone.geojson), "zone_id": zone.id},
        )
    except Exception as exc:
        logger.exception("No fue posible almacenar la geometría de la zona %s", zone.id)
        raise GeoEasyGeofenceError(
            "No fue posible almacenar la geometría de la zona de geolocalización"
        ) from exc


def assign_geolocation_zone_to_users(
    db: Session,
    zone: GeolocationZone,
    *,
    assigned_at: datetime | None = None,
) -> list[UUID]:
    """Asigna una zona a los usuarios cuya ubicación de registro está dentro del polígono."""
    try:
        locations = db.execute(
            select(
                UserRegistrationLocation.user_id,
                UserRegistrationLocation.latitude,
                UserRegistrationLocation.longitude,
            )
        ).all()
    except Exception as exc:
        logger.exception(
            "No fue posible consultar las ubicaciones de registro para la zona %s",
            zone.id,
        )
        raise GeoEasyGeofenceError(
            "No fue posible consultar las ubicaciones de registro de usuarios"
        ) from exc
    matching_user_ids = [
        user_id
        for user_id, latitude, longitude in locations
        if latitude is not None
        and longitude is not None
        and _point_in_geojson_polygon(
            float(longitude),
            float(latitude),
            zone.geojson or {},
        )
    ]
    if not matching_user_ids:
        return []
    try:
        existing_ids = set(
            db.scalars(
                select(UserGeolocationZone.user_id).where(
                    UserGeolocationZone.zone_id == zone.id
                )
            ).all()
        )
    except Exception as exc:
        logger.exception("No fue posible consultar asignaciones de la zona %s", zone.id)
        raise GeoEasyGeofenceError(
            "No fue posible consultar las asignaciones de la zona"
        ) from exc
    moment = assigned_at or datetime.now(UTC)
    try:
        for user_id in matching_user_ids:
            if user_id not in existing_ids:
                db.add(
                    UserGeolocationZone(
                        user_id=user_id,
                        zone_id=zone.id,
                        assigned_at=moment,
                    )
                )
        db.flush()
    except Exception as exc:
        logger.exception("No fue posible asignar la zona %s a usuarios", zone.id)
        raise GeoEasyGeofenceError(
            "No fue posible asignar la zona a los usuarios registrados"
        ) from exc
    return matching_user_ids


def assign_geolocation_zones_for_user_location(
    db: Session,
    user_id: UUID,
    latitude: float,
    longitude: float,
    *,
    assigned_at: datetime | None = None,
) -> list[UUID]:
    """Asigna al usuario las zonas existentes que contienen su ubicación de registro."""
    try:
        zones = db.scalars(
            select(GeolocationZone).order_by(GeolocationZone.created_at.asc())
        ).all()
    except Exception as exc:
        logger.exception("No fue posible consultar zonas de geolocalización para %s", user_id)
        raise GeoEasyGeofenceError(
            "No fue posible consultar las zonas de geolocalización"
        ) from exc
    if not zones:
        return []
    try:
        existing_ids = set(
            db.scalars(
                select(UserGeolocationZone.zone_id).where(
                    UserGeolocationZone.user_id == user_id
                )
            ).all()
        )
    except Exception as exc:
        logger.exception("No fue posible consultar zonas asignadas a %s", user_id)
        raise GeoEasyGeofenceError(
            "No fue posible consultar las zonas asignadas al usuario"
        ) from exc
    moment = assigned_at or datetime.now(UTC)
    assigned_zone_ids: list[UUID] = []
    try:
        for zone in zones:
            if zone.id in existing_ids:
                continue
            if _point_in_geojson_polygon(
                float(longitude),
                float(latitude),
                zone.geojson or {},
            ):
                db.add(
                    UserGeolocationZone(
                        user_id=user_id,
                        zone_id=zone.id,
                        assigned_at=moment,
                    )
                )
                assigned_zone_ids.append(zone.id)
        if assigned_zone_ids:
            db.flush()
    except Exception as exc:
        logger.exception("No fue posible asignar zonas de geolocalización a %s", user_id)
        raise GeoEasyGeofenceError(
            "No fue posible asignar las zonas de geolocalización al usuario"
        ) from exc
    return assigned_zone_ids


def create_geolocation_zone(
    db: Session,
    geojson_payload: Any,
    *,
    filename: str,
    name: str | None = None,
    created_by_id: UUID | None = None,
) -> tuple[GeolocationZone, list[UUID]]:
    """Crea una zona de geolocalización a partir de un GeoJSON y la asigna a usuarios."""
    polygon = _normalize_geojson_payload(geojson_payload)
    safe_filename = Path(filename or "").name.strip()
    if not safe_filename or not safe_filename.lower().endswith(".geojson"):
        raise GeoEasyLocalPolygonError("El archivo debe ser un .geojson")
    if len(safe_filename) > 255:
        raise GeoEasyLocalPolygonError("El nombre del archivo no puede superar 255 caracteres")
    now = datetime.now(UTC)
    zone = GeolocationZone(
        id=uuid4(),
        name=_resolve_zone_name(geojson_payload, safe_filename, name),
        filename=safe_filename,
        geometry_type=str(polygon["type"]),
        geojson=polygon,
        created_by_id=created_by_id,
        created_at=now,
        updated_at=now,
    )
    try:
        db.add(zone)
        db.flush()
    except Exception as exc:
        logger.exception("No fue posible crear la zona de geolocalización")
        raise GeoEasyGeofenceError(
            "No fue posible crear la zona de geolocalización"
        ) from exc
    _store_geolocation_zone_geometry(db, zone)
    assigned_user_ids = assign_geolocation_zone_to_users(db, zone, assigned_at=now)
    return zone, assigned_user_ids


def list_geolocation_zones(db: Session) -> list[GeolocationZone]:
    try:
        return list(
            db.scalars(
                select(GeolocationZone).order_by(
                    GeolocationZone.created_at.desc(),
                    GeolocationZone.name.asc(),
                )
            ).all()
        )
    except Exception as exc:
        logger.exception("No fue posible consultar las zonas de geolocalización")
        raise GeoEasyGeofenceError(
            "No fue posible consultar las zonas de geolocalización"
        ) from exc


def get_geolocation_zone(db: Session, zone_id: UUID) -> GeolocationZone:
    try:
        zone = db.get(GeolocationZone, zone_id)
    except Exception as exc:
        logger.exception("No fue posible consultar la zona de geolocalización %s", zone_id)
        raise GeoEasyGeofenceError(
            "No fue posible consultar la zona de geolocalización"
        ) from exc
    if zone is None:
        raise GeoEasyZoneNotFoundError("La zona de geolocalización no existe")
    return zone


def get_user_geolocation_zones(db: Session, user_id: UUID) -> list[GeolocationZone]:
    try:
        return list(
            db.scalars(
                select(GeolocationZone)
                .join(
                    UserGeolocationZone,
                    UserGeolocationZone.zone_id == GeolocationZone.id,
                )
                .where(UserGeolocationZone.user_id == user_id)
                .order_by(GeolocationZone.created_at.desc())
            ).all()
        )
    except Exception as exc:
        logger.exception("No fue posible consultar las zonas asignadas a %s", user_id)
        raise GeoEasyGeofenceError(
            "No fue posible consultar las zonas asignadas al usuario"
        ) from exc


def get_geolocation_zone_users(
    db: Session,
    zone_ids: list[UUID],
) -> dict[UUID, list[GeolocationZoneUser]]:
    if not zone_ids:
        return {}
    try:
        rows = db.execute(
            select(
                UserGeolocationZone.zone_id,
                AppUser.id,
                AppUser.name,
                AppUser.email,
                AppUser.role,
                UserRegistrationLocation.latitude,
                UserRegistrationLocation.longitude,
            )
            .join(AppUser, AppUser.id == UserGeolocationZone.user_id)
            .outerjoin(
                UserRegistrationLocation,
                UserRegistrationLocation.user_id == AppUser.id,
            )
            .where(UserGeolocationZone.zone_id.in_(zone_ids))
            .order_by(AppUser.name.asc())
        ).all()
    except Exception as exc:
        logger.exception("No fue posible consultar usuarios asignados a zonas")
        raise GeoEasyGeofenceError(
            "No fue posible consultar los usuarios asignados a las zonas"
        ) from exc
    result: dict[UUID, list[GeolocationZoneUser]] = {zone_id: [] for zone_id in zone_ids}
    for zone_id, user_id, name, email, role, latitude, longitude in rows:
        result.setdefault(zone_id, []).append(
            GeolocationZoneUser(
                id=user_id,
                name=name,
                email=email,
                role=normalize_role(role),
                latitude=float(latitude) if latitude is not None else None,
                longitude=float(longitude) if longitude is not None else None,
            )
        )
    return result


def create_circular_polygon(
    db: Session,
    latitude: float,
    longitude: float,
    radius_m: float = DEFAULT_GEOFENCE_RADIUS_METERS,
) -> dict[str, Any]:
    """Genera un polígono circular (EPSG:4326) usando PostGIS ST_Buffer."""
    try:
        raw = db.execute(
            text(
                """
                SELECT ST_AsGeoJSON(
                    ST_Buffer(
                        ST_SetSRID(
                            ST_MakePoint(
                                CAST(:longitude AS double precision),
                                CAST(:latitude AS double precision)
                            ),
                            4326
                        )::geography,
                        CAST(:radius_m AS double precision)
                    )::geometry
                ) AS polygon
                """
            ),
            {"longitude": longitude, "latitude": latitude, "radius_m": radius_m},
        ).scalar_one()
    except GeoEasyError:
        raise
    except Exception as exc:
        logger.exception("No fue posible crear la geocerca con PostGIS")
        raise GeoEasyGeofenceError(
            "No fue posible crear la geocerca en PostGIS"
        ) from exc
    if not raw:
        raise GeoEasyGeofenceError("PostGIS no devolvió el polígono de la geocerca")
    try:
        polygon = json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("El polígono de la geocerca no es válido") from exc
    if not isinstance(polygon, dict) or polygon.get("type") != "Polygon":
        raise GeoEasyGeofenceError("PostGIS no generó un polígono válido")
    return polygon


def store_shipment_geofence(
    db: Session,
    shipment_id: UUID,
    latitude: float,
    longitude: float,
    radius_m: float = DEFAULT_GEOFENCE_RADIUS_METERS,
) -> dict[str, Any]:
    """Calcula con ST_Buffer y almacena la geocerca en la columna del envío."""
    try:
        raw = db.execute(
            text(
                """
                UPDATE shipments
                SET delivery_geofence = ST_Buffer(
                    ST_SetSRID(
                        ST_MakePoint(
                            CAST(:longitude AS double precision),
                            CAST(:latitude AS double precision)
                        ),
                        4326
                    )::geography,
                    CAST(:radius_m AS double precision)
                )::geometry
                WHERE id = :shipment_id
                RETURNING ST_AsGeoJSON(delivery_geofence) AS polygon
                """
            ),
            {
                "shipment_id": shipment_id,
                "longitude": longitude,
                "latitude": latitude,
                "radius_m": radius_m,
            },
        ).first()
    except GeoEasyError:
        raise
    except Exception as exc:
        logger.exception("No fue posible almacenar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError(
            "No fue posible almacenar la geocerca del envío"
        ) from exc
    if raw is None:
        raise GeoEasyGeofenceError("El envío no existe para asociar la geocerca")
    try:
        polygon = json.loads(raw[0])
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("El polígono almacenado no es válido") from exc
    return polygon


def get_shipment_geofence(db: Session, shipment_id: UUID) -> dict[str, Any] | None:
    try:
        raw = db.execute(
            text(
                """
                SELECT ST_AsGeoJSON(delivery_geofence)
                FROM shipments
                WHERE id = :shipment_id
                  AND delivery_geofence IS NOT NULL
                """
            ),
            {"shipment_id": shipment_id},
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible leer la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible consultar la geocerca del envío") from exc
    if not raw:
        return None
    try:
        return json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("La geocerca almacenada no es válida") from exc


def has_shipment_geofence(db: Session, shipment_id: UUID) -> bool:
    try:
        value = db.execute(
            text(
                """
                SELECT delivery_geofence IS NOT NULL
                FROM shipments
                WHERE id = :shipment_id
                """
            ),
            {"shipment_id": shipment_id},
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible verificar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible consultar la geocerca del envío") from exc
    return bool(value)


def point_in_shipment_geofence(
    db: Session,
    shipment_id: UUID,
    latitude: float,
    longitude: float,
) -> bool | None:
    """Valida con ST_Contains directamente en SQL si el punto está dentro de la geocerca."""
    try:
        value = db.execute(
            text(
                """
                SELECT ST_Contains(
                    delivery_geofence,
                    ST_SetSRID(
                        ST_MakePoint(
                            CAST(:longitude AS double precision),
                            CAST(:latitude AS double precision)
                        ),
                        4326
                    )
                )
                FROM shipments
                WHERE id = :shipment_id
                  AND delivery_geofence IS NOT NULL
                """
            ),
            {
                "shipment_id": shipment_id,
                "latitude": latitude,
                "longitude": longitude,
            },
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible validar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible validar la ubicación con PostGIS") from exc
    if value is None:
        return None
    return bool(value)


def find_shipments_containing_point(
    db: Session,
    latitude: float,
    longitude: float,
    *,
    limit: int = 50,
) -> list[UUID]:
    """Busca geocercas que contienen un punto usando ST_Contains (índice GIST)."""
    try:
        rows = db.execute(
            text(
                """
                SELECT id
                FROM shipments
                WHERE delivery_geofence IS NOT NULL
                  AND ST_Contains(
                      delivery_geofence,
                      ST_SetSRID(
                          ST_MakePoint(
                              CAST(:longitude AS double precision),
                              CAST(:latitude AS double precision)
                          ),
                          4326
                      )
                  )
                ORDER BY created_at DESC
                LIMIT :limit
                """
            ),
            {
                "longitude": longitude,
                "latitude": latitude,
                "limit": max(1, min(int(limit), 200)),
            },
        ).scalars().all()
    except Exception as exc:
        logger.exception("No fue posible consultar las geocercas con PostGIS")
        raise GeoEasyGeofenceError("No fue posible consultar las geocercas") from exc
    return list(rows)
