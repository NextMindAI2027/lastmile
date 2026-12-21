import unittest
from datetime import UTC, datetime, timedelta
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
from app.chat.models import ChatMessageRecord
from app.commissions.models import CommissionAccount, CommissionSettlement, CommissionSettlementItem
from app.db.session import get_db
from app.main import app
from app.rates.models import RateManagementSettings
from app.shipments.models import ShipmentContact, ShipmentRecord, ShipmentStatusHistory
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
    email="sender@deliverychat.test",
    name="Remitente",
    role="remitente",
    is_admin=False,
)
RECIPIENT = AuthenticatedUser(
    id=str(RECIPIENT_ID),
    email="recipient@deliverychat.test",
    name="Destinatario",
    role="receptor",
    is_admin=False,
)

RECEPTION_CHECKLIST = {
    "packaging_intact": True,
    "declared_weight_matches": True,
    "security_seals_intact": True,
    "contents_match_request": True,
}
RECEPTION_SIGNATURE = "data:image/png;base64,AAAA"

CARRIER = AuthenticatedUser(
    id=str(CARRIER_ID),
    email="carrier@deliverychat.test",
    name="Transportador",
    role="transportista",
    is_admin=False,
)


class DeliveryChatTests(unittest.TestCase):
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
            ChatMessageRecord.__table__,
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
            RateManagementSettings.__table__,
            CommissionAccount.__table__,
            CommissionSettlement.__table__,
            CommissionSettlementItem.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: RECIPIENT
        for target, value in (
            ("app.shipments.router.elapsed_since_previous_transition", None),
            ("app.shipments.router.pickup_to_delivery_seconds", None),
            ("app.shipments.router.record_carrier_delivery_delay", None),
            ("app.shipments.router.store_reception_evidence", []),
        ):
            patcher = patch(target, return_value=value)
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
        estado: str = "EN_TRANSITO",
        receptor_no_registrado: bool = False,
    ) -> UUID:
        now = datetime.now(UTC)
        shipment = ShipmentRecord(
            id=uuid4(),
            nombre_resp_remitente="Remitente",
            empresa_remitente="Empresa",
            dir_recogida="Origen",
            hora_recogida=now,
            prioridad="normal",
            hora_entrega_sugerida=now + timedelta(hours=2),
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
            estado=estado,
            hora_recogida_real=now - timedelta(minutes=30),
            created_at=now,
            updated_at=now,
            remitente_id=SENDER_ID,
            destinatario_id=None if receptor_no_registrado else RECIPIENT_ID,
            receptor_no_registrado=receptor_no_registrado,
            transportador_id=CARRIER_ID,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def _messages(self, shipment_id: UUID) -> list[ChatMessageRecord]:
        with self.Session() as db:
            return list(
                db.scalars(
                    select(ChatMessageRecord)
                    .where(ChatMessageRecord.shipment_id == shipment_id)
                    .order_by(ChatMessageRecord.created_at.asc())
                )
            )

    def _assert_delivery_message(
        self,
        shipment_id: UUID,
        message: ChatMessageRecord,
    ) -> None:
        body = message.body
        self.assertIn(f"El envío {str(shipment_id).split('-', 1)[0].upper()}", body)
        self.assertIn("fue entregado el", body)
        self.assertIn("(hora Colombia)", body)
        self.assertIn(
            f"/app/confirmacionexitosa?shipmentId={shipment_id}",
            body,
        )
        self.assertEqual(CARRIER_ID, message.author_id)
        self.assertEqual([], message.attachments)

    def test_reception_posts_one_delivery_message(self) -> None:
        shipment_id = self._create_shipment()
        headers = {"Idempotency-Key": "delivery-chat-reception"}
        for _ in range(2):
            response = self.client.post(
                f"/api/v1/shipments/{shipment_id}/entregar",
                headers=headers,
                json={
                    "observacion": "Entregado en portería",
                    "checklist": RECEPTION_CHECKLIST,
                    "signature_data_url": RECEPTION_SIGNATURE,
                },
            )
            self.assertEqual(200, response.status_code, response.text)

        messages = self._messages(shipment_id)
        self.assertEqual(1, len(messages))
        self._assert_delivery_message(shipment_id, messages[0])
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
        self.assertIsNotNone(shipment)
        self.assertEqual(shipment.hora_entrega_real, messages[0].created_at)

    def test_reception_accepts_checklist_without_security_seals(self) -> None:
        shipment_id = self._create_shipment()
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={
                "checklist": {
                    "packaging_intact": True,
                    "declared_weight_matches": True,
                    "contents_match_request": True,
                },
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("ENTREGADO", response.json()["status"])

    def test_reception_requires_remaining_checklist_items(self) -> None:
        shipment_id = self._create_shipment()
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={
                "checklist": {
                    "packaging_intact": True,
                    "declared_weight_matches": False,
                    "contents_match_request": True,
                },
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(422, response.status_code)

    def test_reception_requires_checklist_and_signature(self) -> None:
        shipment_id = self._create_shipment()

        missing = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={"observacion": "Sin evidencia"},
        )
        self.assertEqual(422, missing.status_code)

        unchecked = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={
                "checklist": {**RECEPTION_CHECKLIST, "packaging_intact": False},
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(422, unchecked.status_code)

        unsigned = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={"checklist": RECEPTION_CHECKLIST},
        )
        self.assertEqual(422, unsigned.status_code)

    def test_expired_delivery_qr_is_rejected(self) -> None:
        shipment_id = self._create_shipment()
        expired_at = datetime.now(UTC) - timedelta(minutes=16)

        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
                "delivery_qr_generated_at": expired_at.isoformat(),
            },
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("QR de entrega expiró", response.json()["detail"])
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            self.assertIsNotNone(shipment)
            self.assertEqual("EN_TRANSITO", shipment.estado)

    def test_fresh_delivery_qr_is_accepted(self) -> None:
        shipment_id = self._create_shipment()
        fresh_at = datetime.now(UTC) - timedelta(minutes=5)

        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/entregar",
            json={
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
                "delivery_qr_generated_at": fresh_at.isoformat(),
            },
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("ENTREGADO", response.json()["status"])

    def test_third_party_delivery_posts_one_message(self) -> None:
        shipment_id = self._create_shipment(receptor_no_registrado=True)
        self._as(CARRIER)
        headers = {"Idempotency-Key": "delivery-chat-third-party"}
        for _ in range(2):
            response = self.client.post(
                f"/api/v1/shipments/{shipment_id}/entregar-tercero",
                headers=headers,
                json={
                    "recipient_name": "Receptor Externo",
                    "recipient_document": "123456789",
                    "recipient_phone": "3001234567",
                    "recipient_relationship": "Familia",
                    "signature_data_url": "data:image/png;base64,AAAA",
                },
            )
            self.assertEqual(200, response.status_code, response.text)

        messages = self._messages(shipment_id)
        self.assertEqual(1, len(messages))
        self._assert_delivery_message(shipment_id, messages[0])

    def test_group_reception_posts_only_for_new_deliveries(self) -> None:
        delivered_shipment_id = self._create_shipment(estado="ENTREGADO")
        new_shipment_id = self._create_shipment()
        route_id = uuid4()
        recipient_id = uuid4()
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add(
                ShippingRoute(
                    id=route_id,
                    code="RUTA-DCHAT",
                    sender_id=SENDER_ID,
                    status="PENDIENTE_RECOGIDA",
                    carrier_id=CARRIER_ID,
                    origin_department="Cundinamarca",
                    origin_city="Bogota",
                    origin_address_line="Calle 100 # 15-20",
                    created_at=now,
                    updated_at=now,
                )
            )
            db.add(
                ShippingRouteRecipient(
                    id=recipient_id,
                    route_id=route_id,
                    name="Destinatario",
                    department="Cundinamarca",
                    city="Bogota",
                    address_line="Carrera 15 # 80-20",
                    position=0,
                    created_at=now,
                )
            )
            db.add_all(
                [
                    ShippingRoutePackage(
                        id=uuid4(),
                        route_id=route_id,
                        recipient_id=recipient_id,
                        shipment_id=delivered_shipment_id,
                        position=0,
                        created_at=now,
                    ),
                    ShippingRoutePackage(
                        id=uuid4(),
                        route_id=route_id,
                        recipient_id=recipient_id,
                        shipment_id=new_shipment_id,
                        position=1,
                        created_at=now,
                    ),
                ]
            )
            db.commit()

        response = self.client.post(
            "/api/v1/shipments/entregar-grupal",
            json={
                "route_id": str(route_id),
                "recipient_id": str(recipient_id),
                "shipment_ids": [str(delivered_shipment_id), str(new_shipment_id)],
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(200, response.status_code, response.text)

        self.assertEqual([], self._messages(delivered_shipment_id))
        messages = self._messages(new_shipment_id)
        self.assertEqual(1, len(messages))
        self._assert_delivery_message(new_shipment_id, messages[0])
