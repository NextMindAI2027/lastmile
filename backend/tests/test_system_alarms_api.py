from __future__ import annotations

import unittest
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.alarms.models import SystemAlarm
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
        with self.Session() as db:
            db.add_all(
                [
                    SystemAlarm(
                        id=uuid4(),
                        priority="Media",
                        alarm_type="other_older",
                        title="Alarma anterior",
                        description="Anterior",
                        details={},
                        created_at=now - timedelta(minutes=5),
                    ),
                    SystemAlarm(
                        id=uuid4(),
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


if __name__ == "__main__":
    unittest.main()
