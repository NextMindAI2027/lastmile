from __future__ import annotations

import tempfile
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from jinja2 import Environment, StrictUndefined
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.commissions import admin_service
from app.commissions.models import (
    CommissionAccount,
    CommissionCollection,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.db.session import get_db
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile, ProfilePermission
from app.shipments.models import ShipmentContact, ShipmentRecord

ADMIN_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
CARRIER_ID = UUID("22222222-2222-4222-8222-222222222222")
RECIPIENT_ID = UUID("33333333-3333-4333-8333-333333333333")


def make_user(user_id: UUID, *, email: str, name: str, role: str, account_type_id: int = 2) -> AppUser:
    now = datetime.now(timezone.utc)
    return AppUser(
        id=user_id,
        email=email,
        name=name,
        password_hash="x",
        role=role,
        company="Empresa Prueba",
        phone="3001234567",
        address="Calle 1 # 2-3",
        city="Bogotá",
        country="Colombia",
        city_id="BOG",
        usage_type="personal",
        account_type_id=account_type_id,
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


class AdminChargesTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            Profile.__table__,
            ProfilePermission.__table__,
            AccountType.__table__,
            Country.__table__,
            City.__table__,
            AppUser.__table__,
            CommissionAccount.__table__,
            CommissionCollection.__table__,
            CommissionSettlement.__table__,
            CommissionSettlementItem.__table__,
            CommissionVasUsage.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add_all(
                [
                    Profile(
                        code="administrador",
                        database_role="admin",
                        display_name="Administrador",
                        description="Administrador",
                        is_active=True,
                        created_at=now,
                    ),
                    ProfilePermission(
                        profile_code="administrador",
                        permission_code="transaction:read_all",
                        description="Consultar transacciones",
                    ),
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    AccountType(id=2, name="Premium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(code="BOG", country_code="CO", name="Bogotá", is_active=True, created_at=now),
                ]
            )
            db.commit()
            self.shipment_id = uuid4()
            shipment = ShipmentRecord(
                id=self.shipment_id,
                nombre_resp_remitente="Remitente Prueba",
                empresa_remitente="",
                dir_recogida="Calle 1 # 2-3",
                hora_recogida=now,
                prioridad="MISMO_DIA",
                peso_kg=1,
                alto_cm=1,
                ancho_cm=1,
                largo_cm=1,
                descripcion_contenido="Caja de prueba",
                nota_paquete="",
                nombre_resp_destino="Receptor Prueba",
                empresa_destino="",
                hora_recibo_desde=now,
                hora_recibo_hasta=now,
                dir_entrega="Calle 4 # 5-6",
                precio_aceptado=Decimal("100000.00"),
                moneda="COP",
                estado="ENTREGADO",
                remitente_id=SENDER_ID,
                transportador_id=CARRIER_ID,
                destinatario_id=RECIPIENT_ID,
                created_at=now,
                updated_at=now,
            )
            contact = ShipmentContact(
                shipment_id=self.shipment_id,
                declared_value_amount=Decimal("100000.00"),
                declared_value_currency="COP",
                origin_contact="Remitente",
                origin_phone="3001234567",
                destination_contact="Receptor",
                destination_phone="3007654321",
                destination_email="recipient@example.com",
                payment_timing="contra_entrega",
                payment_method="efectivo",
                payment_provider="",
                created_at=now,
                updated_at=now,
            )
            db.add_all(
                [
                    make_user(SENDER_ID, email="sender@example.com", name="Actor Remitente", role="remitente"),
                    make_user(CARRIER_ID, email="carrier@example.com", name="Actor Transportador", role="transportista"),
                    make_user(RECIPIENT_ID, email="recipient@example.com", name="Actor Receptor", role="destinatario", account_type_id=1),
                    shipment,
                    contact,
                ]
            )
            db.flush()

            sender_account = CommissionAccount(
                id=uuid4(),
                user_id=SENDER_ID,
                currency="COP",
                balance=Decimal("15000.00"),
                status="active",
                created_at=now,
                updated_at=now,
            )
            carrier_account = CommissionAccount(
                id=uuid4(),
                user_id=CARRIER_ID,
                currency="COP",
                balance=Decimal("5000.00"),
                status="active",
                created_at=now,
                updated_at=now,
            )
            db.add_all([sender_account, carrier_account])
            db.flush()

            self.freight_settlement_id = uuid4()
            self.vas_settlement_id = uuid4()
            db.add_all(
                [
                    CommissionSettlement(
                        id=self.freight_settlement_id,
                        account_id=sender_account.id,
                        user_id=SENDER_ID,
                        shipment_id=self.shipment_id,
                        charge_key="freight",
                        charge_kind="freight",
                        vas_service=None,
                        payment_timing="contra_entrega",
                        event="delivery",
                        freight_amount=Decimal("100000.00"),
                        freight_currency="COP",
                        total_amount=Decimal("15000.00"),
                        currency="COP",
                        status="settled",
                        settled_at=now,
                        created_at=now,
                    ),
                    CommissionSettlement(
                        id=self.vas_settlement_id,
                        account_id=carrier_account.id,
                        user_id=CARRIER_ID,
                        shipment_id=self.shipment_id,
                        charge_key="vas:tracking:3",
                        charge_kind="vas",
                        vas_service="tracking",
                        payment_timing="por_demanda",
                        event="vas",
                        freight_amount=Decimal("0"),
                        freight_currency="COP",
                        total_amount=Decimal("5000.00"),
                        currency="COP",
                        status="settled",
                        settled_at=now,
                        created_at=now,
                    ),
                ]
            )
            db.flush()
            db.add_all(
                [
                    CommissionSettlementItem(
                        id=uuid4(),
                        settlement_id=self.freight_settlement_id,
                        tariff_id="t-fixed",
                        tariff_name="Envío estándar",
                        tariff_type="fijo",
                        tariff_value=Decimal("3.75"),
                        applied_amount=Decimal("15000.00"),
                        currency="COP",
                        created_at=now,
                    ),
                    CommissionSettlementItem(
                        id=uuid4(),
                        settlement_id=self.vas_settlement_id,
                        tariff_id="v-tracking-add",
                        tariff_name="Tracking Envío Adicional",
                        tariff_type="fijo",
                        tariff_value=Decimal("1.25"),
                        applied_amount=Decimal("5000.00"),
                        currency="COP",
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
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(ADMIN_ID),
            email="admin@example.com",
            name="Admin",
            role="administrador",
            is_admin=True,
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_lists_charge_shipments_master_summary(self) -> None:
        response = self.client.get("/api/v1/admin/commissions/shipments")
        self.assertEqual(200, response.status_code, response.text)
        rows = response.json()
        self.assertEqual(1, len(rows))
        master = rows[0]
        self.assertEqual(str(self.shipment_id), master["shipment_id"])
        self.assertEqual(2, master["settlement_count"])
        self.assertEqual("20000.00", master["total_charged"])
        self.assertEqual("Actor Remitente", master["sender_name"])
        self.assertEqual("Actor Transportador", master["carrier_name"])
        self.assertEqual("Actor Receptor", master["recipient_name"])
        charged = {row["user_email"]: row for row in master["charged_users"]}
        self.assertEqual({"sender@example.com", "carrier@example.com"}, set(charged))
        self.assertEqual("15000.00", charged["sender@example.com"]["total_charged"])
        self.assertEqual("5000.00", charged["carrier@example.com"]["total_charged"])
        self.assertEqual("remitente", charged["sender@example.com"]["user_role"])

        filtered = self.client.get("/api/v1/admin/commissions/shipments?query=remitente")
        self.assertEqual(200, filtered.status_code)
        self.assertEqual(1, len(filtered.json()))
        empty = self.client.get("/api/v1/admin/commissions/shipments?query=noexiste")
        self.assertEqual([], empty.json())

    def test_detail_contains_shipment_and_all_charge_settlements(self) -> None:
        response = self.client.get(f"/api/v1/admin/commissions/shipments/{self.shipment_id}")
        self.assertEqual(200, response.status_code, response.text)
        detail = response.json()
        self.assertEqual("Caja de prueba", detail["description"])
        self.assertEqual("contra_entrega", detail["payment_timing"])
        self.assertEqual("20000.00", detail["total_charged"])
        self.assertEqual(2, len(detail["settlements"]))
        by_kind = {row["charge_kind"]: row for row in detail["settlements"]}
        self.assertEqual("sender@example.com", by_kind["freight"]["user_email"])
        self.assertEqual("Envío estándar", by_kind["freight"]["items"][0]["tariff_name"])
        self.assertEqual("tracking", by_kind["vas"]["vas_service"])
        self.assertEqual("carrier@example.com", by_kind["vas"]["user_email"])
        charged = {row["user_email"]: row for row in detail["charged_users"]}
        self.assertEqual({"sender@example.com", "carrier@example.com"}, set(charged))

        missing = self.client.get(f"/api/v1/admin/commissions/shipments/{uuid4()}")
        self.assertEqual(404, missing.status_code)

    def test_vas_settlement_detail_counts_usages(self) -> None:
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add_all(
                [
                    CommissionVasUsage(
                        id=uuid4(),
                        shipment_id=self.shipment_id,
                        user_id=CARRIER_ID,
                        service="tracking",
                        sequence=sequence,
                        reference_id=None,
                        free_limit=2,
                        billable=sequence > 2,
                        tariff_id="v-tracking-add",
                        tariff_name="Tracking Envío Adicional",
                        tariff_type="fijo",
                        tariff_value=Decimal("1.25"),
                        amount=Decimal("5000.00") if sequence > 2 else Decimal("0.00"),
                        currency="COP",
                        settlement_id=self.vas_settlement_id if sequence == 3 else None,
                        occurred_at=now,
                        created_at=now,
                    )
                    for sequence in (1, 2, 3)
                ]
            )
            db.commit()

        response = self.client.get(f"/api/v1/admin/commissions/shipments/{self.shipment_id}")
        self.assertEqual(200, response.status_code, response.text)
        vas = next(row for row in response.json()["settlements"] if row["charge_kind"] == "vas")
        detail = vas["vas_detail"]
        self.assertEqual("Tracking Envío Adicional", detail["service_label"])
        self.assertEqual("Consultas de tracking realizadas", detail["total_label"])
        self.assertEqual("Consultas de tracking adicionales realizadas", detail["additional_label"])
        self.assertEqual(3, detail["total_usages"])
        self.assertEqual(1, detail["additional_usages"])
        self.assertEqual(2, detail["free_usages"])
        self.assertEqual(2, detail["free_limit"])
        self.assertEqual(3, detail["current_sequence"])
        self.assertEqual(3, len(detail["usages"]))
        self.assertEqual(1, sum(1 for row in detail["usages"] if row["is_current"]))
        self.assertTrue(detail["usages"][-1]["is_current"])

    def test_generates_and_emails_account_statement_to_actor_with_pdf(self) -> None:
        sent_calls: list[dict] = []
        environment = Environment(autoescape=True, undefined=StrictUndefined)

        def fake_send_email(**kwargs):
            environment.from_string(kwargs["template"]).render(kwargs["context"])
            sent_calls.append(kwargs)
            return SimpleNamespace(message_id="<msg-1@example.com>")

        with patch.object(admin_service, "send_email", side_effect=fake_send_email):
            response = self.client.post(
                f"/api/v1/admin/commissions/settlements/{self.freight_settlement_id}/account-statement"
            )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertTrue(body["sent"])
        self.assertEqual("sender@example.com", body["recipient"])
        self.assertEqual("Actor Remitente", body["actor_name"])
        self.assertEqual("15000.00", body["amount"])
        self.assertEqual("COP", body["currency"])
        self.assertTrue(body["statement_number"].startswith("CC-"))

        self.assertEqual(1, len(sent_calls))
        call = sent_calls[0]
        self.assertEqual("sender@example.com", call["to"])
        self.assertIn(body["statement_number"], call["subject"])
        self.assertEqual("Actor Remitente", call["context"]["NOMBRE_ACTOR"])
        self.assertEqual("Envío estándar", call["context"]["ITEMS"][0]["tariff_name"])
        attachments = call["attachments"]
        self.assertEqual(1, len(attachments))
        self.assertTrue(attachments[0].content.startswith(b"%PDF"))
        self.assertTrue(attachments[0].filename.endswith(".pdf"))
        self.assertEqual("application/pdf", attachments[0].mime_type)

    def test_generates_and_emails_account_statement_by_user(self) -> None:
        sent_calls: list[dict] = []
        environment = Environment(autoescape=True, undefined=StrictUndefined)

        def fake_send_email(**kwargs):
            environment.from_string(kwargs["template"]).render(kwargs["context"])
            sent_calls.append(kwargs)
            return SimpleNamespace(message_id="<user-msg-1@example.com>")

        with patch.object(admin_service, "send_email", side_effect=fake_send_email):
            response = self.client.post(
                f"/api/v1/admin/commissions/users/{SENDER_ID}/account-statement"
            )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertTrue(body["sent"])
        self.assertEqual(str(SENDER_ID), body["user_id"])
        self.assertEqual("sender@example.com", body["recipient"])
        self.assertEqual("Actor Remitente", body["actor_name"])
        self.assertEqual("15000.00", body["billed_total"])
        self.assertEqual("0.00", body["collected_total"])
        self.assertEqual("15000.00", body["outstanding_total"])
        self.assertEqual(1, body["settlement_count"])
        self.assertTrue(body["statement_number"].startswith("CC-USR-"))
        self.assertEqual("<user-msg-1@example.com>", body["message_id"])

        self.assertEqual(1, len(sent_calls))
        call = sent_calls[0]
        self.assertEqual("sender@example.com", call["to"])
        self.assertIn(body["statement_number"], call["subject"])
        self.assertEqual("Actor Remitente", call["context"]["NOMBRE_ACTOR"])
        self.assertEqual("COP 15.000,00", call["context"]["TOTAL_LIQUIDADO"])
        self.assertEqual("COP 0,00", call["context"]["TOTAL_RECAUDADO"])
        self.assertEqual("COP 15.000,00", call["context"]["CARTERA_PENDIENTE"])
        self.assertEqual(1, len(call["context"]["ITEMS"]))
        self.assertEqual("Comisión de flete · Entrega", call["context"]["ITEMS"][0]["concept"])
        self.assertTrue(call["context"]["ITEMS"][0]["code"])
        attachments = call["attachments"]
        self.assertEqual(1, len(attachments))
        self.assertTrue(attachments[0].content.startswith(b"%PDF"))
        self.assertTrue(attachments[0].filename.endswith(".pdf"))
        self.assertEqual("application/pdf", attachments[0].mime_type)

        missing = self.client.post(
            f"/api/v1/admin/commissions/users/{uuid4()}/account-statement"
        )
        self.assertEqual(404, missing.status_code)

        with self.Session() as db:
            recipient = db.get(AppUser, RECIPIENT_ID)
            recipient.email = ""
            db.commit()
        no_email = self.client.post(
            f"/api/v1/admin/commissions/users/{RECIPIENT_ID}/account-statement"
        )
        self.assertEqual(409, no_email.status_code)

    def test_statement_email_returns_error_when_email_service_fails(self) -> None:
        from app.email.service import EmailConfigurationError

        with patch.object(
            admin_service,
            "send_email",
            side_effect=EmailConfigurationError("El servicio de email está deshabilitado"),
        ):
            response = self.client.post(
                f"/api/v1/admin/commissions/settlements/{self.vas_settlement_id}/account-statement"
            )
        self.assertEqual(502, response.status_code)
        self.assertIn("cuenta de cobro", response.json()["detail"])

        missing = self.client.post(
            f"/api/v1/admin/commissions/settlements/{uuid4()}/account-statement"
        )
        self.assertEqual(404, missing.status_code)


if __name__ == "__main__":
    unittest.main()
