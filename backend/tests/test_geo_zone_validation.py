from __future__ import annotations

import json
import unittest
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.geo import service as geo_service
from app.geo.models import GeolocationZone
from app.main import app

GEOJSON_PATH = Path(__file__).resolve().parents[2] / "PuenteNacional.geojson"
RECEPTOR_ID = "11111111-1111-4111-8111-111111111111"


class GeoZoneValidationEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        GeolocationZone.__table__.create(self.engine)
        self.addCleanup(self.engine.dispose)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(UTC)
        payload = json.loads(GEOJSON_PATH.read_text(encoding="utf-8"))
        with self.Session() as db:
            db.add(
                GeolocationZone(
                    id=uuid4(),
                    name="Zona Puente Nacional",
                    filename="PuenteNacional.geojson",
                    department="Santander",
                    city="Puente Nacional",
                    geometry_type="Polygon",
                    geojson=geo_service._normalize_geojson_payload(payload),
                    created_by_id=None,
                    created_at=now,
                    updated_at=now,
                )
            )
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=RECEPTOR_ID,
            email="receptor@zones.test",
            name="Receptor Zonas",
            role="receptor",
            is_admin=False,
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _geocoded(self, latitude: float, longitude: float):
        return SimpleNamespace(
            latitude=latitude,
            longitude=longitude,
            address="Dirección de prueba",
            display_name="Dirección de prueba, Colombia",
        )

    def test_address_inside_department_and_city_zone(self) -> None:
        with patch(
            "app.geo.service.geocode_address",
            return_value=self._geocoded(5.8733, -73.7406),
        ):
            response = self.client.post(
                "/api/v1/geo/validate-zone",
                json={
                    "address": "Calle 1 # 2-3, Puente Nacional, Santander",
                    "department": "Santander",
                    "city": "Puente Nacional",
                },
            )
        self.assertEqual(200, response.status_code, response.text)
        self.assertTrue(response.json()["inside"])
        self.assertIn("Zona Puente Nacional", response.json()["zone_names"])

    def test_address_outside_zone_or_different_department_city(self) -> None:
        with patch(
            "app.geo.service.geocode_address",
            return_value=self._geocoded(4.711, -74.0721),
        ):
            outside = self.client.post(
                "/api/v1/geo/validate-zone",
                json={
                    "address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    "department": "Cundinamarca",
                    "city": "Bogotá D.C.",
                },
            )
        self.assertEqual(200, outside.status_code, outside.text)
        self.assertFalse(outside.json()["inside"])

        with patch(
            "app.geo.service.geocode_address",
            return_value=self._geocoded(5.8733, -73.7406),
        ):
            wrong_department = self.client.post(
                "/api/v1/geo/validate-zone",
                json={
                    "address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    "department": "Cundinamarca",
                    "city": "Bogotá D.C.",
                },
            )
        self.assertEqual(200, wrong_department.status_code, wrong_department.text)
        self.assertFalse(wrong_department.json()["inside"])

    def test_invalid_department_or_geocode_failure(self) -> None:
        invalid_department = self.client.post(
            "/api/v1/geo/validate-zone",
            json={
                "address": "Calle 1 # 2-3, Puente Nacional, Santander",
                "department": "Departamento inventado",
                "city": "Puente Nacional",
            },
        )
        self.assertEqual(422, invalid_department.status_code)

        with patch(
            "app.geo.service.geocode_address",
            side_effect=geo_service.GeoEasyAddressNotFoundError("sin resultados"),
        ):
            not_found = self.client.post(
                "/api/v1/geo/validate-zone",
                json={
                    "address": "Dirección inexistente en la zona",
                    "department": "Santander",
                    "city": "Puente Nacional",
                },
            )
        self.assertEqual(422, not_found.status_code)


if __name__ == "__main__":
    unittest.main()
