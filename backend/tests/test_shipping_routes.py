import json
import tempfile
import unittest
from datetime import UTC, datetime
from pathlib import Path
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.alarms.models import SystemAlarm
from app.auth.models import AccountType, AppUser, UserRegistrationLocation
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.core.config import settings
from app.commissions.models import (
    CommissionAccount,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.db.session import get_db
from app.geo.models import GeolocationZone, UserGeolocationZone
from app.locations.models import City, Country
from app.main import app
from app.rates.models import RateManagementSettings
from app.shipments.models import (
    AddressRecord,
    ShipmentAddress,
    ShipmentAttachment,
    ShipmentContact,
    ShipmentRecord,
    ShipmentReturn,
    ShipmentStatusHistory,
)
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRouteBid,
    ShippingRouteBidDelivery,
    ShippingRouteBidTrip,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)

SENDER_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
RECIPIENT_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
OTHER_RECIPIENT_ID = UUID("cccccccc-cccc-4ccc-8ccc-cccccccccccc")
CARRIER_ID = UUID("dddddddd-dddd-4ddd-8ddd-dddddddddddd")
OTHER_USER_ID = UUID("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")

RECEPTION_CHECKLIST = {
    "packaging_intact": True,
    "declared_weight_matches": True,
    "security_seals_intact": True,
    "contents_match_request": True,
}
RECEPTION_SIGNATURE = "data:image/png;base64,AAAA"


def make_user(
    user_id: UUID,
    role: str,
    name: str,
    usage_type: str = "personal",
) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{user_id}@example.com",
        name=name,
        role=role,
        is_admin=False,
        usage_type=usage_type,
    )


SENDER = make_user(SENDER_ID, "remitente", "Remitente Ruta", "empresarial")
RECIPIENT = make_user(RECIPIENT_ID, "receptor", "Destinatario Ruta")
OTHER_RECIPIENT = make_user(OTHER_RECIPIENT_ID, "receptor", "Otro Destinatario")
CARRIER = make_user(CARRIER_ID, "transportista", "Transportador Ruta")
OTHER_USER = make_user(OTHER_USER_ID, "receptor", "Usuario Ajeno")


