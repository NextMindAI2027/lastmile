from __future__ import annotations

import unittest
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.locations.models import City, Country
from app.main import app
from app.referrals.models import UserReferral
from app.shipments.models import ShipmentRecord

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
REFERRED_CARRIER_ID = UUID("33333333-3333-4333-8333-333333333333")
PREVIOUS_CARRIER_ID = UUID("44444444-4444-4444-8444-444444444444")
STRANGER_CARRIER_ID = UUID("55555555-5555-4555-8555-555555555555")
INACTIVE_REFERRED_ID = UUID("66666666-6666-4666-8666-666666666666")


def make_user(user_id: UUID, role: str) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=str(user_id),
        email=f"{user_id}@mail.co",
        name=role,
        role=role,
        is_admin=False,
    )


class CarrierOptionsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            Country.__table__,
            City.__table__,
            AccountType.__table__,
            AppUser.__table__,
            UserReferral.__table__,
            ShipmentRecord.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add(Country(code="CO", name="Colombia"))
            db.add(City(code="BOG", country_code="CO", name="Bogotá"))
            db.add(AccountType(id=1, name="Freemium", description="", created_at=now))
            db.add_all(
                [
                    self._user(SENDER_ID, "remitente", "sender@mail.co", now=now),
                    self._user(REFERRED_CARRIER_ID, "transportista", "referred@mail.co", now=now),
                    self._user(PREVIOUS_CARRIER_ID, "transportista", "previous@mail.co", now=now),
                    self._user(STRANGER_CARRIER_ID, "transportista", "stranger@mail.co", now=now),
                    self._user(
                        INACTIVE_REFERRED_ID,
                        "transportista",
                        "inactive@mail.co",
                        now=now,
                        active=False,
                    ),
                ]
            )
            db.add(UserReferral(referrer_id=SENDER_ID, referred_id=REFERRED_CARRIER_ID))
            db.add(UserReferral(referrer_id=SENDER_ID, referred_id=INACTIVE_REFERRED_ID))
            db.add(
                ShipmentRecord(
                    id=uuid4(),
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="Empresa",
                    dir_recogida="Origen",
                    hora_recogida=now,
                    prioridad="normal",
                    hora_entrega_sugerida=now,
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
                    estado="ENTREGADO",
                    created_at=now,
                    updated_at=now,
                    remitente_id=SENDER_ID,
                    transportador_id=PREVIOUS_CARRIER_ID,
                )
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

    def _user(
        self,
        user_id: UUID,
        role: str,
        email: str,
        *,
        now: datetime,
        active: bool = True,
    ) -> AppUser:
        return AppUser(
            id=user_id,
            email=email,
            name=email.split("@", 1)[0],
            password_hash="hash",
            role=role,
            company="",
            phone="3000000000",
            address="",
            city="Bogotá",
            country="Colombia",
            city_id="BOG",
            usage_type="personal",
            account_type_id=1,
            bc_node_id=str(uuid4()),
            public_key_b64="key",
            rating_avg=Decimal("0.00"),
            rating_count=0,
            is_active=active,
            is_staff=False,
            is_superuser=False,
            is_verified=False,
            created_at=now,
            updated_at=now,
        )

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def test_lists_only_referred_and_previous_carriers(self) -> None:
        self._as(make_user(SENDER_ID, "remitente"))

        response = self.client.get("/api/v1/shipments/carriers")

        self.assertEqual(200, response.status_code)
        ids = {row["id"] for row in response.json()}
        self.assertEqual({str(REFERRED_CARRIER_ID), str(PREVIOUS_CARRIER_ID)}, ids)

    def test_rejects_users_who_are_not_senders(self) -> None:
        self._as(make_user(REFERRED_CARRIER_ID, "transportista"))

        response = self.client.get("/api/v1/shipments/carriers")

        self.assertEqual(403, response.status_code)


if __name__ == "__main__":
    unittest.main()
