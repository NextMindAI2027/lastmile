from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.locations.models import City, Country
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.db.session import get_db
from app.email.config import email_settings
from app.incidents.models import ShipmentIncidentRecord
from app.main import app
from app.notifications.models import NotificationRead
from app.shipments.models import (
    BidRecord,
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)
from app.shipments.overdue_incidents import (
    OVERDUE_INCIDENT_TYPE,
    generate_overdue_transit_incidents,
)
from app.shipments.queries import list_available_shipments
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")

SENDER = AuthenticatedUser(
    id=str(SENDER_ID),
    email="sender@overdue.test",
    name="Remitente",
    role="remitente",
    is_admin=False,
)
RECIPIENT = AuthenticatedUser(
    id=str(RECIPIENT_ID),
    email="recipient@overdue.test",
    name="Receptor",
    role="receptor",
    is_admin=False,
)
CARRIER = AuthenticatedUser(
    id=str(CARRIER_ID),
    email="carrier@overdue.test",
    name="Transportador",
    role="transportista",
    is_admin=False,
)


def make_app_user(user_id: UUID, role: str, email: str, name: str) -> AppUser:
    now = datetime.now(timezone.utc)
    return AppUser(
        id=user_id,
        email=email,
        name=name,
        password_hash="x",
        role=role,
        company="",
        phone="",
        city="Bogotá",
        country="Colombia",
        city_id="BOG",
        bc_node_id="",
        public_key_b64="",
        rating_avg=Decimal("0.00"),
        rating_count=0,
        is_active=True,
        is_staff=False,
        is_superuser=False,
        is_verified=True,
        created_at=now,
        updated_at=now,
    )


class OverdueTransitIncidentTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AccountType.__table__,
            Country.__table__,
            City.__table__,
            AppUser.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentStatusHistory.__table__,
            BidRecord.__table__,
            ChatMessageRecord.__table__,
            ShipmentIncidentRecord.__table__,
            NotificationRead.__table__,
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        patcher = patch(
            "app.shipments.overdue_incidents.elapsed_since_previous_transition",
            return_value=None,
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(SENDER_ID, "remitente", SENDER.email, SENDER.name),
                    make_app_user(RECIPIENT_ID, "destinatario", RECIPIENT.email, RECIPIENT.name),
                    make_app_user(CARRIER_ID, "transportista", CARRIER.email, CARRIER.name),
                ]
            )
            db.commit()

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _create_shipment(
        self,
        *,
        status: str = "EN_TRANSITO",
        estimated_delivery_at: datetime | None,
        carrier_id: UUID | None = CARRIER_ID,
        sender_id: UUID = SENDER_ID,
        recipient_id: UUID | None = RECIPIENT_ID,
        deleted_at: datetime | None = None,
    ) -> UUID:
        now = datetime.now(timezone.utc)
        shipment = ShipmentRecord(
            id=uuid4(),
            nombre_resp_remitente="Remitente",
            empresa_remitente="Empresa",
            dir_recogida="Origen",
            hora_recogida=now,
            prioridad="normal",
            hora_entrega_sugerida=now + timedelta(hours=2),
            hora_entrega_estimada=estimated_delivery_at,
            peso_kg=Decimal("1.50"),
            alto_cm=Decimal("10.00"),
            ancho_cm=Decimal("10.00"),
            largo_cm=Decimal("10.00"),
            descripcion_contenido="Caja de prueba",
            nota_paquete="",
            nombre_resp_destino="Destinatario",
            empresa_destino="Destino",
            hora_recibo_desde=now,
            hora_recibo_hasta=now,
            dir_entrega="Destino",
            estado=status,
            created_at=now,
            updated_at=now,
            deleted_at=deleted_at,
            remitente_id=sender_id,
            destinatario_id=recipient_id,
            transportador_id=carrier_id,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def test_overdue_in_transit_generates_incident_blocks_carrier_chat_and_email(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(
            estimated_delivery_at=reference - timedelta(hours=2, minutes=1),
        )
        available_id = self._create_shipment(
            status="EN_PUJA",
            estimated_delivery_at=None,
            carrier_id=None,
        )

        with patch.object(email_settings, "enabled", True):
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                with self.Session() as db:
                    created = generate_overdue_transit_incidents(db, now=reference)

                fake_send.assert_called_once()
                kwargs = fake_send.call_args.kwargs
                self.assertEqual("sender@overdue.test", kwargs["to"])
                self.assertIn("Incidencia en tu envío", kwargs["subject"])

        self.assertEqual(1, created)

        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            incident = db.scalar(
                select(ShipmentIncidentRecord).where(
                    ShipmentIncidentRecord.shipment_id == shipment_id
                )
            )
            chat_message = db.scalar(
                select(ChatMessageRecord).where(ChatMessageRecord.shipment_id == shipment_id)
            )
            history = db.scalar(
                select(ShipmentStatusHistory).where(
                    ShipmentStatusHistory.shipment_id == shipment_id
                )
            )
            carrier = db.get(AppUser, CARRIER_ID)
            self.assertEqual("INCIDENTE", shipment.estado)
            self.assertIsNotNone(incident)
            self.assertEqual([OVERDUE_INCIDENT_TYPE], incident.types)
            self.assertEqual("critical", incident.severity)
            self.assertIn("Fecha de entrega excedida", incident.description)
            self.assertEqual("sent", incident.email_status)
            self.assertIsNotNone(chat_message)
            self.assertEqual(incident.chat_message_id, chat_message.id)
            self.assertIn(OVERDUE_INCIDENT_TYPE, chat_message.body)
            self.assertIsNotNone(history)
            self.assertEqual("EN_TRANSITO", history.from_status)
            self.assertEqual("INCIDENTE", history.to_status)
            self.assertTrue(carrier.bids_blocked)
            self.assertIsNotNone(carrier.bids_blocked_at)
            self.assertIn("fecha de entrega excedida", carrier.bids_blocked_reason.lower())

            # El proceso es idempotente: una segunda ejecución no duplica nada.
            self.assertEqual(0, generate_overdue_transit_incidents(db, now=reference))

        # Ambos participantes ven la notificación del incidente en su centro de notificaciones.
        for user in (SENDER, RECIPIENT):
            self._as(user)
            response = self.client.get("/api/v1/notifications")
            self.assertEqual(200, response.status_code, response.text)
            titles = " ".join(item["title"] for item in response.json()["items"])
            descriptions = " ".join(item["description"] for item in response.json()["items"])
            self.assertTrue(
                "Incidencia" in titles or "Fecha de entrega excedida" in descriptions,
                response.json(),
            )

        # El transportador bloqueado no ve envíos disponibles ni puede pujar por uno nuevo.
        with self.Session() as db:
            self.assertEqual([], list_available_shipments(db, CARRIER))
            carrier = db.get(AppUser, CARRIER_ID)
            carrier.bids_blocked = True
            db.commit()

        self._as(CARRIER)
        blocked = self.client.post(
            "/api/v1/bids",
            json={
                "shipment_id": str(available_id),
                "monto": 100000,
                "moneda": "COP",
                "tiempo_entrega": "2 horas",
                "nota": "Puja bloqueada",
                "servicios": [],
            },
        )
        self.assertEqual(403, blocked.status_code, blocked.text)
        self.assertIn("bloqueada", blocked.json()["detail"].lower())

    def test_does_not_generate_before_two_hours_or_for_other_statuses(self) -> None:
        reference = datetime.now(timezone.utc)
        recent_id = self._create_shipment(
            estimated_delivery_at=reference - timedelta(hours=1, minutes=59),
        )
        delivered_id = self._create_shipment(
            status="ENTREGADO",
            estimated_delivery_at=reference - timedelta(hours=5),
        )
        deleted_id = self._create_shipment(
            estimated_delivery_at=reference - timedelta(hours=5),
            deleted_at=reference,
        )
        without_estimate_id = self._create_shipment(estimated_delivery_at=None)

        with self.Session() as db:
            created = generate_overdue_transit_incidents(db, now=reference)
            recent = db.get(ShipmentRecord, recent_id)
            delivered = db.get(ShipmentRecord, delivered_id)
            deleted = db.get(ShipmentRecord, deleted_id)
            without_estimate = db.get(ShipmentRecord, without_estimate_id)
            carrier = db.get(AppUser, CARRIER_ID)

        self.assertEqual(0, created)
        self.assertEqual("EN_TRANSITO", recent.estado)
        self.assertEqual("ENTREGADO", delivered.estado)
        self.assertEqual("EN_TRANSITO", deleted.estado)
        self.assertEqual("EN_TRANSITO", without_estimate.estado)
        self.assertFalse(carrier.bids_blocked)

    def test_overdue_without_estimate_uses_desired_delivery_date(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(estimated_delivery_at=None)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            shipment.hora_entrega_sugerida = reference - timedelta(hours=3)
            db.commit()
        with patch.object(email_settings, "enabled", False):
            with self.Session() as db:
                created = generate_overdue_transit_incidents(db, now=reference)
        self.assertEqual(1, created)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            incident = db.scalar(
                select(ShipmentIncidentRecord).where(
                    ShipmentIncidentRecord.shipment_id == shipment_id
                )
            )
        self.assertEqual("INCIDENTE", shipment.estado)
        self.assertIsNotNone(incident)
        self.assertEqual([OVERDUE_INCIDENT_TYPE], incident.types)

    def test_sender_login_validates_overdue_deliveries(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(
            estimated_delivery_at=reference - timedelta(hours=3),
        )
        with patch("app.auth.router.verify_password", return_value=True):
            with patch.object(email_settings, "enabled", False):
                response = self.client.post(
                    "/api/v1/auth/login",
                    json={"email": SENDER.email, "password": "Password1!"},
                )
        self.assertEqual(200, response.status_code, response.text)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            incident = db.scalar(
                select(ShipmentIncidentRecord).where(
                    ShipmentIncidentRecord.shipment_id == shipment_id
                )
            )
            carrier = db.get(AppUser, CARRIER_ID)
        self.assertEqual("INCIDENTE", shipment.estado)
        self.assertIsNotNone(incident)
        self.assertEqual([OVERDUE_INCIDENT_TYPE], incident.types)
        self.assertTrue(carrier.bids_blocked)

    def test_endpoint_runs_validation_for_app_start(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(
            estimated_delivery_at=reference - timedelta(hours=3),
        )
        self._as(SENDER)
        with patch.object(email_settings, "enabled", False):
            response = self.client.post("/api/v1/shipments/validate-overdue-deliveries")
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual(1, response.json()["incidents"])
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            incident = db.scalar(
                select(ShipmentIncidentRecord).where(
                    ShipmentIncidentRecord.shipment_id == shipment_id
                )
            )
        self.assertEqual("INCIDENTE", shipment.estado)
        self.assertIsNotNone(incident)
        self.assertEqual("disabled", incident.email_status)


if __name__ == "__main__":
    unittest.main()