class ShippingRouteEndpointTests(unittest.TestCase):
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
            UserRegistrationLocation.__table__,
            GeolocationZone.__table__,
            UserGeolocationZone.__table__,
            SystemAlarm.__table__,
            AddressRecord.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentAddress.__table__,
            ShipmentAttachment.__table__,
            ShipmentStatusHistory.__table__,
            ShipmentReturn.__table__,
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
            ShippingRouteBid.__table__,
            ShippingRouteBidTrip.__table__,
            ShippingRouteBidDelivery.__table__,
            ChatMessageRecord.__table__,
            RateManagementSettings.__table__,
            CommissionAccount.__table__,
            CommissionSettlement.__table__,
            CommissionSettlementItem.__table__,
            CommissionVasUsage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(UTC)
        with self.Session() as db:
            for user_id, role, name, email in (
                (SENDER_ID, "remitente", "Remitente Ruta", "sender@routecheck.test"),
                (RECIPIENT_ID, "destinatario", "Destinatario Ruta", "recipient@routecheck.test"),
                (OTHER_RECIPIENT_ID, "destinatario", "Otro Destinatario", "other@routecheck.test"),
                (CARRIER_ID, "transportista", "Transportador Ruta", "carrier@routecheck.test"),
                (OTHER_USER_ID, "destinatario", "Usuario Ajeno", "stranger@routecheck.test"),
            ):
                db.add(
                    AppUser(
                        id=user_id,
                        email=email,
                        name=name,
                        password_hash="x",
                        role=role,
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
                        usage_type="empresarial" if user_id == SENDER_ID else "personal",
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
        pickup_patcher = patch(
            "app.shipments.router.pickup_to_delivery_seconds",
            return_value=None,
        )
        pickup_patcher.start()
        self.addCleanup(pickup_patcher.stop)
        delay_patcher = patch(
            "app.shipments.router.record_carrier_delivery_delay",
            return_value=None,
        )
        delay_patcher.start()
        self.addCleanup(delay_patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _route_payload(
        self,
        email: str = "recipient@routecheck.test",
        publish: bool | None = None,
    ) -> dict:
        payload = {
            "origin_contact": "Remitente Ruta",
            "origin_phone": "3001234567",
            "origin_address": {
                "country_code": "CO",
                "department": "Cundinamarca",
                "city": "Bogota",
                "address_line": "Calle 100 # 15-20",
            },
            "payment_timing": "contra_entrega",
            "payment_method": "efectivo",
            "recipients": [
                {
                    "recipient_name": "Destinatario Ruta",
                    "recipient_email": email,
                    "recipient_phone": "3007654321",
                    "address": {
                        "country_code": "CO",
                        "department": "Cundinamarca",
                        "city": "Bogota",
                        "address_line": "Carrera 15 # 20-30",
                    },
                    "packages": [
                        {
                            "description": "Viaje ruta 1",
                            "cargo_nature": "Carga Pesada",
                            "weight_kg": 10,
                        },
                        {
                            "description": "Viaje ruta 2",
                            "cargo_nature": "Carga Pesada",
                            "weight_kg": 10,
                        },
                    ],
                }
            ],
        }
        if publish is not None:
            payload["publish"] = publish
        return payload

    def _create_route(self, publish: bool = True) -> dict:
        self._as(SENDER)
        response = self.client.post(
            "/api/v1/shipping-routes",
            json=self._route_payload(publish=publish),
        )
        self.assertEqual(201, response.status_code, response.text)
        return response.json()

    def _create_two_recipient_route(self) -> dict:
        payload = self._route_payload()
        payload["recipients"] = [
            {
                "recipient_name": "Destinatario Ruta",
                "recipient_email": "recipient@routecheck.test",
                "recipient_phone": "3007654321",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Carrera 15 # 20-30",
                },
                "packages": [
                    {
                        "description": "Parada A",
                        "cargo_nature": "Carga Pesada",
                        "weight_kg": 10,
                    }
                ],
            },
            {
                "recipient_name": "Otro Destinatario",
                "recipient_email": "other@routecheck.test",
                "recipient_phone": "3001111111",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Calle 45 # 10-20",
                },
                "packages": [
                    {
                        "description": "Parada B",
                        "cargo_nature": "Carga Pesada",
                        "weight_kg": 8,
                    }
                ],
            },
        ]
        self._as(SENDER)
        response = self.client.post("/api/v1/shipping-routes", json=payload)
        self.assertEqual(201, response.status_code, response.text)
        return response.json()

    def _bid(self, route: dict) -> dict:
        self._as(CARRIER)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/bids",
            json={
                "trips": [
                    {"package_id": package["id"], "amount": 50000}
                    for recipient in route["recipients"]
                    for package in recipient["packages"]
                ],
                "note": "Puja de prueba",
            },
        )
        self.assertEqual(201, response.status_code, response.text)
        return response.json()

    def _issue_pickup_token(
        self,
        route_id: str,
        recipient_id: str,
        shipment_ids: list[str],
    ) -> str:
        self._as(SENDER)
        for shipment_id in shipment_ids:
            evidence = self.client.post(
                f"/api/v1/shipments/{shipment_id}/evidencia-recogida",
                json={
                    "photo_data_url": "data:image/png;base64,AAAA",
                    "latitude": 4.6521,
                    "longitude": -74.0512,
                    "accuracy_m": 12,
                },
            )
            self.assertEqual(200, evidence.status_code, evidence.text)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/pickup-qr"
        )
        self.assertEqual(200, response.status_code, response.text)
        return response.json()["token"]

    def _accept(self, route: dict) -> dict:
        bid = self._bid(route)
        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/bids/{bid['id']}/accept"
        )
        self.assertEqual(200, response.status_code, response.text)
        return bid

    def _shipment_ids(self, route: dict) -> list[str]:
        return [
            package["shipment_id"]
            for recipient in route["recipients"]
            for package in recipient["packages"]
        ]

    def test_recipient_can_view_carrier_photo_and_other_users_cannot(self) -> None:
        route = self._create_route()
        self._accept(route)
        shipment_id = route["recipients"][0]["packages"][0]["shipment_id"]
        with self.Session() as db:
            carrier = db.get(AppUser, CARRIER_ID)
            assert carrier is not None
            carrier.photo_path = "users/USR_carrier.png"
            db.commit()
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as handle:
            handle.write(b"fake-carrier-photo")
            photo_path = Path(handle.name)
        self.addCleanup(lambda: photo_path.unlink(missing_ok=True))
        with patch(
            "app.shipments.router.user_photo_file",
            return_value=(photo_path, "image/png"),
        ):
            self._as(RECIPIENT)
            response = self.client.get(f"/api/v1/shipments/{shipment_id}/carrier-photo")
            self.assertEqual(200, response.status_code, response.text)
            self.assertEqual(b"fake-carrier-photo", response.content)
            self.assertEqual("image/png", response.headers["content-type"])
            self._as(OTHER_USER)
            forbidden = self.client.get(f"/api/v1/shipments/{shipment_id}/carrier-photo")
            self.assertEqual(403, forbidden.status_code)
        with patch("app.shipments.router.user_photo_file", return_value=None):
            self._as(RECIPIENT)
            missing = self.client.get(f"/api/v1/shipments/{shipment_id}/carrier-photo")
            self.assertEqual(404, missing.status_code)

    def test_pickup_evidence_accepts_multiple_photos(self) -> None:
        route = self._create_route()
        self._accept(route)
        shipment_id = route["recipients"][0]["packages"][0]["shipment_id"]
        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/evidencia-recogida",
            json={
                "photo_data_urls": [
                    "data:image/png;base64,AAAA",
                    "data:image/png;base64,BBBB",
                    "data:image/png;base64,CCCC",
                ],
                "latitude": 4.6521,
                "longitude": -74.0512,
                "accuracy_m": 12,
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        with self.Session() as db:
            records = db.scalars(
                select(ShipmentAttachment).where(
                    ShipmentAttachment.shipment_id == UUID(shipment_id),
                    ShipmentAttachment.kind == "foto_recogida",
                )
            ).all()
            self.assertEqual(3, len(records))
            self.assertEqual(3, len({record.stored_name for record in records}))
            self.assertEqual(3, len({record.original_name for record in records}))

    def test_pickup_evidence_requires_at_least_one_photo(self) -> None:
        route = self._create_route()
        self._accept(route)
        shipment_id = route["recipients"][0]["packages"][0]["shipment_id"]
        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipments/{shipment_id}/evidencia-recogida",
            json={
                "photo_data_urls": [],
                "latitude": 4.6521,
                "longitude": -74.0512,
            },
        )
        self.assertEqual(422, response.status_code)

    def test_create_route_requires_registered_recipient(self) -> None:
        self._as(SENDER)
        response = self.client.post(
            "/api/v1/shipping-routes",
            json=self._route_payload("nadie-registrado@routecheck.test"),
        )
        self.assertEqual(422, response.status_code)
        self.assertIn("no tiene una cuenta registrada", response.json()["detail"])

    def test_premium_sender_can_create_route(self) -> None:
        with self.Session() as db:
            sender = db.get(AppUser, SENDER_ID)
            sender.usage_type = "personal"
            sender.account_type_id = 2
            db.commit()
        self._as(make_user(SENDER_ID, "remitente", "Remitente Premium", "personal"))
        response = self.client.post("/api/v1/shipping-routes", json=self._route_payload())
        self.assertEqual(201, response.status_code, response.text)

    def test_personal_sender_without_premium_is_blocked(self) -> None:
        with self.Session() as db:
            sender = db.get(AppUser, SENDER_ID)
            sender.usage_type = "personal"
            sender.account_type_id = 1
            db.commit()
        self._as(make_user(SENDER_ID, "remitente", "Remitente Personal", "personal"))
        response = self.client.post("/api/v1/shipping-routes", json=self._route_payload())
        self.assertEqual(403, response.status_code)
        self.assertIn("Empresarial o cuenta Premium", response.json()["detail"])

    def test_draft_route_can_be_published(self) -> None:
        route = self._create_route(publish=False)
        self.assertEqual("BORRADOR", route["status"])
        self.assertEqual("BORRADOR", route["recipients"][0]["status"])

        self._as(SENDER)
        published = self.client.post(f"/api/v1/shipping-routes/{route['id']}/publish")
        self.assertEqual(200, published.status_code, published.text)
        self.assertEqual("EN_PUJA", published.json()["status"])

    def test_create_and_append_route_persist_declared_value_per_package(self) -> None:
        self._as(SENDER)
        payload = self._route_payload(publish=False)
        payload["recipients"][0]["packages"] = [
            {
                "description": "Paquete A1",
                "cargo_nature": "Paquetería",
                "weight_kg": 10,
                "declared_value": 500000,
                "declared_value_currency": "COP",
            },
            {
                "description": "Paquete A2",
                "cargo_nature": "Paquetería",
                "weight_kg": 10,
                "declared_value": 333333.33,
                "declared_value_currency": "COP",
            },
        ]
        created = self.client.post("/api/v1/shipping-routes", json=payload)
        self.assertEqual(201, created.status_code, created.text)
        route = created.json()

        appended = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/recipients",
            json={
                "recipient_name": "Otro Destinatario",
                "recipient_email": "other@routecheck.test",
                "recipient_phone": "3001111111",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Calle 45 # 10-20",
                },
                "packages": [
                    {
                        "description": "Paquete B1",
                        "cargo_nature": "Paquetería",
                        "weight_kg": 7.5,
                        "declared_value": 250000,
                        "declared_value_currency": "COP",
                    },
                    {
                        "description": "Paquete B2",
                        "cargo_nature": "Paquetería",
                        "weight_kg": 7.5,
                        "declared_value": 125000.50,
                        "declared_value_currency": "COP",
                    },
                ],
            },
        )
        self.assertEqual(200, appended.status_code, appended.text)
        appended_route = appended.json()
        self.assertEqual(2, appended_route["total_recipients"])
        self.assertEqual(4, appended_route["total_packages"])

        with self.Session() as db:
            rows = list(
                db.execute(
                    select(
                        ShipmentRecord.descripcion_contenido,
                        ShipmentRecord.peso_kg,
                        ShipmentRecord.dir_recogida,
                        ShipmentContact.declared_value_amount,
                        ShipmentContact.declared_value_currency,
                    )
                    .join(ShipmentContact, ShipmentContact.shipment_id == ShipmentRecord.id)
                    .where(ShipmentRecord.remitente_id == SENDER_ID)
                )
            )
        stored = {row[0]: row for row in rows}
        expected = {
            "Paquete A1": (Decimal("500000.00"), Decimal("10")),
            "Paquete A2": (Decimal("333333.33"), Decimal("10")),
            "Paquete B1": (Decimal("250000.00"), Decimal("7.5")),
            "Paquete B2": (Decimal("125000.50"), Decimal("7.5")),
        }
        self.assertEqual(len(expected), len(stored))
        for description, (amount, weight) in expected.items():
            row = stored[description]
            self.assertEqual(amount, Decimal(str(row[3])))
            self.assertEqual("COP", row[4])
            self.assertEqual(weight, Decimal(str(row[1])))
            self.assertIn("Calle 100 # 15-20", row[2])
            self.assertNotIn("Carrera 15 # 20-30", row[2])
            self.assertNotIn("Calle 45 # 10-20", row[2])

    def test_append_route_recipient_is_blocked_after_first_bid(self) -> None:
        route = self._create_route()
        self._bid(route)

        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/recipients",
            json={
                "recipient_name": "Otro Destinatario",
                "recipient_email": "other@routecheck.test",
                "recipient_phone": "3001111111",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Calle 45 # 10-20",
                },
                "packages": [
                    {
                        "description": "Parada tardía",
                        "cargo_nature": "Carga Pesada",
                        "weight_kg": 5,
                    }
                ],
            },
        )
        self.assertEqual(409, response.status_code)
        self.assertIn("pujas", response.json()["detail"])

    def test_sender_cannot_pickup_or_deliver_route_packages(self) -> None:
        route = self._create_route()
        self._accept(route)

        self._as(SENDER)
        package_ids = [
            package["id"]
            for recipient in route["recipients"]
            for package in recipient["packages"]
        ]
        pickup = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/packages/action",
            json={"action": "RECOGER", "package_ids": package_ids},
        )
        self.assertEqual(403, pickup.status_code)
        delivery = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/packages/action",
            json={"action": "ENTREGAR", "package_ids": package_ids},
        )
        self.assertEqual(403, delivery.status_code)

    def test_assigned_carrier_can_mark_route_packages_delivered(self) -> None:
        route = self._create_route()
        self._accept(route)
        route_id = route["id"]
        recipient = route["recipients"][0]
        shipment_ids = [pkg["shipment_id"] for pkg in recipient["packages"]]
        package_ids = [pkg["id"] for pkg in recipient["packages"]]
        token = self._issue_pickup_token(route_id, recipient["id"], shipment_ids)

        self._as(CARRIER)
        pickup = self.client.post(
            "/api/v1/shipments/recoger-grupal",
            json={
                "route_id": route_id,
                "recipient_id": recipient["id"],
                "shipment_ids": shipment_ids,
                "carrier_id": str(CARRIER_ID),
                "group_code": f"{route['code']}-P1",
                "token": token,
            },
        )
        self.assertEqual(200, pickup.status_code, pickup.text)

        with patch("app.shipping_routes.router.record_carrier_delivery_delay"):
            delivered = self.client.post(
                f"/api/v1/shipping-routes/{route_id}/packages/action",
                json={"action": "ENTREGAR", "package_ids": package_ids},
            )

        self.assertEqual(200, delivered.status_code, delivered.text)
        self.assertEqual("ENTREGADO", delivered.json()["status"])
        self.assertTrue(
            all(
                package["status"] == "ENTREGADO"
                for package in delivered.json()["recipients"][0]["packages"]
            )
        )

    def test_route_status_aggregates_return_states(self) -> None:
        route = self._create_route()
        self._accept(route)
        shipment_ids = self._shipment_ids(route)
        with self.Session() as db:
            shipments = list(
                db.scalars(
                    select(ShipmentRecord).where(
                        ShipmentRecord.id.in_([UUID(x) for x in shipment_ids])
                    )
                )
            )
            for index, shipment in enumerate(shipments):
                shipment.estado = "DEVOLUCION"
                shipment.destinatario_id = RECIPIENT_ID
                shipment.transportador_id = CARRIER_ID
                db.add(
                    ShipmentReturn(
                        id=uuid4(),
                        shipment_id=shipment.id,
                        recipient_id=RECIPIENT_ID,
                        comment="Devolución de prueba",
                        unchecked_checks="[]",
                        created_at=datetime.now(UTC),
                    )
                )
            db.commit()

        self._as(SENDER)
        response = self.client.get("/api/v1/shipping-routes")
        self.assertEqual(200, response.status_code, response.text)
        current = next(item for item in response.json() if item["id"] == route["id"])
        self.assertEqual("DEVOLUCION", current["status"])
        self.assertEqual("DEVOLUCION", current["recipients"][0]["status"])

        with self.Session() as db:
            for shipment in db.scalars(
                select(ShipmentRecord).where(ShipmentRecord.id.in_([UUID(x) for x in shipment_ids]))
            ):
                shipment.estado = "DEVOLUCION_EN_TRANSITO"
            db.commit()
        current = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route["id"]
        )
        self.assertEqual("DEVOLUCION_EN_TRANSITO", current["status"])

        with self.Session() as db:
            for shipment in db.scalars(
                select(ShipmentRecord).where(ShipmentRecord.id.in_([UUID(x) for x in shipment_ids]))
            ):
                shipment.estado = "DEVOLUCION_RECIBIDA"
            db.commit()
        current = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route["id"]
        )
        self.assertEqual("DEVOLUCION_RECIBIDA", current["status"])

        with self.Session() as db:
            first_shipment = db.scalar(
                select(ShipmentRecord).where(
                    ShipmentRecord.id == UUID(shipment_ids[0])
                )
            )
            first_shipment.estado = "CERRADO"
            db.commit()
        current = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route["id"]
        )
        self.assertEqual("DEVOLUCION_RECIBIDA", current["status"])

    def test_delivery_route_bid_sets_accepted_price_on_each_package(self) -> None:
        route = self._create_route()
        recipient_id = route["recipients"][0]["id"]
        shipment_ids = self._shipment_ids(route)

        self._as(CARRIER)
        bid_response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/bids",
            json={
                "deliveries": [
                    {"recipient_id": recipient_id, "amount": 100000.01},
                ],
                "note": "Puja por destinatario",
            },
        )
        self.assertEqual(201, bid_response.status_code, bid_response.text)
        bid = bid_response.json()

        self._as(SENDER)
        accepted = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/bids/{bid['id']}/accept"
        )
        self.assertEqual(200, accepted.status_code, accepted.text)

        with self.Session() as db:
            shipments = list(
                db.scalars(
                    select(ShipmentRecord).where(
                        ShipmentRecord.id.in_([UUID(value) for value in shipment_ids])
                    )
                )
            )
            self.assertEqual(2, len(shipments))
            amounts = sorted(float(shipment.precio_aceptado) for shipment in shipments)
            self.assertEqual([50000.0, 50000.01], amounts)
            self.assertAlmostEqual(100000.01, sum(amounts), places=2)
            self.assertTrue(all(shipment.moneda == "COP" for shipment in shipments))

    def test_group_pickup_qr_requires_photo_and_gps(self) -> None:
        route = self._create_route()
        self._accept(route)
        recipient_id = route["recipients"][0]["id"]

        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/recipients/{recipient_id}/pickup-qr"
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("foto y el GPS", response.json()["detail"])

    def test_group_return_flow_closes_route(self) -> None:
        route = self._create_route()
        self._accept(route)
        route_id = route["id"]
        recipient_id = route["recipients"][0]["id"]
        shipment_ids = self._shipment_ids(route)
        token = self._issue_pickup_token(route_id, recipient_id, shipment_ids)

        self._as(CARRIER)
        pickup = self.client.post(
            "/api/v1/shipments/recoger-grupal",
            json={
                "route_id": route_id,
                "recipient_id": recipient_id,
                "shipment_ids": shipment_ids,
                "carrier_id": str(CARRIER_ID),
                "group_code": f"{route['code']}-P1",
                "token": token,
            },
        )
        self.assertEqual(200, pickup.status_code, pickup.text)

        self._as(RECIPIENT)
        rejected = self.client.post(
            "/api/v1/shipments/devolucion-grupal",
            json={
                "route_id": route_id,
                "recipient_id": recipient_id,
                "shipment_ids": shipment_ids,
                "comment": "La carga no corresponde",
                "unchecked_checks": ["contentsMatchRequest"],
            },
        )
        self.assertEqual(200, rejected.status_code, rejected.text)
        self.assertTrue(all(item["status"] == "DEVOLUCION" for item in rejected.json()))

        return_qr = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/return-qr",
            json={
                "latitude": 4.6521,
                "longitude": -74.0512,
                "accuracy_m": 12,
                "shipment_ids": shipment_ids,
            },
        )
        self.assertEqual(200, return_qr.status_code, return_qr.text)
        self.assertEqual("EC1_DEVOLUCION_GRUPAL", json.loads(return_qr.json()["payload"])["tipo"])

        self._as(CARRIER)
        accepted = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/return-accept",
            json={
                "shipment_ids": shipment_ids,
                "token": return_qr.json()["token"],
            },
        )
        self.assertEqual(200, accepted.status_code, accepted.text)
        self.assertEqual("DEVOLUCION_EN_TRANSITO", accepted.json()["status"])

        delivery_qr = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/return-delivery-qr",
            json={
                "latitude": 4.6521,
                "longitude": -74.0512,
                "accuracy_m": 12,
                "shipment_ids": shipment_ids,
            },
        )
        self.assertEqual(200, delivery_qr.status_code, delivery_qr.text)
        self.assertEqual(
            "EC1_DEVOLUCION_ENTREGA_GRUPAL",
            json.loads(delivery_qr.json()["payload"])["tipo"],
        )

        self._as(SENDER)
        received = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/return-receive",
            json={
                "shipment_ids": shipment_ids,
                "token": delivery_qr.json()["token"],
            },
        )
        self.assertEqual(200, received.status_code, received.text)
        self.assertEqual("DEVOLUCION_RECIBIDA", received.json()["status"])

        closed = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient_id}/close"
        )
        self.assertEqual(200, closed.status_code, closed.text)
        self.assertEqual("CERRADO", closed.json()["status"])
        self.assertTrue(
            all(
                package["status"] == "CERRADO"
                for recipient in closed.json()["recipients"]
                for package in recipient["packages"]
            )
        )

    def test_multi_recipient_route_keeps_stops_independent(self) -> None:
        route = self._create_two_recipient_route()
        route_id = route["id"]
        self._accept(route)

        self._as(SENDER)
        current = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route_id
        )
        stop_a, stop_b = current["recipients"]
        ids_a = [pkg["shipment_id"] for pkg in stop_a["packages"]]
        ids_b = [pkg["shipment_id"] for pkg in stop_b["packages"]]

        for stop, shipment_ids in ((stop_a, ids_a), (stop_b, ids_b)):
            token = self._issue_pickup_token(route_id, stop["id"], shipment_ids)
            self._as(CARRIER)
            pickup = self.client.post(
                "/api/v1/shipments/recoger-grupal",
                json={
                    "route_id": route_id,
                    "recipient_id": stop["id"],
                    "shipment_ids": shipment_ids,
                    "carrier_id": str(CARRIER_ID),
                    "group_code": f"{route['code']}-{stop['name']}",
                    "token": token,
                },
            )
            self.assertEqual(200, pickup.status_code, pickup.text)

        self._as(RECIPIENT)
        receive_a = self.client.post(
            "/api/v1/shipments/entregar-grupal",
            json={
                "route_id": route_id,
                "recipient_id": stop_a["id"],
                "shipment_ids": ids_a,
                "observacion": "Recibido A",
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(200, receive_a.status_code, receive_a.text)
        self.assertTrue(all(item["status"] == "ENTREGADO" for item in receive_a.json()))

        self._as(SENDER)
        partial = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route_id
        )
        self.assertEqual("EN_TRANSITO", partial["status"])
        self.assertEqual("ENTREGADO", partial["recipients"][0]["status"])
        self.assertEqual("EN_TRANSITO", partial["recipients"][1]["status"])

        self._as(OTHER_RECIPIENT)
        reject_b = self.client.post(
            "/api/v1/shipments/devolucion-grupal",
            json={
                "route_id": route_id,
                "recipient_id": stop_b["id"],
                "shipment_ids": ids_b,
                "comment": "La parada B no corresponde",
                "unchecked_checks": ["contentsMatchRequest"],
            },
        )
        self.assertEqual(200, reject_b.status_code, reject_b.text)
        self.assertTrue(all(item["status"] == "DEVOLUCION" for item in reject_b.json()))

        self._as(SENDER)
        mixed = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route_id
        )
        self.assertEqual("INCIDENTE", mixed["status"])
        self.assertEqual("ENTREGADO", mixed["recipients"][0]["status"])
        self.assertEqual("DEVOLUCION", mixed["recipients"][1]["status"])

        self._as(OTHER_RECIPIENT)
        return_qr = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_b['id']}/return-qr",
            json={
                "latitude": 4.6521,
                "longitude": -74.0512,
                "shipment_ids": ids_b,
            },
        )
        self.assertEqual(200, return_qr.status_code, return_qr.text)

        self._as(CARRIER)
        accept_return = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_b['id']}/return-accept",
            json={
                "shipment_ids": ids_b,
                "token": return_qr.json()["token"],
            },
        )
        self.assertEqual(200, accept_return.status_code, accept_return.text)
        delivery_qr = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_b['id']}/return-delivery-qr",
            json={
                "latitude": 4.6521,
                "longitude": -74.0512,
                "shipment_ids": ids_b,
            },
        )
        self.assertEqual(200, delivery_qr.status_code, delivery_qr.text)

        self._as(SENDER)
        receive_return = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_b['id']}/return-receive",
            json={
                "shipment_ids": ids_b,
                "token": delivery_qr.json()["token"],
            },
        )
        self.assertEqual(200, receive_return.status_code, receive_return.text)
        close_b = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_b['id']}/close"
        )
        self.assertEqual(200, close_b.status_code, close_b.text)
        after_close_b = close_b.json()
        self.assertEqual("ENTREGADO", after_close_b["status"])
        self.assertEqual("ENTREGADO", after_close_b["recipients"][0]["status"])
        self.assertEqual("CERRADO", after_close_b["recipients"][1]["status"])

        close_a = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{stop_a['id']}/close"
        )
        self.assertEqual(200, close_a.status_code, close_a.text)
        self.assertEqual("CERRADO", close_a.json()["status"])

    def test_cancel_route_before_pickup(self) -> None:
        route = self._create_route()
        bid = self._accept(route)
        self._as(SENDER)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/cancel",
            json={"reason": "Creada por error"},
        )
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("CANCELADA", response.json()["status"])
        self.assertTrue(
            all(
                package["status"] == "CANCELADA"
                for recipient in response.json()["recipients"]
                for package in recipient["packages"]
            )
        )
        with self.Session() as db:
            stored_bid = db.get(ShippingRouteBid, UUID(bid["id"]))
            self.assertIsNotNone(stored_bid)
            self.assertEqual("CANCELADA", stored_bid.status)

    def test_release_route_reopens_bidding(self) -> None:
        route = self._create_route()
        bid = self._accept(route)
        self._as(SENDER)
        response = self.client.post(f"/api/v1/shipping-routes/{route['id']}/release")
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("EN_PUJA", response.json()["status"])
        self.assertIsNone(response.json()["carrier_id"])
        self.assertTrue(
            all(
                package["status"] == "EN_PUJA"
                for recipient in response.json()["recipients"]
                for package in recipient["packages"]
            )
        )
        with self.Session() as db:
            stored_bid = db.get(ShippingRouteBid, UUID(bid["id"]))
            self.assertIsNotNone(stored_bid)
            self.assertEqual("LIBERADA", stored_bid.status)


    def test_group_pickup_qr_supports_individual_package_evidence(self) -> None:
        route = self._create_route()
        self._accept(route)
        route_id = route["id"]
        recipient = route["recipients"][0]
        package_a, package_b = recipient["packages"]
        shipment_a = package_a["shipment_id"]
        shipment_b = package_b["shipment_id"]

        self._as(SENDER)
        evidence = self.client.post(
            f"/api/v1/shipments/{shipment_a}/evidencia-recogida",
            json={
                "photo_data_url": "data:image/png;base64,AAAA",
                "latitude": 4.6521,
                "longitude": -74.0512,
                "accuracy_m": 12,
            },
        )
        self.assertEqual(200, evidence.status_code, evidence.text)

        token_response = self.client.post(
            f"/api/v1/shipping-routes/{route_id}/recipients/{recipient['id']}/pickup-qr",
            json={"shipment_ids": [shipment_a]},
        )
        self.assertEqual(200, token_response.status_code, token_response.text)
        token_a = token_response.json()["token"]

        self._as(CARRIER)
        pickup_a = self.client.post(
            "/api/v1/shipments/recoger-grupal",
            json={
                "route_id": route_id,
                "recipient_id": recipient["id"],
                "shipment_ids": [shipment_a],
                "carrier_id": str(CARRIER_ID),
                "group_code": f"{route['code']}-P1-A",
                "token": token_a,
            },
        )
        self.assertEqual(200, pickup_a.status_code, pickup_a.text)
        self.assertEqual(["EN_TRANSITO"], [item["status"] for item in pickup_a.json()])

        with self.Session() as db:
            self.assertEqual("EN_TRANSITO", db.get(ShipmentRecord, UUID(shipment_a)).estado)
            self.assertEqual("PENDIENTE_RECOGIDA", db.get(ShipmentRecord, UUID(shipment_b)).estado)

        self._as(SENDER)
        evidence_b = self.client.post(
            f"/api/v1/shipments/{shipment_b}/evidencia-recogida",
            json={
                "photo_data_url": "data:image/png;base64,BBBB",
                "latitude": 4.6521,
                "longitude": -74.0512,
            },
        )
        self.assertEqual(200, evidence_b.status_code, evidence_b.text)
        single_qr = self.client.post(f"/api/v1/shipments/{shipment_b}/pickup-qr")
        self.assertEqual(200, single_qr.status_code, single_qr.text)

        self._as(CARRIER)
        pickup_b = self.client.post(
            f"/api/v1/shipments/{shipment_b}/recoger",
            json={
                "code": str(UUID(shipment_b)).split("-", 1)[0].upper(),
                "token": single_qr.json()["token"],
                "carrier_id": str(CARRIER_ID),
            },
        )
        self.assertEqual(200, pickup_b.status_code, pickup_b.text)
        self.assertEqual("EN_TRANSITO", pickup_b.json()["status"])

        self._as(SENDER)
        current = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route_id
        )
        self.assertEqual("EN_TRANSITO", current["status"])
        self.assertTrue(all(pkg["status"] == "EN_TRANSITO" for pkg in current["recipients"][0]["packages"]))

    def test_partial_group_pickup_rejects_package_from_other_stop(self) -> None:
        route = self._create_two_recipient_route()
        self._accept(route)
        stop_a, stop_b = route["recipients"]
        shipment_b = stop_b["packages"][0]["shipment_id"]
        self._as(SENDER)
        evidence = self.client.post(
            f"/api/v1/shipments/{shipment_b}/evidencia-recogida",
            json={"photo_data_url": "data:image/png;base64,AAAA", "latitude": 4.6521, "longitude": -74.0512},
        )
        self.assertEqual(200, evidence.status_code, evidence.text)
        response = self.client.post(
            f"/api/v1/shipping-routes/{route['id']}/recipients/{stop_a['id']}/pickup-qr",
            json={"shipment_ids": [shipment_b]},
        )
        self.assertEqual(409, response.status_code)


    def test_multi_recipient_route_supports_group_and_individual_delivery(self) -> None:
        payload = self._route_payload()
        payload["recipients"] = [
            {
                "recipient_name": "Destinatario Ruta",
                "recipient_email": "recipient@routecheck.test",
                "recipient_phone": "3007654321",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Carrera 15 # 20-30",
                },
                "packages": [
                    {"description": "Parada A paquete 1", "cargo_nature": "Paquetería", "weight_kg": 5},
                    {"description": "Parada A paquete 2", "cargo_nature": "Paquetería", "weight_kg": 6},
                ],
            },
            {
                "recipient_name": "Otro Destinatario",
                "recipient_email": "other@routecheck.test",
                "recipient_phone": "3001111111",
                "address": {
                    "country_code": "CO",
                    "department": "Cundinamarca",
                    "city": "Bogota",
                    "address_line": "Calle 45 # 10-20",
                },
                "packages": [
                    {"description": "Parada B paquete 1", "cargo_nature": "Paquetería", "weight_kg": 7},
                    {"description": "Parada B paquete 2", "cargo_nature": "Paquetería", "weight_kg": 8},
                ],
            },
        ]
        self._as(SENDER)
        created = self.client.post("/api/v1/shipping-routes", json=payload)
        self.assertEqual(201, created.status_code, created.text)
        route = created.json()
        self.assertEqual(2, route["total_recipients"])
        self.assertEqual(4, route["total_packages"])
        self._accept(route)

        stop_a, stop_b = route["recipients"]
        ids_a = [pkg["shipment_id"] for pkg in stop_a["packages"]]
        ids_b = [pkg["shipment_id"] for pkg in stop_b["packages"]]

        for stop, shipment_ids in ((stop_a, ids_a), (stop_b, ids_b)):
            token = self._issue_pickup_token(route["id"], stop["id"], shipment_ids)
            self._as(CARRIER)
            pickup = self.client.post(
                "/api/v1/shipments/recoger-grupal",
                json={
                    "route_id": route["id"],
                    "recipient_id": stop["id"],
                    "shipment_ids": shipment_ids,
                    "carrier_id": str(CARRIER_ID),
                    "group_code": f"{route['code']}-{stop['name']}",
                    "token": token,
                },
            )
            self.assertEqual(200, pickup.status_code, pickup.text)
            self.assertTrue(all(item["status"] == "EN_TRANSITO" for item in pickup.json()))

        self._as(RECIPIENT)
        delivered_a = self.client.post(
            "/api/v1/shipments/entregar-grupal",
            json={
                "route_id": route["id"],
                "recipient_id": stop_a["id"],
                "shipment_ids": ids_a,
                "observacion": "Parada A entregada completa",
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
                "photo_data_urls": ["data:image/png;base64,AAAA"],
            },
        )
        self.assertEqual(200, delivered_a.status_code, delivered_a.text)
        self.assertTrue(all(item["status"] == "ENTREGADO" for item in delivered_a.json()))
        with self.Session() as db:
            for shipment_id in ids_a:
                shipment = db.get(ShipmentRecord, UUID(shipment_id))
                self.assertEqual("ENTREGADO", shipment.estado)
                photos = db.scalars(
                    select(ShipmentAttachment).where(
                        ShipmentAttachment.shipment_id == UUID(shipment_id),
                        ShipmentAttachment.kind == "foto",
                    )
                ).all()
                self.assertGreaterEqual(len(photos), 1)

        self._as(OTHER_RECIPIENT)
        first_b = self.client.post(
            "/api/v1/shipments/entregar-grupal",
            json={
                "route_id": route["id"],
                "recipient_id": stop_b["id"],
                "shipment_ids": [ids_b[0]],
                "observacion": "Primer paquete parada B",
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(200, first_b.status_code, first_b.text)
        self.assertEqual("ENTREGADO", first_b.json()[0]["status"])
        with self.Session() as db:
            self.assertEqual("ENTREGADO", db.get(ShipmentRecord, UUID(ids_b[0])).estado)
            self.assertEqual("EN_TRANSITO", db.get(ShipmentRecord, UUID(ids_b[1])).estado)

        self._as(SENDER)
        partial = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route["id"]
        )
        self.assertEqual("EN_TRANSITO", partial["status"])
        self.assertEqual("ENTREGADO", partial["recipients"][0]["status"])
        self.assertEqual("EN_TRANSITO", partial["recipients"][1]["status"])

        self._as(OTHER_RECIPIENT)
        second_b = self.client.post(
            "/api/v1/shipments/entregar-grupal",
            json={
                "route_id": route["id"],
                "recipient_id": stop_b["id"],
                "shipment_ids": [ids_b[1]],
                "observacion": "Segundo paquete parada B",
                "checklist": RECEPTION_CHECKLIST,
                "signature_data_url": RECEPTION_SIGNATURE,
            },
        )
        self.assertEqual(200, second_b.status_code, second_b.text)
        self.assertEqual("ENTREGADO", second_b.json()[0]["status"])

        self._as(SENDER)
        completed = next(
            item for item in self.client.get("/api/v1/shipping-routes").json()
            if item["id"] == route["id"]
        )
        self.assertEqual("ENTREGADO", completed["status"])
        self.assertTrue(all(recipient["status"] == "ENTREGADO" for recipient in completed["recipients"]))

    def _prepare_group_in_transit(self) -> tuple[dict, dict, list[str]]:
        route = self._create_route()
        self._accept(route)
        recipient = route["recipients"][0]
        shipment_ids = self._shipment_ids(route)
        token = self._issue_pickup_token(route["id"], recipient["id"], shipment_ids)
        self._as(CARRIER)
        pickup = self.client.post(
            "/api/v1/shipments/recoger-grupal",
            json={
                "route_id": route["id"],
                "recipient_id": recipient["id"],
                "shipment_ids": shipment_ids,
                "carrier_id": str(CARRIER_ID),
                "group_code": f"{route['code']}-P1",
                "token": token,
            },
        )
        self.assertEqual(200, pickup.status_code, pickup.text)
        return route, recipient, shipment_ids

    def test_group_delivery_outside_geofence_blocks_chat_and_email_alert(self) -> None:
        route, recipient, shipment_ids = self._prepare_group_in_transit()
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        with (
            patch(
                "app.shipments.geofence.geo_service.has_shipment_geofence",
                return_value=True,
            ),
            patch(
                "app.shipments.geofence.geo_service.point_in_shipment_geofence",
                return_value=False,
            ),
            patch(
                "app.shipments.geofence.send_delivery_geofence_alert_email",
                return_value=True,
            ) as alert_email,
        ):
            self._as(RECIPIENT)
            response = self.client.post(
                "/api/v1/shipments/entregar-grupal",
                json={
                    "route_id": route["id"],
                    "recipient_id": recipient["id"],
                    "shipment_ids": shipment_ids,
                    "checklist": RECEPTION_CHECKLIST,
                    "signature_data_url": RECEPTION_SIGNATURE,
                    "latitude": 6.250312,
                    "longitude": -75.565123,
                    "accuracy_m": 15,
                },
            )
        self.assertEqual(409, response.status_code, response.text)
        self.assertEqual("La ubicación de entrega no coincide, valide.", response.json()["detail"])
        self.assertEqual(2, alert_email.call_count)
        with self.Session() as db:
            shipments = list(
                db.scalars(
                    select(ShipmentRecord).where(
                        ShipmentRecord.id.in_([UUID(value) for value in shipment_ids])
                    )
                )
            )
            self.assertTrue(all(item.estado == "EN_TRANSITO" for item in shipments))
            messages = list(
                db.scalars(
                    select(ChatMessageRecord).where(
                        ChatMessageRecord.shipment_id.in_([UUID(value) for value in shipment_ids])
                    )
                )
            )
            self.assertGreaterEqual(len(messages), 2)
            self.assertTrue(
                all("La ubicación de entrega no coincide, valide." in (item.body or "") for item in messages)
            )

    def test_group_delivery_inside_geofence_completes(self) -> None:
        route, recipient, shipment_ids = self._prepare_group_in_transit()
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        with (
            patch(
                "app.shipments.geofence.geo_service.has_shipment_geofence",
                return_value=True,
            ),
            patch(
                "app.shipments.geofence.geo_service.point_in_shipment_geofence",
                return_value=True,
            ),
            patch(
                "app.shipments.geofence.send_delivery_geofence_alert_email",
                return_value=True,
            ) as alert_email,
        ):
            self._as(RECIPIENT)
            response = self.client.post(
                "/api/v1/shipments/entregar-grupal",
                json={
                    "route_id": route["id"],
                    "recipient_id": recipient["id"],
                    "shipment_ids": shipment_ids,
                    "checklist": RECEPTION_CHECKLIST,
                    "signature_data_url": RECEPTION_SIGNATURE,
                    "latitude": 6.250312,
                    "longitude": -75.565123,
                },
            )
        self.assertEqual(200, response.status_code, response.text)
        self.assertTrue(all(item["status"] == "ENTREGADO" for item in response.json()))
        alert_email.assert_not_called()
        with self.Session() as db:
            shipments = list(
                db.scalars(
                    select(ShipmentRecord).where(
                        ShipmentRecord.id.in_([UUID(value) for value in shipment_ids])
                    )
                )
            )
            self.assertTrue(
                all(
                    Decimal(str(item.entrega_latitud)) == Decimal("6.250312")
                    and Decimal(str(item.entrega_longitud)) == Decimal("-75.565123")
                    for item in shipments
                )
            )

    def test_group_delivery_with_validation_disabled_does_not_call_geoeasy(self) -> None:
        route, recipient, shipment_ids = self._prepare_group_in_transit()
        original = settings.validate_delivery_location
        settings.validate_delivery_location = False
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        with (
            patch("app.shipments.geofence.geo_service.has_shipment_geofence") as has_geofence,
            patch("app.shipments.geofence.geo_service.point_in_shipment_geofence") as point_inside,
            patch("app.shipments.geofence.geo_service.geocode_address") as geocode,
            patch("app.shipments.geofence.send_delivery_geofence_alert_email") as alert_email,
        ):
            self._as(RECIPIENT)
            response = self.client.post(
                "/api/v1/shipments/entregar-grupal",
                json={
                    "route_id": route["id"],
                    "recipient_id": recipient["id"],
                    "shipment_ids": shipment_ids,
                    "checklist": RECEPTION_CHECKLIST,
                    "signature_data_url": RECEPTION_SIGNATURE,
                },
            )
        self.assertEqual(200, response.status_code, response.text)
        has_geofence.assert_not_called()
        point_inside.assert_not_called()
        geocode.assert_not_called()
        alert_email.assert_not_called()

    def test_third_party_delivery_outside_geofence_is_blocked(self) -> None:
        now = datetime.now(UTC)
        shipment_id = uuid4()
        with self.Session() as db:
            db.add(
                ShipmentRecord(
                    id=shipment_id,
                    nombre_resp_remitente="Remitente Ruta",
                    empresa_remitente="",
                    dir_recogida="Calle 1 # 2-3",
                    hora_recogida=now,
                    prioridad="MISMO_DIA",
                    peso_kg=Decimal("2"),
                    alto_cm=Decimal("1"),
                    ancho_cm=Decimal("1"),
                    largo_cm=Decimal("1"),
                    descripcion_contenido="Caja tercero",
                    nota_paquete="",
                    nombre_resp_destino="Destino tercero",
                    empresa_destino="",
                    hora_recibo_desde=now,
                    hora_recibo_hasta=now,
                    dir_entrega="KR 50C # 63 - 27, Medellín, Antioquia",
                    estado="EN_TRANSITO",
                    receptor_no_registrado=True,
                    created_at=now,
                    updated_at=now,
                    remitente_id=SENDER_ID,
                    destinatario_id=None,
                    transportador_id=CARRIER_ID,
                )
            )
            db.commit()
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        with (
            patch(
                "app.shipments.geofence.geo_service.has_shipment_geofence",
                return_value=True,
            ),
            patch(
                "app.shipments.geofence.geo_service.point_in_shipment_geofence",
                return_value=False,
            ),
            patch(
                "app.shipments.geofence.send_delivery_geofence_alert_email",
                return_value=True,
            ) as alert_email,
        ):
            self._as(CARRIER)
            response = self.client.post(
                f"/api/v1/shipments/{shipment_id}/entregar-tercero",
                json={
                    "recipient_name": "Tercero Receptor",
                    "recipient_document": "123456789",
                    "signature_data_url": RECEPTION_SIGNATURE,
                    "photo_data_urls": [],
                    "latitude": 6.250312,
                    "longitude": -75.565123,
                    "accuracy_m": 15,
                },
            )
        self.assertEqual(409, response.status_code, response.text)
        self.assertEqual("La ubicación de entrega no coincide, valide.", response.json()["detail"])
        alert_email.assert_called_once()
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, shipment_id)
            self.assertEqual("EN_TRANSITO", shipment.estado)
            messages = list(
                db.scalars(
                    select(ChatMessageRecord).where(
                        ChatMessageRecord.shipment_id == shipment_id
                    )
                )
            )
            self.assertEqual(1, len(messages))
            self.assertIn("La ubicación de entrega no coincide, valide.", messages[0].body)

    def test_route_creation_caches_one_geofence_per_package_when_enabled(self) -> None:
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        geocoded = SimpleNamespace(
            latitude=6.250312,
            longitude=-75.565123,
            address="KR 50C # 63 - 27, Prado Centro",
            display_name="KR 50C # 63 - 27, Medellín, Antioquia, Colombia",
        )
        with (
            patch("app.geo.service.geocode_address", return_value=geocoded) as geocode,
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ) as store,
        ):
            route = self._create_route()
        self.assertEqual(2, route["total_packages"])
        self.assertEqual(1, geocode.call_count)
        self.assertEqual(2, store.call_count)

    def _trust_shipment_payload(self) -> dict:
        return {
            "description": "Caja fuera de círculo de confianza",
            "weight_kg": 2,
            "origin_address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
            "origin_address_data": {
                "country_code": "CO",
                "department": "Cundinamarca",
                "city": "Bogota",
                "address_line": "Calle 1 # 2-3",
            },
            "destination_address": "Calle 45 # 10-20, Medellín, Antioquia",
            "destination_address_data": {
                "country_code": "CO",
                "department": "Antioquia",
                "city": "Medellin",
                "address_line": "Calle 45 # 10-20",
            },
            "origin_contact": "Remitente Ruta",
            "origin_phone": "3001234567",
            "destination_contact": "Destinatario Ruta",
            "destination_phone": "3007654321",
            "destination_email": "recipient@routecheck.test",
            "declared_value": 150000,
            "declared_value_currency": "COP",
            "payment_timing": "contra_entrega",
            "payment_method": "efectivo",
        }

    def test_recipient_outside_trust_zone_requires_confirmation_and_creates_alarm(self) -> None:
        original = settings.validate_delivery_location
        settings.validate_delivery_location = False
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        now = datetime.now(UTC)
        zone_id = uuid4()
        with self.Session() as db:
            db.add(
                GeolocationZone(
                    id=zone_id,
                    name="Zona Bogotá",
                    filename="bogota.geojson",
                    geometry_type="Polygon",
                    geojson={
                        "type": "Polygon",
                        "coordinates": [[
                            [-74.2, 4.5],
                            [-73.9, 4.5],
                            [-73.9, 4.8],
                            [-74.2, 4.8],
                            [-74.2, 4.5],
                        ]],
                    },
                    created_by_id=SENDER_ID,
                    created_at=now,
                    updated_at=now,
                )
            )
            db.add(
                UserGeolocationZone(
                    user_id=RECIPIENT_ID,
                    zone_id=zone_id,
                    assigned_at=now,
                )
            )
            db.commit()
        geocoded = SimpleNamespace(
            latitude=6.250312,
            longitude=-75.565123,
            address="Calle 45 # 10-20, Medellín",
            display_name="Calle 45 # 10-20, Medellín, Antioquia, Colombia",
        )
        payload = self._trust_shipment_payload()
        with (
            patch("app.geo.service.geocode_address", return_value=geocoded),
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ),
        ):
            self._as(SENDER)
            blocked = self.client.post("/api/v1/shipments", json=payload)
        self.assertEqual(409, blocked.status_code, blocked.text)
        self.assertEqual(
            "El destinatario del envío, no esta dentro dentro de la zona del círculo de confianza. "
            "¿Desea crear el envío de todos modos?",
            blocked.json()["detail"],
        )
        with self.Session() as db:
            self.assertEqual(0, len(list(db.scalars(select(ShipmentRecord)))))
            self.assertEqual(0, len(list(db.scalars(select(SystemAlarm)))))

        confirmed_payload = {**payload, "confirm_outside_trust_circle": True}
        with (
            patch("app.geo.service.geocode_address", return_value=geocoded),
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ),
        ):
            self._as(SENDER)
            created = self.client.post("/api/v1/shipments", json=confirmed_payload)
        self.assertEqual(201, created.status_code, created.text)
        with self.Session() as db:
            alarms = list(db.scalars(select(SystemAlarm)))
            self.assertEqual(1, len(alarms))
            self.assertEqual("Alta", alarms[0].priority)
            self.assertEqual("recipient_outside_geolocation_zone", alarms[0].alarm_type)
            self.assertEqual(str(created.json()["id"]), str(alarms[0].shipment_id))

    def test_recipient_inside_trust_zone_creates_without_confirmation_or_alarm(self) -> None:
        original = settings.validate_delivery_location
        settings.validate_delivery_location = False
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        now = datetime.now(UTC)
        zone_id = uuid4()
        with self.Session() as db:
            db.add(
                GeolocationZone(
                    id=zone_id,
                    name="Zona Medellín",
                    filename="medellin.geojson",
                    geometry_type="Polygon",
                    geojson={
                        "type": "Polygon",
                        "coordinates": [[
                            [-75.7, 6.1],
                            [-75.4, 6.1],
                            [-75.4, 6.4],
                            [-75.7, 6.4],
                            [-75.7, 6.1],
                        ]],
                    },
                    created_by_id=SENDER_ID,
                    created_at=now,
                    updated_at=now,
                )
            )
            db.add(
                UserGeolocationZone(
                    user_id=RECIPIENT_ID,
                    zone_id=zone_id,
                    assigned_at=now,
                )
            )
            db.commit()
        geocoded = SimpleNamespace(
            latitude=6.250312,
            longitude=-75.565123,
            address="Calle 45 # 10-20, Medellín",
            display_name="Calle 45 # 10-20, Medellín, Antioquia, Colombia",
        )
        with (
            patch("app.geo.service.geocode_address", return_value=geocoded),
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ),
        ):
            self._as(SENDER)
            created = self.client.post("/api/v1/shipments", json=self._trust_shipment_payload())
        self.assertEqual(201, created.status_code, created.text)
        with self.Session() as db:
            self.assertEqual(0, len(list(db.scalars(select(SystemAlarm)))))

    def test_single_shipment_creation_creates_geofence_when_enabled(self) -> None:
        original = settings.validate_delivery_location
        settings.validate_delivery_location = True
        self.addCleanup(setattr, settings, "validate_delivery_location", original)
        geocoded = SimpleNamespace(
            latitude=4.6521,
            longitude=-74.0512,
            address="Calle 45 # 10-20, Bogotá",
            display_name="Calle 45 # 10-20, Bogotá, Colombia",
        )
        with (
            patch("app.geo.service.geocode_address", return_value=geocoded) as geocode,
            patch(
                "app.geo.service.store_shipment_geofence",
                return_value={"type": "Polygon", "coordinates": []},
            ) as store,
        ):
            self._as(SENDER)
            response = self.client.post(
                "/api/v1/shipments",
                json={
                    "description": "Caja con geocerca",
                    "weight_kg": 2,
                    "origin_address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    "origin_address_data": {
                        "country_code": "CO",
                        "department": "Cundinamarca",
                        "city": "Bogota",
                        "address_line": "Calle 1 # 2-3",
                    },
                    "destination_address": "Calle 45 # 10-20, Bogotá D.C., Cundinamarca",
                    "destination_address_data": {
                        "country_code": "CO",
                        "department": "Cundinamarca",
                        "city": "Bogota",
                        "address_line": "Calle 45 # 10-20",
                    },
                    "origin_contact": "Remitente Ruta",
                    "origin_phone": "3001234567",
                    "destination_contact": "Destino Ruta",
                    "destination_phone": "3007654321",
                    "declared_value": 150000,
                    "declared_value_currency": "COP",
                    "payment_timing": "contra_entrega",
                    "payment_method": "efectivo",
                },
            )
        self.assertEqual(201, response.status_code, response.text)
        self.assertEqual(1, geocode.call_count)
        self.assertEqual(1, store.call_count)


if __name__ == "__main__":
    unittest.main()
