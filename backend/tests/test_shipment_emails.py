from __future__ import annotations

import re
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.shipments.email_notifications import notify_shipment_transition
from app.shipments.models import (
    BidRecord,
    DeliveryValidation,
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")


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


class ShipmentEmailNotificationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentStatusHistory.__table__,
            BidRecord.__table__,
            DeliveryValidation.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        now = datetime.now(timezone.utc)
        self.shipment_id = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(SENDER_ID, "remitente", "sender@example.com", "Remitente"),
                    make_app_user(RECIPIENT_ID, "destinatario", "recipient@example.com", "Receptor"),
                    make_app_user(CARRIER_ID, "transportista", "carrier@example.com", "Transportador"),
                ]
            )
            shipment = ShipmentRecord(
                id=self.shipment_id,
                nombre_resp_remitente="Remitente",
                empresa_remitente="Empresa",
                dir_recogida="Origen",
                hora_recogida=now,
                prioridad="normal",
                hora_entrega_sugerida=now,
                hora_recibo_desde=now,
                hora_recibo_hasta=now,
                peso_kg=Decimal("1.50"),
                alto_cm=Decimal("10.00"),
                ancho_cm=Decimal("10.00"),
                largo_cm=Decimal("10.00"),
                descripcion_contenido="Caja de prueba",
                nota_paquete="",
                nombre_resp_destino="Receptor",
                empresa_destino="Destino",
                dir_entrega="Destino",
                estado="PENDIENTE_RECOGIDA",
                created_at=now,
                updated_at=now,
                remitente_id=SENDER_ID,
                destinatario_id=RECIPIENT_ID,
                transportador_id=CARRIER_ID,
                hora_recogida_real=now,
                hora_entrega_real=now,
            )
            db.add(shipment)
            db.add(
                ShipmentContact(
                    shipment_id=self.shipment_id,
                    declared_value_amount=Decimal("100000.00"),
                    declared_value_currency="COP",
                    origin_contact="Remitente",
                    origin_phone="3001234567",
                    destination_contact="Receptor",
                    destination_phone="3007654321",
                    destination_email="recipient@example.com",
                    payment_timing="contra_entrega",
                    payment_method="efectivo",
                    payment_provider="",
                    created_at=now,
                    updated_at=now,
                )
            )
            db.commit()

    def test_in_transit_notifies_registered_recipient(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(
                    db,
                    shipment,
                    "PENDIENTE_RECOGIDA",
                    "EN_TRANSITO",
                )

        fake_send.assert_called_once()
        kwargs = fake_send.call_args.kwargs
        self.assertEqual("recipient@example.com", kwargs["to"])
        placeholders = set(re.findall(r"\{\{\s*([A-Z_]+)\s*\}\}", kwargs["template"]))
        self.assertTrue(placeholders.issubset(kwargs["context"].keys()))
        self.assertIn("/seguimiento?shipmentId=", kwargs["context"]["URL_SEGUIMIENTO"])

    def test_in_transit_skips_unregistered_recipient(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.destinatario_id = None
            shipment.receptor_no_registrado = True
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(
                    db,
                    shipment,
                    "PENDIENTE_RECOGIDA",
                    "EN_TRANSITO",
                )

        fake_send.assert_not_called()

    def test_delivered_notifies_sender_with_receipt_link(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "ENTREGADO"
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(db, shipment, "EN_TRANSITO", "ENTREGADO")

        fake_send.assert_called_once()
        kwargs = fake_send.call_args.kwargs
        self.assertEqual("sender@example.com", kwargs["to"])
        self.assertIn(
            f"/app/confirmacionexitosa?shipmentId={self.shipment_id}",
            kwargs["context"]["URL_RECIBO"],
        )
        placeholders = set(re.findall(r"\{\{\s*([A-Z_]+)\s*\}\}", kwargs["template"]))
        self.assertTrue(placeholders.issubset(kwargs["context"].keys()))

    def test_incident_transition_notifies_sender(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "INCIDENTE"
            db.add(
                ShipmentStatusHistory(
                    id=uuid4(),
                    shipment_id=self.shipment_id,
                    from_status="EN_TRANSITO",
                    to_status="INCIDENTE",
                    actor_id=CARRIER_ID,
                    observation="Incidente crítico: paquete dañado",
                    occurred_at=datetime.now(timezone.utc),
                    operation="route_incident",
                )
            )
            db.commit()
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(db, shipment, "EN_TRANSITO", "INCIDENTE")

        fake_send.assert_called_once()
        kwargs = fake_send.call_args.kwargs
        self.assertEqual("sender@example.com", kwargs["to"])
        placeholders = set(re.findall(r"\{\{\s*([A-Z_]+)\s*\}\}", kwargs["template"]))
        self.assertTrue(placeholders.issubset(kwargs["context"].keys()))
        self.assertIn("Incidente crítico", kwargs["context"]["DESCRIPCION_INCIDENTE"])
        self.assertIn(
            f"/seguimiento?shipmentId={self.shipment_id}",
            kwargs["context"]["URL_SEGUIMIENTO"],
        )

    def test_unrelated_transition_does_not_send_email(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(db, shipment, "EN_PUJA", "PENDIENTE_RECOGIDA")

        fake_send.assert_not_called()

    def test_delivered_sender_email_waits_for_carrier_validation(self) -> None:
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "ENTREGADO"
            shipment.hora_recogida_real = now
            shipment.hora_entrega_real = now
            db.add(
                ShipmentStatusHistory(
                    id=uuid4(),
                    shipment_id=self.shipment_id,
                    from_status="EN_TRANSITO",
                    to_status="ENTREGADO",
                    actor_id=RECIPIENT_ID,
                    observation="",
                    occurred_at=now,
                    operation="reception",
                )
            )
            db.commit()

        client = TestClient(app)
        self.addCleanup(client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(CARRIER_ID),
            email="carrier@example.com",
            name="Transportador",
            role="transportista",
            is_admin=False,
        )
        with patch("app.shipments.router.notify_shipment_transition") as notify:
            first = client.post(
                f"/api/v1/shipments/{self.shipment_id}/validacion-entrega",
                json={"comment": "Entrega verificada"},
            )
            self.assertEqual(200, first.status_code, first.text)
            notify.assert_called_once()

            second = client.post(
                f"/api/v1/shipments/{self.shipment_id}/validacion-entrega",
                json={"comment": "Comentario actualizado"},
            )
            self.assertEqual(200, second.status_code, second.text)
            notify.assert_called_once()

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_sender_pickup_validation_sends_in_transit_email_once(self) -> None:
        pickup_at = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "EN_TRANSITO"
            shipment.hora_recogida_real = pickup_at
            db.add(
                BidRecord(
                    id=uuid4(),
                    shipment_id=self.shipment_id,
                    transportista_id=CARRIER_ID,
                    monto=Decimal("100000.00"),
                    moneda="COP",
                    estado="ACEPTADA",
                    nota="",
                    servicios="[]",
                    tiempo_entrega="2 horas 30 minutos",
                    created_at=pickup_at,
                )
            )
            db.commit()

        client = TestClient(app)
        self.addCleanup(client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(SENDER_ID),
            email="sender@example.com",
            name="Remitente",
            role="remitente",
            is_admin=False,
        )
        with patch("app.shipments.router.notify_shipment_transition") as notify:
            first = client.post(f"/api/v1/shipments/{self.shipment_id}/validar-recogida")
            self.assertEqual(200, first.status_code, first.text)
            first_body = first.json()
            self.assertEqual(9000, first_body["estimated_route_seconds"])
            validated_at = datetime.fromisoformat(first_body["pickup_validated_at"])
            estimated_at = datetime.fromisoformat(first_body["estimated_delivery_at"])
            self.assertEqual(9000, (estimated_at - validated_at).total_seconds())
            notify.assert_called_once()

            second = client.post(f"/api/v1/shipments/{self.shipment_id}/validar-recogida")
            self.assertEqual(200, second.status_code, second.text)
            self.assertEqual(9000, second.json()["estimated_route_seconds"])
            self.assertEqual(
                first_body["estimated_delivery_at"],
                second.json()["estimated_delivery_at"],
            )
            notify.assert_called_once()

    def test_is_transition_emails_false_disables_notifications(self) -> None:
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with patch.object(settings, "is_transition_emails", False):
                with patch("app.shipments.email_notifications.send_email") as fake_send:
                    notify_shipment_transition(
                        db,
                        shipment,
                        "PENDIENTE_RECOGIDA",
                        "EN_TRANSITO",
                    )
                    notify_shipment_transition(db, shipment, "EN_TRANSITO", "ENTREGADO")

        fake_send.assert_not_called()


if __name__ == "__main__":
    unittest.main()
