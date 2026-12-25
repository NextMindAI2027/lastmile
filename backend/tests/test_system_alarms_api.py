from __future__ import annotations

import unittest
from datetime import UTC, datetime, timedelta
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.alarms.models import SystemAlarm
from app.alarms.schemas import (
    AlarmGeofenceDiagnosticOut,
    GeofenceDiagnosticFenceOut,
    GeofenceDiagnosticLocationOut,
)
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app

ADMIN = AuthenticatedUser(
    id=str(uuid4()),
    email="admin@example.com",
    name="Admin",
    role="administrador",
    is_admin=True,
    usage_type="empresarial",
)
USER = AuthenticatedUser(
    id=str(uuid4()),
    email="user@example.com",
    name="Usuario",
    role="remitente",
    is_admin=False,
    usage_type="personal",
)


class AdminSystemAlarmsEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (AppUser.__table__, SystemAlarm.__table__):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(UTC)
        self.shipment_id = uuid4()
        self.older_alarm_id = uuid4()
        self.geofence_alarm_id = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    SystemAlarm(
                        id=self.older_alarm_id,
                        priority="Media",
                        alarm_type="other_older",
                        title="Alarma anterior",
                        description="Anterior",
                        details={},
                        created_at=now - timedelta(minutes=5),
                    ),
                    SystemAlarm(
                        id=self.geofence_alarm_id,
                        priority="Urgente",
                        alarm_type="delivery_outside_geofence",
                        title="Entrega fuera de geocerca",
                        description=(
                            "La ubicación de entrega no está dentro de la geocerca del envío."
                        ),
                        shipment_id=self.shipment_id,
                        details={"latitude": 4.65, "longitude": -74.05},
                        created_at=now,
                    ),
                ]
            )
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_admin_lists_alarms_newest_first_with_shipment_code(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: ADMIN
        response = self.client.get("/api/v1/admin/support/alarms")
        self.assertEqual(200, response.status_code, response.text)
        data = response.json()
        self.assertEqual(2, len(data))
        self.assertEqual("Urgente", data[0]["priority"])
        self.assertEqual("delivery_outside_geofence", data[0]["alarm_type"])
        self.assertEqual(str(self.shipment_id).split("-", 1)[0].upper(), data[0]["shipment_code"])
        self.assertEqual({"latitude": 4.65, "longitude": -74.05}, data[0]["details"])
        self.assertEqual("Alarma anterior", data[1]["title"])

    def test_non_admin_cannot_list_alarms(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: USER
        response = self.client.get("/api/v1/admin/support/alarms")
        self.assertEqual(403, response.status_code, response.text)

    def test_admin_gets_geofence_diagnostic_for_geofence_alarm(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: ADMIN
        diagnostic = AlarmGeofenceDiagnosticOut(
            alarm_id=str(self.geofence_alarm_id),
            alarm_type="delivery_outside_geofence",
            alarm_created_at=datetime.now(UTC),
            shipment_id=str(self.shipment_id),
            shipment_code=str(self.shipment_id).split("-", 1)[0].upper(),
            shipment_status="EN_TRANSITO",
            actor_name="Leonardo Destinatario",
            delivery_address="KR 50C # 63 - 19, Medellín, Antioquia",
            captured_location=GeofenceDiagnosticLocationOut(
                latitude=5.8797197,
                longitude=-73.6809372,
                accuracy_m=20.687,
                address="Calle 8, Puente Nacional, Vélez, Santander, Colombia",
            ),
            geofence=GeofenceDiagnosticFenceOut(
                center_latitude=6.2697324,
                center_longitude=-75.6025597,
                radius_m=200.0,
                reference_address="Carrera 86, El Pesebre, Medellín, Antioquia",
                distance_km=216.85,
                distance_m=216850.0,
                inside=False,
            ),
            conclusion="La ubicación GPS recibida está fuera del radio de 200 m.",
        )
        with patch(
            "app.support.router.build_geofence_alarm_diagnostic",
            return_value=diagnostic,
        ) as builder:
            response = self.client.get(
                f"/api/v1/admin/support/alarms/{self.geofence_alarm_id}/geofence-diagnostic"
            )
        self.assertEqual(200, response.status_code, response.text)
        data = response.json()
        self.assertEqual(diagnostic.alarm_id, data["alarm_id"])
        self.assertEqual("EN_TRANSITO", data["shipment_status"])
        self.assertEqual(216.85, data["geofence"]["distance_km"])
        self.assertFalse(data["geofence"]["inside"])
        self.assertEqual(
            "Calle 8, Puente Nacional, Vélez, Santander, Colombia",
            data["captured_location"]["address"],
        )
        builder.assert_called_once()

    def test_geofence_diagnostic_rejects_non_geofence_alarm(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: ADMIN
        response = self.client.get(
            f"/api/v1/admin/support/alarms/{self.older_alarm_id}/geofence-diagnostic"
        )
        self.assertEqual(422, response.status_code, response.text)
        self.assertIn("alarmas de validación de geocerca", response.json()["detail"])

    def test_geofence_diagnostic_returns_not_found_for_unknown_alarm(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: ADMIN
        response = self.client.get(
            f"/api/v1/admin/support/alarms/{uuid4()}/geofence-diagnostic"
        )
        self.assertEqual(404, response.status_code, response.text)

    def test_non_admin_cannot_get_geofence_diagnostic(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: USER
        response = self.client.get(
            f"/api/v1/admin/support/alarms/{self.geofence_alarm_id}/geofence-diagnostic"
        )
        self.assertEqual(403, response.status_code, response.text)


if __name__ == "__main__":
    unittest.main()
