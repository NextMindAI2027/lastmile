from __future__ import annotations

import json
import unittest
from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.commissions.models import (
    CommissionAccount,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.core.config import settings
from app.db.session import get_db
from app.events.models import StoredEvent
from app.geo import service as geo_service
from app.locations.models import City, Country
from app.main import app
from app.rates.models import RateManagementSettings
from app.ratings.models import ShipmentRatingRecord
from app.shipments.models import (
    AddressRecord,
    BidRecord,
    ShipmentAddress,
    ShipmentAttachment,
    ShipmentContact,
    ShipmentPickupHandover,
    ShipmentRecord,
    ShipmentStatusHistory,
)
from app.shipping_routes.models import ShippingRoutePackage

RECEPTOR_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_RECEPTOR_ID = UUID("22222222-2222-4222-8222-222222222222")
SENDER_ID = UUID("33333333-3333-4333-8333-333333333333")
CARRIER_ID = UUID("44444444-4444-4444-8444-444444444444")
OTHER_CARRIER_ID = UUID("55555555-5555-4555-8555-555555555555")

EVIDENCE_DATA_URL = "data:image/png;base64,AAAA"


def make_auth_user(user_id: UUID, role: str, email: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=email,
        name=f"Usuario {role}",
        role=role,
        is_admin=False,
    )


RECEPTOR = make_auth_user(RECEPTOR_ID, "receptor", "receptor@reverse.test")
SENDER = make_auth_user(SENDER_ID, "remitente", "sender@reverse.test")
CARRIER = make_auth_user(CARRIER_ID, "transportista", "carrier@reverse.test")


class ReverseLogisticsEndpointTests(unittest.TestCase):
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
            StoredEvent.__table__,
            AddressRecord.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentAddress.__table__,
            ShipmentAttachment.__table__,
            ShipmentPickupHandover.__table__,
            ShipmentStatusHistory.__table__,
            ShippingRoutePackage.__table__,
            ShipmentRatingRecord.__table__,
            BidRecord.__table__,
            ChatMessageRecord.__table__,
            RateManagementSettings.__table__,
            CommissionAccount.__table__,
            CommissionSettlement.__table__,
            CommissionSettlementItem.__table__,
            CommissionVasUsage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add_all(
                [
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    AccountType(id=2, name="Premium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(
                        code="BOG",
                        country_code="CO",
                        name="Bogotá",
                        is_active=True,
                        created_at=now,
                    ),
                ]
            )
            for user_id, role, email, name in (
                (RECEPTOR_ID, "destinatario", "receptor@reverse.test", "Receptor Solicitante"),
                (OTHER_RECEPTOR_ID, "destinatario", "otro@reverse.test", "Otro Receptor"),
                (SENDER_ID, "remitente", "sender@reverse.test", "Remitente"),
                (CARRIER_ID, "transportista", "carrier@reverse.test", "Transportista"),
                (OTHER_CARRIER_ID, "transportista", "other-carrier@reverse.test", "Otro Transportista"),
            ):
                db.add(
                    AppUser(
                        id=user_id,
                        email=email,
                        name=name,
                        password_hash="x",
                        role=role,
                        company="",
                        phone="3001234567",
                        address="Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                        city="Bogotá",
                        country="Colombia",
                        city_id="BOG",
                        usage_type="personal",
                        account_type_id=1,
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
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        patcher = patch("app.shipments.router.notify_shipment_transition")
        patcher.start()
        self.addCleanup(patcher.stop)
        patcher_elapsed = patch(
            "app.shipments.router.elapsed_since_previous_transition",
            return_value=None,
        )
        patcher_elapsed.start()
        self.addCleanup(patcher_elapsed.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _payload(self, **overrides) -> dict:
        payload = {
            "service_type": "LOGISTICA_INVERSA",
            "description": "Caja para recoger",
            "cargo_nature": "Paquetería",
            "weight_kg": 2.5,
            "origin_address": "Calle 10 # 20-30, Bogotá D.C., Cundinamarca",
            "origin_address_data": {
                "country_code": "CO",
                "department": "Cundinamarca",
                "city": "Bogotá D.C.",
                "address_line": "Calle 10 # 20-30",
            },
            "origin_contact": "Receptor Solicitante",
            "origin_phone": "3001234567",
            "destination_address": "Carrera 5 # 6-7, Bogotá D.C., Cundinamarca",
            "destination_address_data": {
                "country_code": "CO",
                "department": "Cundinamarca",
                "city": "Bogotá D.C.",
                "address_line": "Carrera 5 # 6-7",
            },
            "destination_contact": "Receptor Solicitante",
            "destination_phone": "3007654321",
            "destination_email": "receptor@reverse.test",
            "payment_timing": "contra_entrega",
            "payment_method": "efectivo",
        }
        payload.update(overrides)
        return payload

    def test_receptor_creates_reverse_logistics_request(self) -> None:
        self._as(RECEPTOR)
        response = self.client.post("/api/v1/shipments", json=self._payload())

        self.assertEqual(201, response.status_code, response.text)
        body = response.json()
        self.assertEqual("LOGISTICA_INVERSA", body["service_type"])
        self.assertEqual("EN_PUJA", body["status"])
        self.assertEqual(str(RECEPTOR_ID), body["sender_id"])
        self.assertEqual(str(RECEPTOR_ID), body["recipient_id"])
        with self.Session() as db:
            record = db.get(ShipmentRecord, UUID(body["id"]))
            self.assertIsNotNone(record)
            assert record is not None
            self.assertEqual("LOGISTICA_INVERSA", record.service_type)
            self.assertEqual(RECEPTOR_ID, record.remitente_id)
            self.assertEqual(RECEPTOR_ID, record.destinatario_id)
            self.assertFalse(record.receptor_no_registrado)
            contact = db.get(ShipmentContact, record.id)
            self.assertIsNotNone(contact)
            assert contact is not None
            self.assertEqual("receptor@reverse.test", contact.destination_email)

    def test_reverse_logistics_rejects_other_or_unregistered_destination(self) -> None:
        self._as(RECEPTOR)
        other_payload = self._payload(
            destination_email="otro@reverse.test",
            destination_contact="Otro Receptor",
        )
        other_response = self.client.post("/api/v1/shipments", json=other_payload)
        self.assertEqual(422, other_response.status_code)

        unregistered_payload = self._payload(
            destination_email="",
            destination_contact="Destinatario Externo",
            destination_phone="3009999999",
        )
        unregistered_response = self.client.post("/api/v1/shipments", json=unregistered_payload)
        self.assertEqual(422, unregistered_response.status_code)

    def test_self_destination_uses_gps_when_address_geofence_fails(self) -> None:
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        payload = self._payload(
            destination_email="receptor@reverse.test",
            destination_contact="Receptor Solicitante",
            destination_latitude=4.6521,
            destination_longitude=-74.0512,
            destination_accuracy_m=10.0,
        )
        self._as(RECEPTOR)
        with (
            patch(
                "app.geo.service.geocode_address",
                side_effect=geo_service.GeoEasyServiceError("sin red"),
            ),
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ) as store,
        ):
            response = self.client.post("/api/v1/shipments", json=payload)
        self.assertEqual(201, response.status_code, response.text)
        self.assertTrue(store.called)
        args = store.call_args.args
        self.assertAlmostEqual(4.6521, float(args[2]), places=6)
        self.assertAlmostEqual(-74.0512, float(args[3]), places=6)

    def test_only_receptor_can_create_reverse_logistics_request(self) -> None:
        self._as(SENDER)
        sender_response = self.client.post("/api/v1/shipments", json=self._payload())
        self.assertEqual(403, sender_response.status_code)

        self._as(RECEPTOR)
        standard_response = self.client.post(
            "/api/v1/shipments",
            json=self._payload(service_type="ESTANDAR"),
        )
        self.assertEqual(403, standard_response.status_code)

    def _create_reverse_shipment(self, *, status: str = "PENDIENTE_RECOGIDA") -> UUID:
        now = datetime.now(UTC)
        shipment = ShipmentRecord(
            id=uuid4(),
            nombre_resp_remitente="Receptor Solicitante",
            empresa_remitente="",
            dir_recogida="Calle 10 # 20-30, Bogotá D.C., Cundinamarca",
            hora_recogida=now,
            prioridad="MISMO_DIA",
            peso_kg=Decimal("2.50"),
            alto_cm=Decimal("10.00"),
            ancho_cm=Decimal("10.00"),
            largo_cm=Decimal("10.00"),
            descripcion_contenido="Caja logística inversa",
            nota_paquete="",
            nombre_resp_destino="Receptor Solicitante",
            empresa_destino="",
            hora_recibo_desde=now,
            hora_recibo_hasta=now,
            dir_entrega="Carrera 5 # 6-7, Bogotá D.C., Cundinamarca",
            estado=status,
            service_type="LOGISTICA_INVERSA",
            created_at=now,
            updated_at=now,
            remitente_id=RECEPTOR_ID,
            destinatario_id=RECEPTOR_ID,
            transportador_id=CARRIER_ID,
            receptor_no_registrado=False,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def _pickup_payload(self, **overrides) -> dict:
        payload = {
            "photo_data_urls": [EVIDENCE_DATA_URL],
            "signature_data_url": EVIDENCE_DATA_URL,
            "handover_person_name": "Tercero Entrega",
            "handover_person_document": "CC 12345678",
            "handover_person_phone": "3001112233",
            "handover_party_type": "tercero",
            "observation": "Entrega en portería",
            "latitude": 4.6521,
            "longitude": -74.0512,
            "accuracy_m": 12.0,
        }
        payload.update(overrides)
        return payload

    def test_autonomous_pickup_stores_evidence_and_handover_tercero(self) -> None:
        shipment_id = self._create_reverse_shipment()
        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(),
            headers={"Idempotency-Key": "reverse-pickup-test-1"},
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("EN_TRANSITO", response.json()["status"])
        self.assertEqual("LOGISTICA_INVERSA", response.json()["service_type"])
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            self.assertIsNotNone(shipment)
            assert shipment is not None
            self.assertEqual("EN_TRANSITO", shipment.estado)
            self.assertIsNotNone(shipment.hora_recogida_real)
            self.assertIsNotNone(shipment.recogida_evidencia_at)
            self.assertIsNotNone(shipment.pickup_validated_at)
            self.assertEqual("Entrega en portería", shipment.observacion_recogida)
            handover = db.scalar(
                select(ShipmentPickupHandover).where(
                    ShipmentPickupHandover.shipment_id == shipment_id
                )
            )
            self.assertIsNotNone(handover)
            assert handover is not None
            self.assertEqual("tercero", handover.party_type)
            self.assertEqual("Tercero Entrega", handover.name)
            self.assertEqual("CC 12345678", handover.document)
            self.assertEqual(CARRIER_ID, handover.recorded_by_id)
            kinds = set(
                db.scalars(
                    select(ShipmentAttachment.kind).where(
                        ShipmentAttachment.shipment_id == shipment_id
                    )
                ).all()
            )
            self.assertEqual({"foto_recogida", "firma_recogida"}, kinds)
            history = db.scalar(
                select(ShipmentStatusHistory)
                .where(ShipmentStatusHistory.shipment_id == shipment_id)
                .order_by(ShipmentStatusHistory.occurred_at.desc())
            )
            self.assertIsNotNone(history)
            assert history is not None
            self.assertEqual("reverse_pickup", history.operation)
            self.assertIn("Tercero", history.observation or "")

        handover_response = self.client.get(
            f"/api/v1/shipments/{shipment_id}/pickup-handover"
        )
        self.assertEqual(200, handover_response.status_code, handover_response.text)
        self.assertEqual("tercero", handover_response.json()["party_type"])
        self.assertEqual("CC 12345678", handover_response.json()["document"])

    def test_autonomous_pickup_validates_actor_state_and_evidence(self) -> None:
        shipment_id = self._create_reverse_shipment()

        self._as(RECEPTOR)
        forbidden = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(),
        )
        self.assertEqual(403, forbidden.status_code)

        self._as(make_auth_user(OTHER_CARRIER_ID, "transportista", "other-carrier@reverse.test"))
        other_carrier = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(),
        )
        self.assertEqual(403, other_carrier.status_code)

        self._as(CARRIER)
        missing_photo = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(photo_data_urls=[]),
        )
        self.assertEqual(422, missing_photo.status_code)
        missing_signature = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(signature_data_url=""),
        )
        self.assertEqual(422, missing_signature.status_code)

        qr_blocked = self.client.post(
            f"/api/v1/shipments/{shipment_id}/pickup-qr",
        )
        self.assertEqual(409, qr_blocked.status_code)
        evidence_blocked = self.client.post(
            f"/api/v1/shipments/{shipment_id}/evidencia-recogida",
            json={
                "photo_data_urls": [EVIDENCE_DATA_URL],
                "latitude": 4.6521,
                "longitude": -74.0512,
            },
        )
        self.assertEqual(409, evidence_blocked.status_code)

    def test_autonomous_pickup_only_for_reverse_shipments(self) -> None:
        shipment_id = self._create_reverse_shipment()
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            assert shipment is not None
            shipment.service_type = "ESTANDAR"
            db.commit()
        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/recogida-autonoma",
            json=self._pickup_payload(),
        )
        self.assertEqual(409, response.status_code)

    def test_receptor_creator_sees_reverse_request_in_visible_list(self) -> None:
        self._as(RECEPTOR)
        created = self.client.post("/api/v1/shipments", json=self._payload())
        self.assertEqual(201, created.status_code, created.text)
        shipment_id = created.json()["id"]

        visible = self.client.get("/api/v1/shipments/visible")
        self.assertEqual(200, visible.status_code, visible.text)
        rows = visible.json()
        match = next((row for row in rows if row["id"] == shipment_id), None)
        self.assertIsNotNone(match)
        self.assertEqual("LOGISTICA_INVERSA", match["service_type"])

    def test_bid_and_accept_reuse_standard_flow(self) -> None:
        self._as(RECEPTOR)
        created = self.client.post("/api/v1/shipments", json=self._payload())
        self.assertEqual(201, created.status_code, created.text)
        shipment_id = created.json()["id"]

        self._as(CARRIER)
        bid = self.client.post(
            "/api/v1/bids",
            json={
                "shipment_id": shipment_id,
                "monto": 50000,
                "moneda": "COP",
                "tiempo_entrega": "2 horas",
                "nota": "Puja logística inversa",
                "servicios": [],
            },
        )
        self.assertEqual(201, bid.status_code, bid.text)

        self._as(RECEPTOR)
        accepted = self.client.post(f"/api/v1/bids/{bid.json()['id']}/accept")
        self.assertEqual(200, accepted.status_code, accepted.text)
        visible = self.client.get("/api/v1/shipments/visible")
        self.assertEqual(200, visible.status_code, visible.text)
        row = next(item for item in visible.json() if item["id"] == shipment_id)
        self.assertEqual("PENDIENTE_RECOGIDA", row["status"])
        self.assertEqual(str(CARRIER_ID), row["carrier_id"])


if __name__ == "__main__":
    unittest.main()
