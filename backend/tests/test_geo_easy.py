from __future__ import annotations

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from geopy.exc import GeocoderUnavailable

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.geo import service
from app.main import app


class FakeResult:
    def __init__(self, *, scalar=None, row=None, rows=None):
        self._scalar = scalar
        self._row = row
        self._rows = rows or []

    def scalar_one(self):
        return self._scalar

    def scalar_one_or_none(self):
        return self._scalar

    def first(self):
        return self._row

    def scalars(self):
        return self

    def all(self):
        return self._rows


class FakeSession:
    def __init__(self, results):
        self.results = list(results)
        self.calls = []

    def execute(self, statement, params=None):
        self.calls.append((str(statement), params or {}))
        return self.results.pop(0)


POLYGON = {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]}


class GeoEasyServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        patcher = patch("app.geo.service._wait_for_nominatim_slot")
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_geocode_address_uses_nominatim(self) -> None:
        location = SimpleNamespace(
            latitude=6.250312,
            longitude=-75.565123,
            address="KR 50C # 63 - 27, Prado Centro, Medellín, Antioquia, Colombia",
        )
        with patch("app.geo.service._nominatim_geocode", return_value=location) as mocked:
            result = service.geocode_address("  KR 50C # 63 - 27, Prado Centro  ")
        mocked.assert_called_once_with("KR 50C # 63 - 27, Prado Centro")
        self.assertEqual(6.250312, result.latitude)
        self.assertEqual(-75.565123, result.longitude)
        self.assertIn("Prado Centro", result.display_name)

    def test_geocode_address_not_found(self) -> None:
        with patch("app.geo.service._nominatim_geocode", return_value=None):
            with self.assertRaises(service.GeoEasyAddressNotFoundError) as context:
                service.geocode_address("Dirección inexistente")
        self.assertEqual(422, context.exception.status_code)

    def test_geocode_address_handles_nominatim_outage(self) -> None:
        with patch(
            "app.geo.service._nominatim_geocode",
            side_effect=GeocoderUnavailable("sin red"),
        ):
            with self.assertRaises(service.GeoEasyServiceError) as context:
                service.geocode_address("Calle 1 # 2-3, Bogotá")
        self.assertEqual(502, context.exception.status_code)

    def test_set_local_polygon_loads_puente_nacional_geojson(self) -> None:
        polygon = service.setLocalPolygon("PuenteNacional.geojson")
        self.assertEqual("Polygon", polygon["type"])
        self.assertEqual(1, len(polygon["coordinates"]))
        ring = polygon["coordinates"][0]
        self.assertEqual(945, len(ring))
        self.assertEqual(ring[0], ring[-1])
        self.assertEqual([-73.745525, 5.870033], ring[0])
        longitudes = [position[0] for position in ring]
        latitudes = [position[1] for position in ring]
        self.assertAlmostEqual(-73.775451, min(longitudes), places=6)
        self.assertAlmostEqual(-73.599907, max(longitudes), places=6)
        self.assertAlmostEqual(5.712003, min(latitudes), places=6)
        self.assertAlmostEqual(5.929421, max(latitudes), places=6)

    def test_set_local_polygon_normalizes_unclosed_ring_and_multipolygon(self) -> None:
        payload = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "properties": {"name": "Zona A"},
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [[[0, 0], [1, 0], [1, 1]]],
                    },
                },
                {
                    "type": "Feature",
                    "properties": {"name": "Zona B"},
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [[[2, 2], [3, 2], [3, 3], [2, 2]]],
                    },
                },
            ],
        }
        with TemporaryDirectory() as directory:
            path = Path(directory) / "zonas.geojson"
            path.write_text(json.dumps(payload), encoding="utf-8")
            polygon = service.setLocalPolygon(path)
        self.assertEqual("MultiPolygon", polygon["type"])
        self.assertEqual(2, len(polygon["coordinates"]))
        first_ring = polygon["coordinates"][0][0]
        self.assertEqual([[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 0.0]], first_ring)

    def test_set_local_polygon_rejects_invalid_file_and_geometry(self) -> None:
        with self.assertRaises(service.GeoEasyLocalPolygonError) as missing:
            service.setLocalPolygon("NoExiste.geojson")
        self.assertEqual(422, missing.exception.status_code)
        with self.assertRaises(service.GeoEasyLocalPolygonError):
            service.setLocalPolygon("PuenteNacional.txt")
        with TemporaryDirectory() as directory:
            invalid_json = Path(directory) / "invalido.geojson"
            invalid_json.write_text("{no-json", encoding="utf-8")
            with self.assertRaises(service.GeoEasyLocalPolygonError):
                service.setLocalPolygon(invalid_json)
            point = Path(directory) / "punto.geojson"
            point.write_text(
                json.dumps({"type": "Point", "coordinates": [0, 0]}),
                encoding="utf-8",
            )
            with self.assertRaises(service.GeoEasyLocalPolygonError):
                service.setLocalPolygon(point)
            out_of_range = Path(directory) / "fuera.geojson"
            out_of_range.write_text(
                json.dumps(
                    {
                        "type": "Polygon",
                        "coordinates": [[[0, 0], [181, 0], [0, 1], [0, 0]]],
                    }
                ),
                encoding="utf-8",
            )
            with self.assertRaises(service.GeoEasyLocalPolygonError):
                service.setLocalPolygon(out_of_range)

    def test_create_circular_polygon_uses_st_buffer(self) -> None:
        db = FakeSession([FakeResult(scalar=json.dumps(POLYGON))])
        polygon = service.create_circular_polygon(db, 6.25, -75.56, 200)
        self.assertEqual("Polygon", polygon["type"])
        sql, params = db.calls[0]
        self.assertIn("ST_Buffer", sql)
        self.assertIn("::geography", sql)
        self.assertEqual(6.25, params["latitude"])
        self.assertEqual(-75.56, params["longitude"])
        self.assertEqual(200, params["radius_m"])

    def test_store_geofence_updates_shipment_polygon(self) -> None:
        shipment_id = uuid4()
        db = FakeSession([FakeResult(row=(json.dumps(POLYGON),))])
        polygon = service.store_shipment_geofence(db, shipment_id, 6.25, -75.56, 150)
        self.assertEqual("Polygon", polygon["type"])
        sql, params = db.calls[0]
        self.assertIn("UPDATE shipments", sql)
        self.assertIn("ST_Buffer", sql)
        self.assertEqual(shipment_id, params["shipment_id"])
        self.assertEqual(150, params["radius_m"])

    def test_point_in_shipment_geofence_uses_st_contains(self) -> None:
        shipment_id = uuid4()
        db = FakeSession([FakeResult(scalar=True)])
        self.assertTrue(service.point_in_shipment_geofence(db, shipment_id, 6.25, -75.56))
        sql, params = db.calls[0]
        self.assertIn("ST_Contains", sql)
        self.assertEqual(shipment_id, params["shipment_id"])
        self.assertEqual(6.25, params["latitude"])
        self.assertEqual(-75.56, params["longitude"])

        empty_db = FakeSession([FakeResult(scalar=None)])
        self.assertIsNone(service.point_in_shipment_geofence(empty_db, shipment_id, 6.25, -75.56))

    def test_find_shipments_containing_point_queries_geofence_column(self) -> None:
        first_id, second_id = uuid4(), uuid4()
        db = FakeSession([FakeResult(rows=[first_id, second_id])])
        found = service.find_shipments_containing_point(db, 6.25, -75.56)
        self.assertEqual([first_id, second_id], found)
        sql, _ = db.calls[0]
        self.assertIn("ST_Contains(", sql)
        self.assertIn("delivery_geofence", sql)
        self.assertIn("ORDER BY created_at DESC", sql)

    def test_has_and_get_shipment_geofence(self) -> None:
        shipment_id = uuid4()
        has_db = FakeSession([FakeResult(scalar=True)])
        self.assertTrue(service.has_shipment_geofence(has_db, shipment_id))
        get_db = FakeSession([FakeResult(scalar=json.dumps(POLYGON))])
        self.assertEqual("Polygon", service.get_shipment_geofence(get_db, shipment_id)["type"])
        missing_db = FakeSession([FakeResult(scalar=None)])
        self.assertIsNone(service.get_shipment_geofence(missing_db, shipment_id))


class GeoEasyEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.user = AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000011",
            email="geo@example.com",
            name="Geo User",
            role="remitente",
        )
        self.db = FakeSession([])
        app.dependency_overrides[get_current_user] = lambda: self.user
        app.dependency_overrides[get_db] = self._override_db
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        original = settings.validate_delivery_location
        self.addCleanup(setattr, settings, "validate_delivery_location", original)

    def _override_db(self):
        yield self.db

    def test_config_reflects_validate_delivery_location(self) -> None:
        settings.validate_delivery_location = True
        response = self.client.get("/api/v1/geo/config")
        self.assertEqual(200, response.status_code, response.text)
        self.assertTrue(response.json()["validate_delivery_location"])
        self.assertGreater(response.json()["radius_m"], 0)

    def test_geocode_endpoint(self) -> None:
        with patch(
            "app.geo.service.geocode_address",
            return_value=service.GeocodeResult(
                address="KR 50C # 63 - 27, Prado Centro",
                display_name="KR 50C # 63 - 27, Medellín, Antioquia, Colombia",
                latitude=6.250312,
                longitude=-75.565123,
            ),
        ):
            response = self.client.post(
                "/api/v1/geo/geocode",
                json={"address": "KR 50C # 63 - 27, Prado Centro"},
            )
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual(6.250312, response.json()["latitude"])
        self.assertEqual(-75.565123, response.json()["longitude"])

    def test_geofence_endpoint_returns_polygon(self) -> None:
        with patch(
            "app.geo.service.create_circular_polygon",
            return_value=POLYGON,
        ) as mocked:
            response = self.client.post(
                "/api/v1/geo/geofence",
                json={"latitude": 6.250312, "longitude": -75.565123, "radius_m": 200},
            )
        self.assertEqual(200, response.status_code, response.text)
        mocked.assert_called_once()
        body = response.json()
        self.assertEqual("Polygon", body["polygon"]["type"])
        self.assertEqual(200, body["radius_m"])


if __name__ == "__main__":
    unittest.main()
