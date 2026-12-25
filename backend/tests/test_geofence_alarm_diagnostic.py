from __future__ import annotations

import unittest
from datetime import UTC, datetime
from uuid import uuid4

from app.alarms.diagnostic import (
    ShipmentGeofenceSnapshot,
    compute_alarm_geofence_diagnostic,
    haversine_km,
)
from app.alarms.models import SystemAlarm
from app.geo.service import GeocodeResult, GeoEasyServiceError


def fake_reverse(latitude: float, longitude: float) -> GeocodeResult:
    if latitude > 6.0:
        display = "Carrera 86, El Pesebre, Medellín, Antioquia, Colombia"
    else:
        display = "Calle 8, Puente Nacional, Vélez, Santander, Colombia"
    return GeocodeResult(
        address=f"{latitude:.6f}, {longitude:.6f}",
        display_name=display,
        latitude=latitude,
        longitude=longitude,
    )


def failing_reverse(latitude: float, longitude: float) -> GeocodeResult:
    raise GeoEasyServiceError("Nominatim no disponible")


class GeofenceAlarmDiagnosticTests(unittest.TestCase):
    def setUp(self) -> None:
        self.shipment_id = uuid4()
        self.alarm = SystemAlarm(
            id=uuid4(),
            priority="Urgente",
            alarm_type="delivery_outside_geofence",
            title="Entrega fuera de geocerca",
            description="La ubicación de entrega no está dentro de la geocerca del envío.",
            shipment_id=self.shipment_id,
            details={
                "latitude": 5.8797197,
                "longitude": -73.6809372,
                "accuracy_m": 20.687,
                "actor_name": "Leonardo Destinatario",
                "address": None,
                "reason": "",
            },
            created_at=datetime(2026, 12, 25, 22, 17, 4, tzinfo=UTC),
        )
        self.snapshot = ShipmentGeofenceSnapshot(
            shipment_status="EN_TRANSITO",
            delivery_address="KR 50C # 63 - 19, Medellín, Antioquia",
            center_latitude=6.269732400703207,
            center_longitude=-75.60255969970541,
            inside=False,
        )

    def test_computes_delivery_address_location_reference_and_distance(self) -> None:
        result = compute_alarm_geofence_diagnostic(
            self.alarm,
            self.snapshot,
            reverse_geocoder=fake_reverse,
        )
        self.assertEqual(str(self.shipment_id).split("-", 1)[0].upper(), result.shipment_code)
        self.assertEqual("EN_TRANSITO", result.shipment_status)
        self.assertEqual(
            "KR 50C # 63 - 19, Medellín, Antioquia",
            result.delivery_address,
        )
        self.assertEqual("Leonardo Destinatario", result.actor_name)
        self.assertIsNotNone(result.captured_location)
        self.assertEqual(5.8797197, result.captured_location.latitude)
        self.assertEqual(
            "Calle 8, Puente Nacional, Vélez, Santander, Colombia",
            result.captured_location.address,
        )
        self.assertEqual(20.687, result.captured_location.accuracy_m)
        self.assertEqual(
            "Carrera 86, El Pesebre, Medellín, Antioquia, Colombia",
            result.geofence.reference_address,
        )
        self.assertEqual(200.0, result.geofence.radius_m)
        self.assertFalse(result.geofence.inside)
        self.assertAlmostEqual(216.85, result.geofence.distance_km, places=2)
        self.assertAlmostEqual(216850.0, result.geofence.distance_m, places=0)
        self.assertIn("Puente Nacional", result.conclusion)
        self.assertIn("216.85 km", result.conclusion)
        self.assertIn("Medellín", result.conclusion)

    def test_handles_missing_gps_without_reverse_geocoding_location(self) -> None:
        self.alarm.details = {}
        result = compute_alarm_geofence_diagnostic(
            self.alarm,
            self.snapshot,
            reverse_geocoder=fake_reverse,
        )
        self.assertIsNone(result.captured_location)
        self.assertIsNone(result.geofence.distance_km)
        self.assertIn("No se recibió ubicación GPS", result.conclusion)

    def test_keeps_coordinates_when_reverse_geocoding_fails(self) -> None:
        result = compute_alarm_geofence_diagnostic(
            self.alarm,
            self.snapshot,
            reverse_geocoder=failing_reverse,
        )
        self.assertIsNotNone(result.captured_location)
        self.assertIsNone(result.captured_location.address)
        self.assertIsNone(result.geofence.reference_address)
        self.assertIn("5.879720, -73.680937", result.conclusion)

    def test_haversine_distance(self) -> None:
        distance = haversine_km(6.2697324, -75.6025597, 5.8797197, -73.6809372)
        self.assertAlmostEqual(216.85, distance, places=2)


if __name__ == "__main__":
    unittest.main()
