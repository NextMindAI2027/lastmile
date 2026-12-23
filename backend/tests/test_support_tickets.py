from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.timezone import local_today
from app.db.session import get_db
from app.email.service import EmailConfigurationError
from app.main import app
from app.support.models import SupportSettings, SupportTicket, SupportTicketComment, SupportTicketHistory

ADMIN_UUID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
USER_ONE_UUID = UUID("11111111-1111-4111-8111-111111111111")
USER_TWO_UUID = UUID("22222222-2222-4222-8222-222222222222")


def make_user(user_id: UUID = USER_ONE_UUID, role: str = "remitente", name: str = "Usuario Uno") -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{role}{str(user_id)[0]}@example.com",
        name=name,
        role=role,
        is_admin=role in {"administrador", "admin"},
        usage_type="empresarial",
        account_type_id=2,
        account_type="Premium",
    )


class SupportTicketTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        AppUser.__table__.create(self.engine)
        SupportSettings.__table__.create(self.engine)
        SupportTicket.__table__.create(self.engine)
        SupportTicketComment.__table__.create(self.engine)
        SupportTicketHistory.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.execute(
                AppUser.__table__.insert().values(
                    id=ADMIN_UUID,
                    email="admin@example.com",
                    name="Admin Soporte",
                    password="hash",
                    role="administrador",
                    company="Envío Fácil",
                    phone="",
                    bc_node_id="node",
                    public_key_b64="key",
                    rating_avg=0,
                    rating_count=0,
                    is_active=True,
                    is_staff=True,
                    is_superuser=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: make_user()
        self.admin_patch = patch(
            "app.support.service.admin_recipient_emails",
            return_value=["admin@example.com"],
        )
        self.admin_patch.start()
        self.addCleanup(self.admin_patch.stop)
        self.send_patch = patch("app.support.service.send_email")
        self.send_email = self.send_patch.start()
        self.addCleanup(self.send_patch.stop)
        self.audit_patch = patch("app.support.router.audit_event")
        self.audit_patch.start()
        self.addCleanup(self.audit_patch.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _payload(self, **overrides):
        payload = {
            "scope": "process",
            "process_node": "EN_TRANSITO",
            "description": "El transportista no puede confirmar la recogida por un error con el QR.",
            "incident_date": local_today().isoformat(),
            "involved_people": [
                {"name": "Ana Remitente", "email": "ana@example.com", "role": "Remitente"},
                {"name": "Luis Transportista", "role": "Transportista"},
            ],
        }
        payload.update(overrides)
        return payload

    def _create_ticket(self, payload=None):
        response = self.client.post("/api/v1/support/tickets", json=payload or self._payload())
        self.assertEqual(201, response.status_code, response.text)
        return response.json()

    def test_create_process_ticket_and_send_emails(self) -> None:
        body = self._create_ticket()

        self.assertTrue(body["code"].startswith("SUP-"))
        self.assertEqual("process", body["scope"])
        self.assertEqual("EN_TRANSITO", body["process_node"])
        self.assertEqual("En tránsito", body["process_node_label"])
        self.assertEqual("abierto", body["status"])
        self.assertEqual("media", body["priority"])
        self.assertEqual("remitente1@example.com", body["requester"]["email"])
        self.assertEqual(2, len(body["involved_people"]))
        self.assertEqual(["Ana Remitente", "Luis Transportista"], [p["name"] for p in body["involved_people"]])
        self.assertEqual("sent", body["email_status"])
        self.assertEqual("", body["email_error"])
        self.assertIsNotNone(body["requester_notified_at"])
        self.assertIsNotNone(body["admin_notified_at"])
        self.assertEqual(1, len(body["history"]))
        self.assertEqual("created", body["history"][0]["event_type"])
        self.assertEqual([], body["comments"])

        self.assertEqual(2, self.send_email.call_count)
        user_call, admin_call = self.send_email.call_args_list
        self.assertEqual("remitente1@example.com", user_call.kwargs["to"])
        self.assertIn(body["code"], user_call.kwargs["subject"])
        self.assertEqual(["admin@example.com"], admin_call.kwargs["to"])
        self.assertIn(body["code"], admin_call.kwargs["subject"])
        self.assertEqual("En tránsito", user_call.kwargs["context"]["NODO_PROCESO"])
        self.assertEqual("Dentro del proceso del envío", admin_call.kwargs["context"]["ALCANCE"])
        self.assertEqual(body["code"], admin_call.kwargs["context"]["CODIGO_TICKET"])

        with self.Session() as db:
            row = db.scalar(select(SupportTicket))
            self.assertIsNotNone(row)
            self.assertEqual(2, len(row.involved_people))

    def test_create_outside_process_ticket(self) -> None:
        body = self._create_ticket(
            self._payload(scope="outside", process_node=None, description="No puedo actualizar mi fotografía de perfil.")
        )
        self.assertEqual("outside", body["scope"])
        self.assertIsNone(body["process_node"])
        self.assertEqual("", body["process_node_label"])
        self.assertEqual("Soporte fuera del proceso", self.send_email.call_args_list[0].kwargs["context"]["NODO_PROCESO"])
        self.assertEqual("FUERA_DEL_PROCESO", self.send_email.call_args_list[0].kwargs["context"]["CODIGO_NODO"])

    def test_rejects_invalid_ticket_payloads(self) -> None:
        invalid_process = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(scope="process", process_node="NODO_INEXISTENTE"),
        )
        self.assertEqual(422, invalid_process.status_code)

        missing_node = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(scope="process", process_node=None),
        )
        self.assertEqual(422, missing_node.status_code)

        outside_with_node = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(scope="outside", process_node="EN_PUJA"),
        )
        self.assertEqual(422, outside_with_node.status_code)

        future = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(incident_date=(local_today() + timedelta(days=1)).isoformat()),
        )
        self.assertEqual(422, future.status_code)

        no_people = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(involved_people=[]),
        )
        self.assertEqual(422, no_people.status_code)

        bad_email = self.client.post(
            "/api/v1/support/tickets",
            json=self._payload(involved_people=[{"name": "Persona", "email": "correo-invalido"}]),
        )
        self.assertEqual(422, bad_email.status_code)
        self.assertEqual(0, self.send_email.call_count)

    def test_ticket_is_created_even_when_email_fails(self) -> None:
        self.send_email.side_effect = EmailConfigurationError("SMTP deshabilitado")
        body = self._create_ticket()
        self.assertEqual("failed", body["email_status"])
        self.assertIn("SMTP deshabilitado", body["email_error"])
        self.assertIsNone(body["requester_notified_at"])
        self.assertIsNone(body["admin_notified_at"])

    def test_list_tickets_respects_owner_and_filters(self) -> None:
        own = self._create_ticket()
        app.dependency_overrides[get_current_user] = lambda: make_user(USER_TWO_UUID, "receptor", "Usuario Dos")
        other = self._create_ticket(
            self._payload(scope="outside", process_node=None, description="Problema ajeno al proceso del envío.")
        )

        app.dependency_overrides[get_current_user] = lambda: make_user()
        own_list = self.client.get("/api/v1/support/tickets")
        self.assertEqual(200, own_list.status_code, own_list.text)
        self.assertEqual([own["id"]], [item["id"] for item in own_list.json()])

        outside_list = self.client.get("/api/v1/support/tickets", params={"scope": "outside"})
        self.assertEqual([], outside_list.json())

        app.dependency_overrides[get_current_user] = lambda: make_user(ADMIN_UUID, "administrador", "Admin Soporte")
        all_list = self.client.get("/api/v1/support/tickets")
        self.assertEqual({own["id"], other["id"]}, {item["id"] for item in all_list.json()})
        search = self.client.get("/api/v1/support/tickets", params={"query": "ajeno"})
        self.assertEqual([other["id"]], [item["id"] for item in search.json()])
        filtered = self.client.get("/api/v1/support/tickets", params={"scope": "outside", "status": "abierto"})
        self.assertEqual([other["id"]], [item["id"] for item in filtered.json()])
        invalid = self.client.get("/api/v1/support/tickets", params={"status": "invalido"})
        self.assertEqual(422, invalid.status_code)

    def test_access_control_on_detail_and_comments(self) -> None:
        ticket = self._create_ticket()
        app.dependency_overrides[get_current_user] = lambda: make_user(USER_TWO_UUID, "receptor", "Usuario Dos")
        denied = self.client.get(f"/api/v1/support/tickets/{ticket['id']}")
        self.assertEqual(403, denied.status_code)
        denied_comment = self.client.post(
            f"/api/v1/support/tickets/{ticket['id']}/comments",
            json={"body": "Intento ajeno"},
        )
        self.assertEqual(403, denied_comment.status_code)
        self.assertEqual([], self.client.get("/api/v1/support/tickets").json())

    def test_support_settings_configure_admin_notification_email(self) -> None:
        denied_get = self.client.get("/api/v1/admin/support/settings")
        self.assertEqual(403, denied_get.status_code)
        denied_put = self.client.put("/api/v1/admin/support/settings", json={"support_email": "soporte@example.com"})
        self.assertEqual(403, denied_put.status_code)

        app.dependency_overrides[get_current_user] = lambda: make_user(ADMIN_UUID, "administrador", "Admin Soporte")
        initial = self.client.get("/api/v1/admin/support/settings")
        self.assertEqual(200, initial.status_code, initial.text)
        self.assertEqual("admin@example.com", initial.json()["support_email"])

        invalid = self.client.put("/api/v1/admin/support/settings", json={"support_email": "correo-invalido"})
        self.assertEqual(422, invalid.status_code)

        saved = self.client.put(
            "/api/v1/admin/support/settings",
            json={"support_email": "Soporte@Example.com"},
        )
        self.assertEqual(200, saved.status_code, saved.text)
        self.assertEqual("soporte@example.com", saved.json()["support_email"])
        self.assertEqual(str(ADMIN_UUID), saved.json()["updated_by"])

        loaded = self.client.get("/api/v1/admin/support/settings")
        self.assertEqual("soporte@example.com", loaded.json()["support_email"])

        # Al crear un ticket, la alerta administrativa va al correo configurado en supportAdmin.
        self.admin_patch.stop()
        try:
            self.send_email.reset_mock()
            app.dependency_overrides[get_current_user] = lambda: make_user()
            created = self._create_ticket()
            self.assertEqual("sent", created["email_status"])
            self.assertEqual(2, self.send_email.call_count)
            _, admin_call = self.send_email.call_args_list
            self.assertEqual(["soporte@example.com"], admin_call.kwargs["to"])
        finally:
            self.admin_patch.start()

    def test_admin_sends_solution_to_user(self) -> None:
        ticket = self._create_ticket()
        ticket_id = ticket["id"]

        forbidden = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/solution",
            json={"solution": "Intento de solución sin permisos de administrador."},
        )
        self.assertEqual(403, forbidden.status_code)

        app.dependency_overrides[get_current_user] = lambda: make_user(ADMIN_UUID, "administrador", "Admin Soporte")
        self.send_email.reset_mock()
        solved = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/solution",
            json={"solution": "Se corrigió el servicio de validación del QR y ya puedes confirmar la recogida."},
        )
        self.assertEqual(200, solved.status_code, solved.text)
        body = solved.json()
        self.assertTrue(body["email_sent"])
        self.assertEqual("", body["email_error"])
        solved_ticket = body["ticket"]
        self.assertEqual("resuelto", solved_ticket["status"])
        self.assertIsNotNone(solved_ticket["resolved_at"])
        self.assertIsNone(solved_ticket["closed_at"])
        self.assertEqual(str(ADMIN_UUID), solved_ticket["assigned_to"]["id"])
        self.assertEqual(1, len(solved_ticket["comments"]))
        self.assertFalse(solved_ticket["comments"][0]["is_internal"])
        self.assertIn("servicio de validación del QR", solved_ticket["comments"][0]["body"])
        self.assertIn("solution", [event["event_type"] for event in solved_ticket["history"]])
        self.assertEqual(1, self.send_email.call_count)
        call = self.send_email.call_args.kwargs
        self.assertEqual("remitente1@example.com", call["to"])
        self.assertIn(ticket["code"], call["subject"])
        self.assertIn("servicio de validación del QR", call["context"]["SOLUCION"])
        self.assertEqual("Resuelto", call["context"]["ESTADO"])

        self.send_email.side_effect = EmailConfigurationError("SMTP deshabilitado")
        closed = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/solution",
            json={"solution": "Solución final registrada y ticket cerrado.", "close_ticket": True},
        )
        self.assertEqual(200, closed.status_code, closed.text)
        closed_body = closed.json()
        self.assertFalse(closed_body["email_sent"])
        self.assertIn("SMTP deshabilitado", closed_body["email_error"])
        self.assertEqual("cerrado", closed_body["ticket"]["status"])
        self.assertIsNotNone(closed_body["ticket"]["closed_at"])

        missing = self.client.post(
            "/api/v1/support/tickets/00000000-0000-4000-8000-000000000000/solution",
            json={"solution": "Solución para un ticket inexistente."},
        )
        self.assertEqual(404, missing.status_code)

    def test_full_ticket_lifecycle_and_internal_comments(self) -> None:
        ticket = self._create_ticket()
        ticket_id = ticket["id"]

        # El solicitante no puede cambiar prioridad ni pasar a en_proceso/resuelto.
        forbidden_priority = self.client.patch(
            f"/api/v1/support/tickets/{ticket_id}", json={"priority": "alta"}
        )
        self.assertEqual(403, forbidden_priority.status_code)
        forbidden_status = self.client.patch(
            f"/api/v1/support/tickets/{ticket_id}", json={"status": "en_proceso"}
        )
        self.assertEqual(403, forbidden_status.status_code)

        # Comentario público del solicitante.
        public_comment = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/comments",
            json={"body": "Adjunto el detalle de lo ocurrido con el QR."},
        )
        self.assertEqual(201, public_comment.status_code, public_comment.text)
        self.assertEqual(1, len(public_comment.json()["comments"]))
        self.assertFalse(public_comment.json()["comments"][0]["is_internal"])

        # Administrador gestiona estado, prioridad, asignación y notas internas.
        app.dependency_overrides[get_current_user] = lambda: make_user(ADMIN_UUID, "administrador", "Admin Soporte")
        updated = self.client.patch(
            f"/api/v1/support/tickets/{ticket_id}",
            json={"status": "en_proceso", "priority": "alta", "assigned_to_id": str(ADMIN_UUID)},
        )
        self.assertEqual(200, updated.status_code, updated.text)
        updated_body = updated.json()
        self.assertEqual("en_proceso", updated_body["status"])
        self.assertEqual("alta", updated_body["priority"])
        self.assertEqual(str(ADMIN_UUID), updated_body["assigned_to"]["id"])
        self.assertEqual("Admin Soporte", updated_body["assigned_to"]["name"])
        self.assertIn("priority", [event["event_type"] for event in updated_body["history"]])
        self.assertIn("status", [event["event_type"] for event in updated_body["history"]])
        self.assertIn("assignment", [event["event_type"] for event in updated_body["history"]])

        internal = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/comments",
            json={"body": "Revisar logs del servicio de QR.", "is_internal": True},
        )
        self.assertEqual(201, internal.status_code, internal.text)
        self.assertEqual(2, len(internal.json()["comments"]))

        resolved = self.client.patch(
            f"/api/v1/support/tickets/{ticket_id}", json={"status": "resuelto"}
        )
        self.assertEqual(200, resolved.status_code)
        self.assertIsNotNone(resolved.json()["resolved_at"])

        # El solicitante solo ve comentarios públicos.
        app.dependency_overrides[get_current_user] = lambda: make_user()
        requester_detail = self.client.get(f"/api/v1/support/tickets/{ticket_id}")
        self.assertEqual(200, requester_detail.status_code)
        self.assertEqual(1, len(requester_detail.json()["comments"]))
        self.assertEqual("Adjunto el detalle de lo ocurrido con el QR.", requester_detail.json()["comments"][0]["body"])
        self.assertEqual(2, requester_detail.json()["comment_count"])
        self.assertIsNone(requester_detail.json()["closed_at"])

        internal_forbidden = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/comments",
            json={"body": "Nota interna no permitida", "is_internal": True},
        )
        self.assertEqual(403, internal_forbidden.status_code)

        # El solicitante cierra y reabre su ticket.
        closed = self.client.patch(f"/api/v1/support/tickets/{ticket_id}", json={"status": "cerrado"})
        self.assertEqual(200, closed.status_code, closed.text)
        self.assertEqual("cerrado", closed.json()["status"])
        self.assertIsNotNone(closed.json()["closed_at"])
        closed_comment = self.client.post(
            f"/api/v1/support/tickets/{ticket_id}/comments", json={"body": "Comentario tras cierre"}
        )
        self.assertEqual(409, closed_comment.status_code)
        reopened = self.client.patch(f"/api/v1/support/tickets/{ticket_id}", json={"status": "abierto"})
        self.assertEqual(200, reopened.status_code, reopened.text)
        self.assertEqual("abierto", reopened.json()["status"])
        self.assertIsNone(reopened.json()["closed_at"])
        self.assertIsNone(reopened.json()["resolved_at"])
        reopen_again = self.client.patch(f"/api/v1/support/tickets/{ticket_id}", json={"status": "abierto"})
        self.assertEqual(409, reopen_again.status_code)

        # Administrador libera asignación.
        app.dependency_overrides[get_current_user] = lambda: make_user(ADMIN_UUID, "administrador", "Admin Soporte")
        unassigned = self.client.patch(
            f"/api/v1/support/tickets/{ticket_id}", json={"assigned_to_id": None}
        )
        self.assertEqual(200, unassigned.status_code, unassigned.text)
        self.assertIsNone(unassigned.json()["assigned_to"])


if __name__ == "__main__":
    unittest.main()
