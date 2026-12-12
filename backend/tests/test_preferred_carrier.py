import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.shipments.models import BidRecord, ShipmentContact, ShipmentRecord
from app.shipments.queries import list_available_shipments
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")
OTHER_CARRIER_ID = UUID("44444444-4444-4444-8444-444444444444")


def make_user(user_id: UUID, role: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{user_id}@example.com",
        name=f"Usuario {user_id}",
        role=role,
        is_admin=False,
    )


PREFERRED_CARRIER = make_user(CARRIER_ID, "transportista")
OTHER_CARRIER = make_user(OTHER_CARRIER_ID, "transportista")


class PreferredCarrierVisibilityTests(unittest.TestCase):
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
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add(
                AppUser(
                    id=SENDER_ID,
                    email="sender@mail.co",
                    name="Remitente",
                    password_hash="hash",
                    role="remitente",
                    company="",
                    phone="",
                    city="Bogotá",
                    country="Colombia",
                    city_id="BOG",
                    bc_node_id=str(uuid4()),
                    public_key_b64="key",
                    rating_avg=Decimal("0.00"),
                    rating_count=0,
                    is_active=True,
                    is_staff=False,
                    is_superuser=False,
                    is_verified=False,
                    created_at=now,
                    updated_at=now,
                )
            )
            db.commit()

    def _create_shipment(self, *, expires_at: datetime) -> UUID:
        now = datetime.now(timezone.utc)
        shipment = ShipmentRecord(
            id=uuid4(),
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
            estado="EN_PUJA",
            created_at=now,
            updated_at=now,
            remitente_id=SENDER_ID,
            transportador_preferente_id=CARRIER_ID,
            transportador_preferente_expira_at=expires_at,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def test_only_preferred_carrier_sees_shipment(self) -> None:
        shipment_id = self._create_shipment(
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24)
        )

        with self.Session() as db:
            preferred_rows = list_available_shipments(db, PREFERRED_CARRIER)
            other_rows = list_available_shipments(db, OTHER_CARRIER)

        self.assertEqual([str(shipment_id)], [row.id for row in preferred_rows])
        self.assertEqual([], [row.id for row in other_rows])
        self.assertEqual("sender@mail.co", preferred_rows[0].sender_email)

    def test_other_carriers_do_not_see_shipment_after_preference_expires(self) -> None:
        shipment_id = self._create_shipment(
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)
        )

        with self.Session() as db:
            preferred_rows = list_available_shipments(db, PREFERRED_CARRIER)
            other_rows = list_available_shipments(db, OTHER_CARRIER)

        self.assertEqual([str(shipment_id)], [row.id for row in preferred_rows])
        self.assertEqual([], [row.id for row in other_rows])

    def test_shipment_without_preference_is_visible_to_everyone(self) -> None:
        now = datetime.now(timezone.utc)
        shipment = ShipmentRecord(
            id=uuid4(),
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
            estado="EN_PUJA",
            created_at=now,
            updated_at=now,
            remitente_id=SENDER_ID,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()

        with self.Session() as db:
            preferred_rows = list_available_shipments(db, PREFERRED_CARRIER)
            other_rows = list_available_shipments(db, OTHER_CARRIER)

        self.assertEqual([str(shipment.id)], [row.id for row in preferred_rows])
        self.assertEqual([str(shipment.id)], [row.id for row in other_rows])


if __name__ == "__main__":
    unittest.main()
