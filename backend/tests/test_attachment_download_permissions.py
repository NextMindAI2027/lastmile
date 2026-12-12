from __future__ import annotations

import unittest
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app
from app.shipments.models import ShipmentAttachment, ShipmentRecord


def make_user(user_id: UUID, role: str, *, is_admin: bool = False) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{user_id}@example.com",
        name=role,
        role=role,
        is_admin=is_admin,
    )


class AttachmentDownloadPermissionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        ShipmentRecord.__table__.create(self.engine)
        ShipmentAttachment.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.shipment_id = uuid4()
        self.document_id = uuid4()
        self.evidence_id = uuid4()
        self.sender_id = uuid4()
        self.recipient_id = uuid4()
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add(
                ShipmentRecord(
                    id=self.shipment_id,
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="",
                    dir_recogida="Calle 1 # 2-3",
                    hora_recogida=now,
                    prioridad="MISMO_DIA",
                    peso_kg=1,
                    alto_cm=1,
                    ancho_cm=1,
                    largo_cm=1,
                    descripcion_contenido="Caja",
                    nota_paquete="",
                    nombre_resp_destino="Receptor",
                    empresa_destino="",
                    hora_recibo_desde=now,
                    hora_recibo_hasta=now,
                    dir_entrega="Calle 4 # 5-6",
                    created_at=now,
                    updated_at=now,
                    remitente_id=self.sender_id,
                    destinatario_id=self.recipient_id,
                )
            )
            db.add_all(
                [
                    ShipmentAttachment(
                        id=self.document_id,
                        shipment_id=self.shipment_id,
                        kind="factura",
                        original_name="factura.pdf",
                        stored_name="factura.pdf",
                        file_path="documentos-inexistentes/factura.pdf",
                        content_type="application/pdf",
                        document_number="FAC-001",
                        size_bytes=10,
                        created_at=now,
                    ),
                    ShipmentAttachment(
                        id=self.evidence_id,
                        shipment_id=self.shipment_id,
                        kind="firma",
                        original_name="firma.png",
                        stored_name="firma.png",
                        file_path="documentos-inexistentes/firma.png",
                        content_type="image/png",
                        size_bytes=10,
                        created_at=now,
                    ),
                ]
            )
            db.commit()

        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def _download(self, attachment_id: UUID):
        return self.client.get(
            f"/api/v1/shipments/{self.shipment_id}/attachments/{attachment_id}/file"
        )

    def test_sender_can_request_document_attachment(self) -> None:
        self._as(make_user(self.sender_id, "remitente"))
        # Supera la autorización; el archivo no existe en la prueba.
        self.assertEqual(404, self._download(self.document_id).status_code)

    def test_recipient_can_request_document_attachment(self) -> None:
        self._as(make_user(self.recipient_id, "receptor"))
        # Supera la autorización; el archivo no existe en la prueba.
        self.assertEqual(404, self._download(self.document_id).status_code)

    def test_sender_can_request_evidence_attachment(self) -> None:
        self._as(make_user(self.sender_id, "remitente"))
        self.assertEqual(404, self._download(self.evidence_id).status_code)

    def test_admin_can_request_document_attachment(self) -> None:
        self._as(make_user(uuid4(), "administrador", is_admin=True))
        self.assertEqual(404, self._download(self.document_id).status_code)


if __name__ == "__main__":
    unittest.main()
