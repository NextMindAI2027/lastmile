from __future__ import annotations

import tempfile
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord
from app.core.config import settings
from app.db.session import get_db
from app.locations.models import City, Country
from app.main import app
from app.shipments.models import ShipmentRecord

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
RECIPIENT_ID = UUID("22222222-2222-4222-8222-222222222222")
OUTSIDER_ID = UUID("33333333-3333-4333-8333-333333333333")

SENDER = AuthenticatedUser(
    id=str(SENDER_ID),
    email="sender@chatvoice.test",
    name="Remitente",
    role="remitente",
    is_admin=False,
)
RECIPIENT = AuthenticatedUser(
    id=str(RECIPIENT_ID),
    email="recipient@chatvoice.test",
    name="Destinatario",
    role="receptor",
    is_admin=False,
)
OUTSIDER = AuthenticatedUser(
    id=str(OUTSIDER_ID),
    email="outsider@chatvoice.test",
    name="Ajeno",
    role="remitente",
    is_admin=False,
)


def make_user(user_id: UUID, email: str, name: str, role: str) -> AppUser:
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


class ChatVoiceTests(unittest.TestCase):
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
            ChatMessageRecord.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.tempdir = tempfile.TemporaryDirectory()
        self.addCleanup(self.tempdir.cleanup)
        storage_patch = patch.object(settings, "storage_root", self.tempdir.name)
        storage_patch.start()
        self.addCleanup(storage_patch.stop)
        self.addCleanup(self.engine.dispose)

        now = datetime.now(timezone.utc)
        self.shipment_id = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, SENDER.email, SENDER.name, "remitente"),
                    make_user(RECIPIENT_ID, RECIPIENT.email, RECIPIENT.name, "destinatario"),
                    make_user(OUTSIDER_ID, OUTSIDER.email, OUTSIDER.name, "remitente"),
                    ShipmentRecord(
                        id=self.shipment_id,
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
                        estado="EN_TRANSITO",
                        created_at=now,
                        updated_at=now,
                        remitente_id=SENDER_ID,
                        destinatario_id=RECIPIENT_ID,
                    ),
                ]
            )
            db.commit()

        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        self._as(SENDER)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _post_voice(
        self,
        *,
        content: bytes = b"fake-webm-audio",
        content_type: str = "audio/webm;codecs=opus",
        duration_ms: int = 2500,
    ):
        return self.client.post(
            f"/api/v1/shipments/{self.shipment_id}/messages/voice",
            files={"audio": ("nota.webm", content, content_type)},
            data={"duration_ms": str(duration_ms)},
        )

    def test_uploads_lists_and_downloads_voice_note(self) -> None:
        response = self._post_voice()
        self.assertEqual(201, response.status_code, response.text)
        message = response.json()
        self.assertEqual("voice", message["kind"])
        self.assertEqual("", message["body"])
        self.assertEqual("audio/webm", message["audio_mime_type"])
        self.assertEqual(2500, message["audio_duration_ms"])
        self.assertEqual(len(b"fake-webm-audio"), message["audio_size_bytes"])
        message_id = message["id"]

        stored = Path(self.tempdir.name) / "chat-voice" / str(self.shipment_id) / f"{message_id}.webm"
        self.assertTrue(stored.is_file())
        self.assertEqual(b"fake-webm-audio", stored.read_bytes())

        self._as(RECIPIENT)
        listing = self.client.get(f"/api/v1/shipments/{self.shipment_id}/messages")
        self.assertEqual(200, listing.status_code, listing.text)
        self.assertEqual(1, len(listing.json()))
        self.assertEqual("voice", listing.json()[0]["kind"])
        self.assertEqual(2500, listing.json()[0]["audio_duration_ms"])

        audio_response = self.client.get(
            f"/api/v1/shipments/{self.shipment_id}/messages/{message_id}/audio"
        )
        self.assertEqual(200, audio_response.status_code, audio_response.text)
        self.assertEqual(b"fake-webm-audio", audio_response.content)
        self.assertTrue(audio_response.headers["content-type"].startswith("audio/webm"))
        self.assertEqual("inline", audio_response.headers.get("content-disposition"))

        self._as(OUTSIDER)
        self.assertEqual(
            403,
            self.client.get(
                f"/api/v1/shipments/{self.shipment_id}/messages/{message_id}/audio"
            ).status_code,
        )
        self.assertEqual(403, self._post_voice().status_code)
        self._as(SENDER)

    def test_limits_four_voice_notes_per_actor_and_shipment(self) -> None:
        for _ in range(4):
            response = self._post_voice()
            self.assertEqual(201, response.status_code, response.text)

        fifth = self._post_voice()
        self.assertEqual(409, fifth.status_code, fifth.text)
        self.assertIn("4 notas de voz", fifth.json()["detail"])

        self._as(RECIPIENT)
        recipient_note = self._post_voice()
        self.assertEqual(201, recipient_note.status_code, recipient_note.text)

        with self.Session() as db:
            self.assertEqual(
                5,
                db.scalar(select(func.count()).select_from(ChatMessageRecord)),
            )
        files = list((Path(self.tempdir.name) / "chat-voice" / str(self.shipment_id)).glob("*.webm"))
        self.assertEqual(5, len(files))
        self._as(SENDER)

    def test_rejects_invalid_voice_payloads_and_closed_shipments(self) -> None:
        self.assertEqual(422, self._post_voice(content_type="text/plain").status_code)
        self.assertEqual(422, self._post_voice(duration_ms=0).status_code)
        self.assertEqual(422, self._post_voice(duration_ms=30_001).status_code)
        self.assertEqual(422, self._post_voice(content=b"").status_code)
        self.assertEqual(
            413,
            self._post_voice(content=b"x" * (10 * 1024 * 1024 + 1)).status_code,
        )

        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "CERRADO"
            db.commit()
        self.assertEqual(409, self._post_voice().status_code)
        with self.Session() as db:
            self.assertEqual(
                0,
                db.scalar(select(func.count()).select_from(ChatMessageRecord)),
            )
        self.assertFalse((Path(self.tempdir.name) / "chat-voice").exists())


if __name__ == "__main__":
    unittest.main()
