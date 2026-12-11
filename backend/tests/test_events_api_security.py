import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.auth.schemas import AuthenticatedUser
from app.db.session import get_db
from app.main import app

ADMIN = AuthenticatedUser(
    id="actor-test-admin",
    email="admin@test.local",
    name="Admin Test",
    role="administrador",
    is_admin=True,
)
REGULAR_USER = AuthenticatedUser(
    id="actor-test-user",
    email="user@test.local",
    name="Usuario Test",
    role="remitente",
    is_admin=False,
)
VALID_EVENT = {
    "aggregate_type": "user",
    "aggregate_id": "events-security-test",
    "event_type": "UserAuthenticated",
    "payload": {},
}


class EventsApiSecurityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        app.dependency_overrides[get_db] = lambda: None
        self.addCleanup(app.dependency_overrides.clear)

        # Los tests no deben escribir en el archivo de auditoría.
        for target in (
            "app.events.middleware.audit_event",
            "app.events.router.audit_event",
        ):
            patcher = patch(target)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_reads_return_401_without_token(self) -> None:
        response = self.client.get("/api/v1/events/user/events-security-test")

        self.assertEqual(401, response.status_code)
        self.assertEqual("Autenticación requerida", response.json()["detail"])

    def test_writes_return_401_without_token(self) -> None:
        response = self.client.post("/api/v1/events", json=VALID_EVENT)

        self.assertEqual(401, response.status_code)
        self.assertEqual("Autenticación requerida", response.json()["detail"])

    def test_shipment_reads_return_401_without_token(self) -> None:
        for path in ("/api/v1/shipments", "/api/v1/shipments/events-security-test"):
            with self.subTest(path=path):
                response = self.client.get(path)

                self.assertEqual(401, response.status_code)
                self.assertEqual("Autenticación requerida", response.json()["detail"])

    def test_regular_user_cannot_write_events(self) -> None:
        with patch("app.events.router.get_current_user", return_value=REGULAR_USER):
            response = self.client.post(
                "/api/v1/events",
                json=VALID_EVENT,
                headers={"Authorization": "Bearer test-token"},
            )

        self.assertEqual(403, response.status_code)
        self.assertEqual(
            "Solo administradores o servicios internos pueden escribir eventos",
            response.json()["detail"],
        )

    def test_invalid_aggregate_type_returns_422(self) -> None:
        with patch("app.events.router.get_current_user", return_value=ADMIN):
            response = self.client.post(
                "/api/v1/events",
                json={**VALID_EVENT, "aggregate_type": "agregado-invalido"},
                headers={"Authorization": "Bearer test-token"},
            )

        self.assertEqual(422, response.status_code)
        self.assertEqual(
            "Tipo de agregado no reconocido: agregado-invalido",
            response.json()["detail"],
        )

    def test_invalid_event_type_returns_422(self) -> None:
        with patch("app.events.router.get_current_user", return_value=ADMIN):
            response = self.client.post(
                "/api/v1/events",
                json={**VALID_EVENT, "event_type": "EventoInventado"},
                headers={"Authorization": "Bearer test-token"},
            )

        self.assertEqual(422, response.status_code)
        self.assertEqual(
            "Tipo de evento no reconocido: EventoInventado",
            response.json()["detail"],
        )

    def test_rejects_spoofed_actor_id(self) -> None:
        with patch("app.events.router.get_current_user", return_value=ADMIN):
            response = self.client.post(
                "/api/v1/events",
                json={**VALID_EVENT, "actor_id": REGULAR_USER.id},
                headers={"Authorization": "Bearer test-token"},
            )

        self.assertEqual(403, response.status_code)
        self.assertEqual(
            "El actor_id debe corresponder al usuario autenticado",
            response.json()["detail"],
        )


if __name__ == "__main__":
    unittest.main()
