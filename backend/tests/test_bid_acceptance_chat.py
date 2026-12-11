import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.db.session import get_db
from app.main import app
from app.shipments.models import BidRecord, ShipmentRecord, ShipmentStatusHistory
from app.shipments.router import TRANSPORTER_ASSIGNED_CHAT_MESSAGE

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")

SENDER = AuthenticatedUser(
    id=str(SENDER_ID),
    email="sender@bidchat.test",
    name="Remitente",
    role="remitente",
    is_admin=False,
)


class BidAcceptanceChatTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            ShipmentRecord.__table__,
            BidRecord.__table__,
            ShipmentStatusHistory.__table__,
            ChatMessageRecord.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        now = datetime.now(timezone.utc)
        self.shipment_id = uuid4()
        self.bid_id = uuid4()
        with self.Session() as db:
            db.add(
                ShipmentRecord(
                    id=self.shipment_id,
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
                    estado="EN_PUJA",
                    created_at=now,
                    updated_at=now,
                    remitente_id=SENDER_ID,
                    destinatario_id=RECIPIENT_ID,
                    transportador_preferente_id=CARRIER_ID,
                    transportador_preferente_expira_at=now + timedelta(hours=24),
                )
            )
            db.add(
                BidRecord(
                    id=self.bid_id,
                    shipment_id=self.shipment_id,
                    transportista_id=CARRIER_ID,
                    monto=Decimal("100000.00"),
                    moneda="COP",
                    estado="OFRECIDA",
                    nota="",
                    servicios="[]",
                    tiempo_entrega="2 horas",
                    created_at=now,
                )
            )
            db.commit()

        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: SENDER
        patcher = patch(
            "app.shipments.router.elapsed_since_previous_transition",
            return_value=None,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_accept_bid_posts_assignment_message_once(self) -> None:
        headers = {"Idempotency-Key": "accept-bid-chat"}
        for _ in range(2):
            response = self.client.post(
                f"/api/v1/bids/{self.bid_id}/accept",
                headers=headers,
            )
            self.assertEqual(200, response.status_code, response.text)

        with self.Session() as db:
            messages = list(
                db.scalars(
                    select(ChatMessageRecord).where(
                        ChatMessageRecord.shipment_id == self.shipment_id
                    )
                )
            )

        self.assertEqual(1, len(messages))
        self.assertEqual(TRANSPORTER_ASSIGNED_CHAT_MESSAGE, messages[0].body)
        self.assertEqual(SENDER_ID, messages[0].author_id)
        self.assertEqual([], messages[0].attachments)
