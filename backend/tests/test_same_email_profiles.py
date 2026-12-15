from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app
from app.shipments.models import BidRecord, ShipmentContact, ShipmentRecord
from app.shipments.queries import list_available_shipments
from app.shipping_routes.models import ShippingRoutePackage

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
SAME_EMAIL_CARRIER_ID = UUID("22222222-2222-4222-8222-222222222222")
OTHER_CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")
SHARED_EMAIL = "shared@example.com"


def make_user(user_id: UUID, role: str, email: str, name: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=email,
        name=name,
        role=role,
        is_admin=False,
        is_verified=True,
    )


SENDER = make_user(SENDER_ID, "remitente", SHARED_EMAIL, "Remitente")
SAME_EMAIL_CARRIER = make_user(
    SAME_EMAIL_CARRIER_ID,
    "transportista",
    SHARED_EMAIL,
    "Transportista mismo correo",
)
OTHER_CARRIER = make_user(
    OTHER_CARRIER_ID,
    "transportista",
    "other@example.com",
    "Otro transportista",
)


class SameEmailProfileTests(unittest.TestCase):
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
            BidRecord.__table__,
            ShippingRoutePackage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            for user_id, role, email, name in (
                (SENDER_ID, "remitente", SHARED_EMAIL, "Remitente"),
                (SAME_EMAIL_CARRIER_ID, "transportista", SHARED_EMAIL, "Remitente"),
                (OTHER_CARRIER_ID, "transportista", "other@example.com", "Otro"),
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
                )
            db.commit()

        self.shipment_id = uuid4()
        self._add_shipment(self.shipment_id, estado="EN_PUJA")
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _add_shipment(
        self,
        shipment_id: UUID,
        *,
        estado: str,
        carrier_id: UUID | None = None,
    ) -> None:
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add(
                ShipmentRecord(
                    id=shipment_id,
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="Empresa",
                    dir_recogida="Origen",
                    hora_recogida=now,
                    prioridad="normal",
                    hora_entrega_sugerida=now + timedelta(days=1),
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
                    created_at=now,
                    updated_at=now,
                    remitente_id=SENDER_ID,
                    transportador_id=carrier_id,
                )
            )
            db.commit()

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def test_carrier_with_sender_email_cannot_see_own_sender_shipments(self) -> None:
        with self.Session() as db:
            same_email_rows = list_available_shipments(db, SAME_EMAIL_CARRIER)
            other_rows = list_available_shipments(db, OTHER_CARRIER)

        self.assertEqual([], same_email_rows)
        self.assertEqual([str(self.shipment_id)], [row.id for row in other_rows])

        assigned_id = uuid4()
        self._add_shipment(
            assigned_id,
            estado="EN_TRANSITO",
            carrier_id=SAME_EMAIL_CARRIER_ID,
        )
        self._as(SAME_EMAIL_CARRIER)
        visible = self.client.get("/api/v1/shipments/visible")
        self.assertEqual(200, visible.status_code, visible.text)
        self.assertNotIn(str(assigned_id), [row["id"] for row in visible.json()])

    def test_carrier_with_sender_email_cannot_bid_on_own_shipment(self) -> None:
        self._as(SAME_EMAIL_CARRIER)

        response = self.client.post(
            "/api/v1/bids",
            json={
                "shipment_id": str(self.shipment_id),
                "monto": 100000,
                "moneda": "COP",
                "tiempo_entrega": "2 horas",
                "nota": "Puja propia",
                "servicios": ["carga"],
            },
        )

        self.assertEqual(400, response.status_code, response.text)
        self.assertIn("propia solicitud", response.json()["detail"])

        self._as(OTHER_CARRIER)
        other_response = self.client.post(
            "/api/v1/bids",
            json={
                "shipment_id": str(self.shipment_id),
                "monto": 100000,
                "moneda": "COP",
                "tiempo_entrega": "2 horas",
                "nota": "Puja válida",
                "servicios": ["carga"],
            },
        )
        self.assertEqual(201, other_response.status_code, other_response.text)

    def test_sender_cannot_accept_bid_from_profile_with_same_email(self) -> None:
        bid_id = uuid4()
        with self.Session() as db:
            db.add(
                BidRecord(
                    id=bid_id,
                    monto=Decimal("100000.00"),
                    moneda="COP",
                    estado="OFRECIDA",
                    nota="",
                    servicios="[]",
                    tiempo_entrega="2 horas",
                    created_at=datetime.now(timezone.utc),
                    shipment_id=self.shipment_id,
                    transportista_id=SAME_EMAIL_CARRIER_ID,
                )
            )
            db.commit()

        self._as(SENDER)
        response = self.client.post(f"/api/v1/bids/{bid_id}/accept")

        self.assertEqual(409, response.status_code, response.text)
        self.assertIn("propia solicitud", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
