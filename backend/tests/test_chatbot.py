from __future__ import annotations

import unittest
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chatbot.models import ChatbotQaEntry
from app.db.session import get_db
from app.main import app


def make_user(role: str = "remitente") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(UUID("11111111-1111-4111-8111-111111111111")),
        email=f"{role}@example.com",
        name=f"Usuario {role}",
        role=role,
        is_admin=role == "administrador",
        usage_type="empresarial",
        account_type_id=2,
        account_type="Premium",
    )


class ChatbotQaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        ChatbotQaEntry.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        self.set_user(make_user("administrador"))

    def _override_db(self):
        with self.Session() as db:
            yield db

    def set_user(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _payload(self, **overrides):
        payload = {
            "context_key": "dashboard:remitente",
            "context_label": "Lista de envíos · Remitente",
            "question": "¿Cómo consulto el estado de un envío?",
            "answer": "Ingresa a Mis Paquetes Activos y revisa la columna Estado del envío.",
        }
        payload.update(overrides)
        return payload

    def _create(self, payload=None):
        response = self.client.post("/api/v1/admin/chatbot/qa", json=payload or self._payload())
        self.assertEqual(201, response.status_code, response.text)
        return response.json()

    def test_admin_can_create_list_and_delete_qa(self) -> None:
        created = self._create()
        self.assertEqual("dashboard:remitente", created["context_key"])
        self.assertEqual("Lista de envíos · Remitente", created["context_label"])

        listing = self.client.get("/api/v1/admin/chatbot/qa", params={"context_key": "dashboard:remitente"})
        self.assertEqual(200, listing.status_code, listing.text)
        self.assertEqual(1, len(listing.json()))

        delete = self.client.delete(f"/api/v1/admin/chatbot/qa/{created['id']}")
        self.assertEqual(204, delete.status_code, delete.text)
        self.assertEqual([], self.client.get("/api/v1/admin/chatbot/qa").json())

    def test_non_admin_cannot_manage_qa(self) -> None:
        self.set_user(make_user("remitente"))
        create = self.client.post("/api/v1/admin/chatbot/qa", json=self._payload())
        self.assertEqual(403, create.status_code)
        listing = self.client.get("/api/v1/admin/chatbot/qa")
        self.assertEqual(403, listing.status_code)

    def test_duplicate_question_in_same_context_is_rejected(self) -> None:
        self._create()
        response = self.client.post(
            "/api/v1/admin/chatbot/qa",
            json=self._payload(question="Como consulto el estado de un envio"),
        )
        self.assertEqual(409, response.status_code, response.text)

    def test_ask_matches_saved_qa_inside_context_only(self) -> None:
        self._create()
        self._create(
            {
                **self._payload(),
                "context_key": "dashboard:transportista",
                "context_label": "Lista de envíos · Transportista",
                "question": "¿Cómo consulto el estado de un envío?",
                "answer": "Respuesta del transportista.",
            }
        )
        self.set_user(make_user("remitente"))
        response = self.client.post(
            "/api/v1/chatbot/ask",
            json={
                "context_key": "dashboard:remitente",
                "prompt": "como consulto el estado de un envio",
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual("qa", body["source"])
        self.assertEqual("dashboard:remitente", body["matched_context_key"])
        self.assertIn("Mis Paquetes Activos", body["answer"])

    def test_ask_uses_fallback_context_when_primary_has_no_match(self) -> None:
        self._create(
            {
                **self._payload(),
                "context_key": "process:state:EN_PUJA",
                "context_label": "Proceso · EN_PUJA",
                "question": "¿Qué significa que un envío esté en puja?",
                "answer": "Significa que los transportistas pueden ofertar por el envío.",
            }
        )
        self.set_user(make_user("transportista"))
        response = self.client.post(
            "/api/v1/chatbot/ask",
            json={
                "context_key": "process:transition:EN_PUJA>PENDIENTE_RECOGIDA",
                "fallback_context_keys": ["process:state:EN_PUJA"],
                "prompt": "que significa que un envio este en puja",
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual("qa", body["source"])
        self.assertEqual("process:state:EN_PUJA", body["matched_context_key"])

    def test_ask_returns_related_questions_when_no_match(self) -> None:
        self._create()
        self.set_user(make_user("remitente"))
        response = self.client.post(
            "/api/v1/chatbot/ask",
            json={
                "context_key": "dashboard:remitente",
                "prompt": "¿Cuál es el clima de Marte?",
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual("none", body["source"])
        self.assertIsNone(body["answer"])
        self.assertEqual(1, len(body["related_questions"]))
        self.assertEqual("¿Cómo consulto el estado de un envío?", body["related_questions"][0]["question"])

    def test_ask_respects_context_role_access(self) -> None:
        self._create(
            {
                **self._payload(),
                "context_key": "dashboard:transportista",
                "context_label": "Lista de envíos · Transportista",
            }
        )
        self.set_user(make_user("remitente"))
        response = self.client.post(
            "/api/v1/chatbot/ask",
            json={"context_key": "dashboard:transportista", "prompt": "hola"},
        )
        self.assertEqual(403, response.status_code, response.text)

    def test_update_question_and_answer(self) -> None:
        created = self._create()
        response = self.client.put(
            f"/api/v1/admin/chatbot/qa/{created['id']}",
            json={
                "question": "¿Dónde veo el estado del envío?",
                "answer": "En la lista Mis Paquetes Activos.",
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual("¿Dónde veo el estado del envío?", body["question"])
        self.assertEqual("En la lista Mis Paquetes Activos.", body["answer"])


if __name__ == "__main__":
    unittest.main()
