from __future__ import annotations

import json
import logging
import math
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from geopy.exc import (
    GeocoderAuthenticationFailure,
    GeocoderQuotaExceeded,
    GeocoderServiceError,
    GeocoderTimedOut,
    GeocoderUnavailable,
)
from geopy.geocoders import Nominatim
from sqlalchemy import text
from sqlalchemy.orm import Session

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


@dataclass(frozen=True, slots=True)
class GeocodeResult:
    address: str
    display_name: str
    latitude: float
    longitude: float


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
    polygons = _extract_geojson_polygons(payload)
    if len(polygons) == 1:
        return {"type": "Polygon", "coordinates": polygons[0]}
    return {"type": "MultiPolygon", "coordinates": polygons}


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
