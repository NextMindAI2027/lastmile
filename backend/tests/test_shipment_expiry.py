import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.shipments.expiry import EXPIRED_OBSERVATION, EXPIRED_STATUS, expire_overdue_shipments
from app.shipments.models import (
    BidRecord,
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)
from app.shipments.queries import list_my_bids, list_visible_shipments
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")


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
CARRIER = make_user(CARRIER_ID, "transportista")


class ShipmentExpiryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentStatusHistory.__table__,
            BidRecord.__table__,
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        patcher = patch(
            "app.shipments.expiry.elapsed_since_previous_transition",
            return_value=None,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _create_shipment(
        self,
        *,
        status: str,
        desired_delivery_at: datetime,
        carrier_id: UUID | None = CARRIER_ID,
    ) -> UUID:
        now = datetime.now(timezone.utc)
        shipment = ShipmentRecord(
            id=uuid4(),
            nombre_resp_remitente="Remitente",
            empresa_remitente="Empresa",
            dir_recogida="Origen",
            hora_recogida=now,
            prioridad="normal",
            hora_entrega_sugerida=desired_delivery_at,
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
            destinatario_id=RECIPIENT_ID,
            transportador_id=carrier_id,
        )
        with self.Session() as db:
            db.add(shipment)
            db.commit()
        return shipment.id

    def test_expires_overdue_pending_pickup_with_assigned_carrier(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(
            status="PENDIENTE_RECOGIDA",
            desired_delivery_at=reference - timedelta(hours=1),
        )

        with self.Session() as db:
            expired = expire_overdue_shipments(db, now=reference)
            shipment = db.get(ShipmentRecord, shipment_id)
            history = db.scalar(
                select(ShipmentStatusHistory).where(
                    ShipmentStatusHistory.shipment_id == shipment_id
                )
            )

        self.assertEqual(1, expired)
        self.assertIsNotNone(shipment)
        self.assertEqual(EXPIRED_STATUS, shipment.estado)
        self.assertIsNotNone(shipment.deleted_at)
        self.assertIsNotNone(history)
        self.assertEqual("PENDIENTE_RECOGIDA", history.from_status)
        self.assertEqual(EXPIRED_STATUS, history.to_status)
        self.assertEqual(EXPIRED_OBSERVATION, history.observation)

    def test_does_not_expire_future_or_in_transit_shipments(self) -> None:
        reference = datetime.now(timezone.utc)
        future_id = self._create_shipment(
            status="PENDIENTE_RECOGIDA",
            desired_delivery_at=reference + timedelta(hours=1),
        )
        in_transit_id = self._create_shipment(
            status="EN_TRANSITO",
            desired_delivery_at=reference - timedelta(hours=1),
        )

        with self.Session() as db:
            expired = expire_overdue_shipments(db, now=reference)
            future = db.get(ShipmentRecord, future_id)
            in_transit = db.get(ShipmentRecord, in_transit_id)

        self.assertEqual(0, expired)
        self.assertEqual("PENDIENTE_RECOGIDA", future.estado)
        self.assertIsNone(future.deleted_at)
        self.assertEqual("EN_TRANSITO", in_transit.estado)
        self.assertIsNone(in_transit.deleted_at)

    def test_expired_pending_pickup_is_hidden_from_user_lists(self) -> None:
        reference = datetime.now(timezone.utc)
        shipment_id = self._create_shipment(
            status="PENDIENTE_RECOGIDA",
            desired_delivery_at=reference - timedelta(hours=1),
        )
        with self.Session() as db:
            db.add(
                BidRecord(
                    id=uuid4(),
                    shipment_id=shipment_id,
                    transportista_id=CARRIER_ID,
                    monto=Decimal("100000.00"),
                    moneda="COP",
                    estado="ACEPTADA",
                    nota="",
                    servicios="[]",
                    tiempo_entrega="2 horas",
                    created_at=reference,
                )
            )
            db.commit()
            expire_overdue_shipments(db, now=reference)

            for user in (SENDER, RECIPIENT, CARRIER):
                with self.subTest(role=user.role):
                    self.assertEqual([], list_visible_shipments(db, user))
            self.assertEqual([], list_my_bids(db, CARRIER))
