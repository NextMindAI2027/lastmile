import json
import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app
from app.shipments.models import (
    ShipmentContact,
    ShipmentRecord,
    ShipmentReturn,
    ShipmentStatusHistory,
)

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
OTHER_USER_ID = UUID("33333333-3333-4333-8333-333333333333")
CARRIER_ID = UUID("44444444-4444-4444-8444-444444444444")
OTHER_CARRIER_ID = UUID("55555555-5555-4555-8555-555555555555")


def make_user(user_id: UUID, role: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{user_id}@example.com",
        name=f"Usuario {user_id}",
        role=role,
        is_admin=False,
    )


SENDER = make_user(SENDER_ID, "remitente")
RECIPIENT = make_user(RECIPIENT_ID, "receptor")
OTHER_USER = make_user(OTHER_USER_ID, "receptor")
CARRIER = make_user(CARRIER_ID, "transportista")
OTHER_CARRIER = make_user(OTHER_CARRIER_ID, "transportista")


class ShipmentReturnEndpointTests(unittest.TestCase):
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
            ShipmentReturn.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.return_tokens: dict[UUID, str] = {}
        self.return_delivery_tokens: dict[UUID, str] = {}
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            for carrier_id in (CARRIER_ID, OTHER_CARRIER_ID):
                db.add(
                    AppUser(
                        id=carrier_id,
                        email=f"carrier-{carrier_id}@example.com",
                        name=f"Transportador {carrier_id}",
                        password_hash="x",
                        role="transportista",
                        company="",
                        phone="",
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
                )
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        patcher = patch(
            "app.shipments.router.elapsed_since_previous_transition",
            return_value=None,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _create_shipment(
        self,
        *,
        status: str = "EN_TRANSITO",
        recipient_id: UUID | None = RECIPIENT_ID,
        transportador_id: UUID | None = None,
    ) -> UUID:
        now = datetime.now(timezone.utc)
        shipment = ShipmentRecord(
            id=uuid4(),
            nombre_resp_remitente="Remitente",
            empresa_remitente="Empresa",
            dir_recogida="Origen",
            hora_recogida=now,
            prioridad="normal",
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
            remitente_id=SENDER_ID,
            destinatario_id=recipient_id,
            transportador_id=transportador_id,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def test_recipient_rejects_in_transit_shipment(self) -> None:
        shipment_id = self._create_shipment()
        self._as(RECIPIENT)

        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={
                "comment": "  El empaque llegó roto  ",
                "unchecked_checks": [
                    "packagingIntact",
                    "securitySealsIntact",
                    "packagingIntact",
                ],
            },
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("DEVOLUCION", response.json()["status"])
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            self.assertEqual("El empaque llegó roto", record.comment)
            self.assertEqual(
                ["packagingIntact", "securitySealsIntact"],
                json.loads(record.unchecked_checks),
            )
            history = db.scalar(
                select(ShipmentStatusHistory).where(
                    ShipmentStatusHistory.shipment_id == shipment_id
                )
            )
            self.assertIsNotNone(history)
            self.assertEqual("DEVOLUCION", history.to_status)
            self.assertEqual("return", history.operation)
            self.assertEqual("El empaque llegó roto", history.observation)

    def test_only_the_recipient_can_reject(self) -> None:
        shipment_id = self._create_shipment()
        self._as(OTHER_USER)

        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={"comment": "No es mi paquete", "unchecked_checks": []},
        )

        self.assertEqual(403, response.status_code)

    def test_only_in_transit_shipments_can_be_rejected(self) -> None:
        shipment_id = self._create_shipment(status="ENTREGADO")
        self._as(RECIPIENT)

        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={"comment": "Ya estaba entregado", "unchecked_checks": []},
        )

        self.assertEqual(409, response.status_code)

    def test_return_requires_a_comment_and_valid_checks(self) -> None:
        shipment_id = self._create_shipment()
        self._as(RECIPIENT)

        blank = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={"comment": "   ", "unchecked_checks": []},
        )
        invalid_check = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={"comment": "Motivo", "unchecked_checks": ["inventado"]},
        )

        self.assertEqual(422, blank.status_code)
        self.assertEqual(422, invalid_check.status_code)

    def test_repeated_rejection_is_idempotent(self) -> None:
        shipment_id = self._create_shipment()
        self._as(RECIPIENT)
        body = {"comment": "Rechazo repetido", "unchecked_checks": ["contentsMatchRequest"]}

        first = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json=body,
            headers={"Idempotency-Key": "return-e2e-1"},
        )
        second = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json=body,
            headers={"Idempotency-Key": "return-e2e-1"},
        )

        self.assertEqual(200, first.status_code, first.text)
        self.assertEqual(200, second.status_code, second.text)
        with self.Session() as db:
            records = db.scalars(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            ).all()
            self.assertEqual(1, len(records))

    def _reject_shipment(self, shipment_id: UUID) -> None:
        self._as(RECIPIENT)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion",
            json={
                "comment": "Devolución para prueba de QR",
                "unchecked_checks": ["packagingIntact"],
            },
        )
        self.assertEqual(200, response.status_code, response.text)

    def _generate_return_qr(self, shipment_id: UUID):
        self._as(RECIPIENT)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion-qr",
            json={
                "latitude": 4.6521,
                "longitude": -74.0512,
                "accuracy_m": 12.5,
            },
        )
        if response.status_code == 200:
            self.return_tokens[shipment_id] = response.json()["token"]
        return response

    def test_generate_return_qr_persists_location_and_date(self) -> None:
        shipment_id = self._create_shipment()
        self._reject_shipment(shipment_id)

        response = self._generate_return_qr(shipment_id)

        self.assertEqual(200, response.status_code, response.text)
        data = response.json()
        self.assertEqual("EC1_DEVOLUCION", json.loads(data["payload"])["tipo"])
        self.assertEqual(str(shipment_id), json.loads(data["payload"])["envio"]["id"])
        self.assertEqual("DEVOLUCION", data["status"])
        self.assertTrue(data["generated_at"])
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            self.assertIsNotNone(record.qr_generated_at)
            self.assertAlmostEqual(float(record.qr_latitude), 4.6521, places=6)
            self.assertAlmostEqual(float(record.qr_longitude), -74.0512, places=6)
            self.assertAlmostEqual(float(record.qr_accuracy_m), 12.5, places=2)

    def test_carrier_accepts_return_after_qr_scan(self) -> None:
        shipment_id = self._create_shipment(transportador_id=CARRIER_ID)
        self._reject_shipment(shipment_id)
        generated = self._generate_return_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)

        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/aceptar-devolucion",
            headers={"Idempotency-Key": "return-accept-1"},
            json={"token": self.return_tokens[shipment_id]},
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("DEVOLUCION_EN_TRANSITO", response.json()["status"])
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            self.assertIsNotNone(record.accepted_at)
            self.assertEqual(CARRIER_ID, record.carrier_id)
            history = db.scalars(
                select(ShipmentStatusHistory)
                .where(ShipmentStatusHistory.shipment_id == shipment_id)
                .order_by(ShipmentStatusHistory.occurred_at.desc())
            ).first()
            self.assertIsNotNone(history)
            self.assertEqual("DEVOLUCION_EN_TRANSITO", history.to_status)
            self.assertEqual("return_accept", history.operation)

    def test_cannot_accept_return_without_qr(self) -> None:
        shipment_id = self._create_shipment(transportador_id=CARRIER_ID)
        self._reject_shipment(shipment_id)

        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/aceptar-devolucion"
        )

        self.assertEqual(409, response.status_code)

    def test_cannot_accept_expired_return_qr(self) -> None:
        shipment_id = self._create_shipment(transportador_id=CARRIER_ID)
        self._reject_shipment(shipment_id)
        generated = self._generate_return_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            assert record is not None
            record.qr_generated_at = datetime.now(timezone.utc) - timedelta(minutes=16)
            record.return_qr_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()

        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/aceptar-devolucion",
            json={"token": self.return_tokens.get(shipment_id)},
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("QR de devolución expiró", response.json()["detail"])

    def test_only_assigned_carrier_can_accept_return(self) -> None:
        shipment_id = self._create_shipment(transportador_id=CARRIER_ID)
        self._reject_shipment(shipment_id)
        generated = self._generate_return_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)

        self._as(OTHER_CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/aceptar-devolucion",
            json={"token": self.return_tokens.get(shipment_id)},
        )

        self.assertEqual(403, response.status_code)

    def test_generate_qr_requires_pending_return(self) -> None:
        shipment_id = self._create_shipment()

        response = self._generate_return_qr(shipment_id)

        self.assertEqual(409, response.status_code)

    def _accepted_return(self) -> UUID:
        shipment_id = self._create_shipment(transportador_id=CARRIER_ID)
        self._reject_shipment(shipment_id)
        generated = self._generate_return_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)
        self._as(CARRIER)
        accepted = self.client.post(
            f"/api/v1/shipments/{shipment_id}/aceptar-devolucion",
            json={"token": self.return_tokens[shipment_id]},
        )
        self.assertEqual(200, accepted.status_code, accepted.text)
        return shipment_id

    def _generate_return_delivery_qr(self, shipment_id: UUID):
        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion-entrega-qr",
            json={
                "latitude": 4.6602,
                "longitude": -74.0603,
                "accuracy_m": 8.0,
            },
        )
        if response.status_code == 200:
            self.return_delivery_tokens[shipment_id] = response.json()["token"]
        return response

    def test_generate_return_delivery_qr_persists_location_and_date(self) -> None:
        shipment_id = self._accepted_return()

        response = self._generate_return_delivery_qr(shipment_id)

        self.assertEqual(200, response.status_code, response.text)
        data = response.json()
        payload = json.loads(data["payload"])
        self.assertEqual("EC1_DEVOLUCION_ENTREGA", payload["tipo"])
        self.assertEqual(str(shipment_id), payload["envio"]["id"])
        self.assertEqual("DEVOLUCION_EN_TRANSITO", data["status"])
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            self.assertIsNotNone(record.delivery_qr_generated_at)
            self.assertAlmostEqual(float(record.delivery_qr_latitude), 4.6602, places=6)
            self.assertAlmostEqual(float(record.delivery_qr_longitude), -74.0603, places=6)
            self.assertAlmostEqual(float(record.delivery_qr_accuracy_m), 8.0, places=2)

    def test_sender_receives_return_after_qr_scan(self) -> None:
        shipment_id = self._accepted_return()
        generated = self._generate_return_delivery_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)

        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recibir-devolucion",
            headers={"Idempotency-Key": "return-received-1"},
            json={"token": self.return_delivery_tokens[shipment_id]},
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("DEVOLUCION_RECIBIDA", response.json()["status"])
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            self.assertIsNotNone(record.received_at)
            self.assertEqual(SENDER_ID, record.received_by)
            history = db.scalars(
                select(ShipmentStatusHistory)
                .where(ShipmentStatusHistory.shipment_id == shipment_id)
                .order_by(ShipmentStatusHistory.occurred_at.desc())
            ).first()
            self.assertIsNotNone(history)
            self.assertEqual("DEVOLUCION_RECIBIDA", history.to_status)
            self.assertEqual("return_received", history.operation)

    def test_sender_cannot_receive_expired_return_delivery_qr(self) -> None:
        shipment_id = self._accepted_return()
        generated = self._generate_return_delivery_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)
        with self.Session() as db:
            record = db.scalar(
                select(ShipmentReturn).where(ShipmentReturn.shipment_id == shipment_id)
            )
            self.assertIsNotNone(record)
            assert record is not None
            record.delivery_qr_generated_at = datetime.now(timezone.utc) - timedelta(minutes=16)
            record.return_delivery_qr_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()

        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recibir-devolucion",
            json={"token": self.return_delivery_tokens.get(shipment_id)},
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("QR de entrega de la devolución expiró", response.json()["detail"])

    def test_sender_cannot_receive_without_delivery_qr(self) -> None:
        shipment_id = self._accepted_return()

        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recibir-devolucion"
        )

        self.assertEqual(409, response.status_code)

    def test_only_assigned_carrier_can_generate_delivery_qr(self) -> None:
        shipment_id = self._accepted_return()

        self._as(OTHER_CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/devolucion-entrega-qr",
            json={"latitude": 4.66, "longitude": -74.06},
        )

        self.assertEqual(403, response.status_code)

    def test_only_sender_can_receive_return(self) -> None:
        shipment_id = self._accepted_return()
        generated = self._generate_return_delivery_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)

        self._as(OTHER_USER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recibir-devolucion",
            json={"token": self.return_delivery_tokens.get(shipment_id)},
        )

        self.assertEqual(403, response.status_code)

    def test_sender_can_close_return_received(self) -> None:
        shipment_id = self._accepted_return()
        generated = self._generate_return_delivery_qr(shipment_id)
        self.assertEqual(200, generated.status_code, generated.text)

        self._as(SENDER)
        received = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recibir-devolucion",
            json={"token": self.return_delivery_tokens[shipment_id]},
        )
        self.assertEqual(200, received.status_code, received.text)

        closed = self.client.post(f"/api/v1/shipments/{shipment_id}/cerrar")

        self.assertEqual(200, closed.status_code, closed.text)
        self.assertEqual("CERRADO", closed.json()["status"])
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            self.assertIsNotNone(shipment)
            self.assertEqual("CERRADO", shipment.estado)
            history = db.scalars(
                select(ShipmentStatusHistory)
                .where(ShipmentStatusHistory.shipment_id == shipment_id)
                .order_by(ShipmentStatusHistory.occurred_at.desc())
            ).first()
            self.assertIsNotNone(history)
            self.assertEqual("CERRADO", history.to_status)
            self.assertEqual("close", history.operation)


if __name__ == "__main__":
    unittest.main()
