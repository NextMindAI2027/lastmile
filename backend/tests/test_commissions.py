from __future__ import annotations

import tempfile
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.commissions.finance_service import (
    build_finance_dashboard,
    create_commission_collection,
)
from app.commissions.models import (
    CommissionAccount,
    CommissionCollection,
    CommissionSettlement,
    CommissionSettlementItem,
    CommissionVasUsage,
)
from app.commissions.schemas import CommissionCollectionCreate
from app.commissions.service import (
    ensure_commission_account,
    record_vas_usage,
    reliquidate_standard_freight_commissions,
    serialize_account,
    settle_shipment_commissions,
)
from app.core.config import settings
from app.db.session import get_db
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile
from app.rates.models import RateManagementSettings
from app.ratings.models import ShipmentRatingRecord
from app.shipments.evidence import store_reception_evidence
from app.shipments.models import ShipmentAttachment, ShipmentContact, ShipmentRecord
from app.shipments.receipt import build_receipt_pdf, build_shipment_receipt

SENDER_ID = UUID("11111111-1111-4111-8111-111111111111")
CARRIER_ID = UUID("22222222-2222-4222-8222-222222222222")
RECIPIENT_ID = UUID("33333333-3333-4333-8333-333333333333")
ADMIN_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")


VAS_TARIFFS = [
    {
        "id": "v-tracking",
        "name": "Tracking del envío",
        "value": 0.5,
        "type": "fijo",
        "desc": "",
        "active": True,
        "freeLimit": 2,
    },
    {
        "id": "v-tracking-add",
        "name": "Tracking Envío Adicional",
        "value": 0.75,
        "type": "fijo",
        "desc": "",
        "active": True,
        "freeLimit": 0,
    },
    {
        "id": "v-docs",
        "name": "Gestión de documentos adjuntos",
        "value": 0.75,
        "type": "fijo",
        "desc": "",
        "active": True,
        "freeLimit": 2,
    },
    {
        "id": "v-evidence",
        "name": "Evidencia de envío",
        "value": 1.25,
        "type": "fijo",
        "desc": "",
        "active": True,
        "freeLimit": 2,
    },
]


def make_state(
    *,
    assignments: dict[str, list[str]] | None = None,
    default_rates: list[dict] | None = None,
    tariffs: list[dict] | None = None,
    vas_tariffs: list[dict] | None = None,
) -> dict:
    commission = tariffs or [
        {"id": "t-fixed", "name": "Envío estándar", "value": 2.0, "type": "fijo", "desc": "", "active": True},
        {"id": "t-pct", "name": "Comisión variable", "value": 5.0, "type": "porcentaje", "desc": "", "active": True},
    ]
    vas = vas_tariffs or []
    empty = {"comision": [], "vas": [], "suscripcion": [], "publicidad": []}
    premium_personal = {**empty, "comision": commission, "vas": vas}
    premium_empresarial = {**empty, "comision": commission, "vas": vas}
    return {
        "data": {
            "empresarial": {"freemium": dict(empty), "premium": premium_empresarial},
            "personal": {"freemium": dict(empty), "premium": premium_personal},
        },
        "currency": {
            "currency": "COP",
            "trm": 4000,
            "trmSource": "manual",
            "trmLastUpdate": None,
        },
        "projections": {},
        "checked": [],
        "assignments": assignments or {},
        "defaultRates": default_rates or [],
    }


def make_user(
    user_id: UUID,
    *,
    role: str,
    email: str,
    account_type_id: int,
    usage_type: str = "personal",
) -> AppUser:
    now = datetime.now(timezone.utc)
    return AppUser(
        id=user_id,
        email=email,
        name=f"Usuario {role}",
        password_hash="x",
        role=role,
        company="",
        phone="",
        city="Bogotá",
        country="Colombia",
        city_id="BOG",
        usage_type=usage_type,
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


def make_shipment(
    *,
    sender_id: UUID = SENDER_ID,
    carrier_id: UUID = CARRIER_ID,
    recipient_id: UUID = RECIPIENT_ID,
    price: Decimal = Decimal("100000.00"),
    currency: str = "COP",
    payment_timing: str = "pago_recogida",
) -> tuple[ShipmentRecord, ShipmentContact]:
    now = datetime.now(timezone.utc)
    shipment_id = uuid4()
    shipment = ShipmentRecord(
        id=shipment_id,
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
        precio_aceptado=price,
        moneda=currency,
        estado="EN_TRANSITO",
        remitente_id=sender_id,
        transportador_id=carrier_id,
        destinatario_id=recipient_id,
        created_at=now,
        updated_at=now,
    )
    contact = ShipmentContact(
        shipment_id=shipment_id,
        declared_value_amount=Decimal("100000.00"),
        declared_value_currency="COP",
        origin_contact="Remitente",
        origin_phone="3001234567",
        destination_contact="Receptor",
        destination_phone="3007654321",
        destination_email="recipient@example.com",
        payment_timing=payment_timing,
        payment_method="efectivo",
        payment_provider="",
        created_at=now,
        updated_at=now,
    )
    return shipment, contact


class CommissionSettlementTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            Profile.__table__,
            AccountType.__table__,
            Country.__table__,
            City.__table__,
            AppUser.__table__,
            RateManagementSettings.__table__,
            CommissionAccount.__table__,
            CommissionCollection.__table__,
            CommissionSettlement.__table__,
            CommissionSettlementItem.__table__,
            CommissionVasUsage.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentAttachment.__table__,
            ShipmentRatingRecord.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add_all(
                [
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    AccountType(id=2, name="Premium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(code="BOG", country_code="CO", name="Bogotá", is_active=True, created_at=now),
                ]
            )
            db.commit()

    def tearDown(self) -> None:
        self.engine.dispose()

    def _seed_shipment(self, db: Session, **kwargs) -> ShipmentRecord:
        shipment, contact = make_shipment(**kwargs)
        db.add(shipment)
        db.add(contact)
        db.flush()
        return shipment

    def test_settles_explicit_premium_tariffs_on_pickup_and_is_idempotent(self) -> None:
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=2),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(
                            assignments={
                                str(SENDER_ID): ["comision|t-fixed", "comision|t-pct"],
                                str(CARRIER_ID): ["comision|t-fixed"],
                            }
                        ),
                    ),
                ]
            )
            shipment = self._seed_shipment(db, payment_timing="pago_recogida")
            db.commit()

            created = settle_shipment_commissions(db, shipment, "pickup")
            db.commit()

            self.assertEqual(2, len(created))
            sender_account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == SENDER_ID))
            carrier_account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == CARRIER_ID))
            self.assertEqual(Decimal("13000.00"), sender_account.balance)
            self.assertEqual(Decimal("8000.00"), carrier_account.balance)
            self.assertEqual("active", sender_account.status)

            sender_settlement = db.scalar(
                select(CommissionSettlement).where(CommissionSettlement.user_id == SENDER_ID)
            )
            self.assertEqual(Decimal("13000.00"), sender_settlement.total_amount)
            self.assertEqual("pago_recogida", sender_settlement.payment_timing)
            self.assertEqual("pickup", sender_settlement.event)
            items = db.scalars(
                select(CommissionSettlementItem)
                .where(CommissionSettlementItem.settlement_id == sender_settlement.id)
                .order_by(CommissionSettlementItem.tariff_id.asc())
            ).all()
            self.assertEqual(2, len(items))
            self.assertEqual({Decimal("8000.00"), Decimal("5000.00")}, {item.applied_amount for item in items})

            self.assertEqual([], settle_shipment_commissions(db, shipment, "delivery"))
            self.assertEqual([], settle_shipment_commissions(db, shipment, "pickup"))
            db.commit()
            self.assertEqual(2, len(db.scalars(select(CommissionSettlement)).all()))
            db.refresh(sender_account)
            self.assertEqual(Decimal("13000.00"), sender_account.balance)

    def test_contra_entrega_settles_on_delivery_and_skips_freemium_participants(self) -> None:
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=1),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=2),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=2),
                    RateManagementSettings(
                        id=1,
                        state=make_state(assignments={str(CARRIER_ID): ["comision|t-pct"]}),
                    ),
                ]
            )
            shipment = self._seed_shipment(db, price=Decimal("50000.00"), payment_timing="contra_entrega")
            db.commit()

            self.assertEqual([], settle_shipment_commissions(db, shipment, "pickup"))
            created = settle_shipment_commissions(db, shipment, "delivery")
            db.commit()

            self.assertEqual(1, len(created))
            settlement = created[0]
            self.assertEqual(CARRIER_ID, settlement.user_id)
            self.assertEqual(Decimal("2500.00"), settlement.total_amount)
            self.assertEqual("delivery", settlement.event)
            self.assertIsNone(
                db.scalar(select(CommissionSettlement).where(CommissionSettlement.user_id == SENDER_ID))
            )
            self.assertIsNone(
                db.scalar(select(CommissionSettlement).where(CommissionSettlement.user_id == RECIPIENT_ID))
            )

    def test_default_rates_fallback_and_receipt_contains_settlement_detail(self) -> None:
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=1),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(
                            default_rates=[
                                {
                                    "id": "dr-personal-premium-comision-envio-estandar",
                                    "usage": "personal",
                                    "account": "premium",
                                    "category": "comision",
                                    "tariffName": "Envío estándar",
                                }
                            ]
                        ),
                    ),
                ]
            )
            shipment = self._seed_shipment(db, price=Decimal("20000.00"), payment_timing="contra_entrega")
            db.commit()

            settle_shipment_commissions(db, shipment, "delivery")
            db.commit()

            receipt = build_shipment_receipt(db, shipment, SENDER_ID)
            self.assertEqual(1, len(receipt.commission_settlements))
            settlement = receipt.commission_settlements[0]
            self.assertEqual(str(SENDER_ID), settlement.user_id)
            self.assertEqual("Usuario remitente", settlement.user_name)
            self.assertEqual(Decimal("8000.00"), settlement.total_amount)
            self.assertEqual(1, len(settlement.items))
            self.assertEqual("Envío estándar", settlement.items[0].tariff_name)
            pdf = build_receipt_pdf(receipt, db)
            self.assertTrue(pdf.startswith(b"%PDF"))

    def test_reliquidates_standard_freight_commissions_to_configured_percentage(self) -> None:
        assignments = {
            str(SENDER_ID): ["comision|t-standard"],
            str(CARRIER_ID): ["comision|t-standard"],
        }
        fixed_tariff = [
            {"id": "t-standard", "name": "Envío estándar", "value": 2.0, "type": "fijo", "desc": "", "active": True},
        ]
        percentage_tariff = [
            {"id": "t-standard", "name": "Envío estándar", "value": 4.0, "type": "porcentaje", "desc": "", "active": True},
        ]
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=2),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(tariffs=fixed_tariff, assignments=assignments),
                    ),
                ]
            )
            shipment = self._seed_shipment(
                db,
                price=Decimal("58000.00"),
                payment_timing="pago_recogida",
            )
            db.commit()

            created = settle_shipment_commissions(db, shipment, "pickup")
            db.commit()
            self.assertEqual(2, len(created))

            settings = db.get(RateManagementSettings, 1)
            settings.state = make_state(tariffs=percentage_tariff, assignments=assignments)
            db.commit()

            summary = reliquidate_standard_freight_commissions(db)
            db.commit()

            self.assertEqual(2, summary.settlements_updated)
            self.assertEqual(2, summary.items_updated)
            self.assertEqual(Decimal("16000.00"), summary.previous_total)
            self.assertEqual(Decimal("4640.00"), summary.new_total)
            self.assertEqual(Decimal("-11360.00"), summary.balance_adjustment)

            for user_id in (SENDER_ID, CARRIER_ID):
                account = db.scalar(
                    select(CommissionAccount).where(CommissionAccount.user_id == user_id)
                )
                self.assertEqual(Decimal("2320.00"), account.balance)
                settlement = db.scalar(
                    select(CommissionSettlement).where(CommissionSettlement.user_id == user_id)
                )
                self.assertEqual(Decimal("2320.00"), settlement.total_amount)
                item = db.scalar(
                    select(CommissionSettlementItem).where(
                        CommissionSettlementItem.settlement_id == settlement.id
                    )
                )
                self.assertEqual("porcentaje", item.tariff_type)
                self.assertEqual(Decimal("4"), item.tariff_value)
                self.assertEqual(Decimal("2320.00"), item.applied_amount)

            again = reliquidate_standard_freight_commissions(db)
            db.commit()
            self.assertEqual(0, again.settlements_updated)
            self.assertEqual(0, again.items_updated)
            self.assertEqual(Decimal("0.00"), again.balance_adjustment)
            for user_id in (SENDER_ID, CARRIER_ID):
                account = db.scalar(
                    select(CommissionAccount).where(CommissionAccount.user_id == user_id)
                )
                self.assertEqual(Decimal("2320.00"), account.balance)

    def test_finance_dashboard_and_collection_ledger(self) -> None:
        assignments = {
            str(SENDER_ID): ["comision|t-standard"],
            str(CARRIER_ID): ["comision|t-standard"],
        }
        percentage_tariff = [
            {"id": "t-standard", "name": "Envío estándar", "value": 4.0, "type": "porcentaje", "desc": "", "active": True},
        ]
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=2),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(tariffs=percentage_tariff, assignments=assignments),
                    ),
                ]
            )
            shipment = self._seed_shipment(
                db,
                price=Decimal("100000.00"),
                payment_timing="pago_recogida",
            )
            db.commit()

            self.assertEqual(2, len(settle_shipment_commissions(db, shipment, "pickup")))
            db.commit()

            dashboard = build_finance_dashboard(db)
            self.assertEqual(Decimal("8000.00"), dashboard.billed_total)
            self.assertEqual(Decimal("0.00"), dashboard.collected_total)
            self.assertEqual(Decimal("8000.00"), dashboard.outstanding_total)
            self.assertEqual(Decimal("0.00"), dashboard.collection_rate)
            self.assertEqual(Decimal("100.00"), dashboard.portfolio_level)
            self.assertEqual(Decimal("8000.00"), dashboard.freight_total)
            self.assertEqual(Decimal("0.00"), dashboard.vas_total)
            self.assertEqual(2, dashboard.accounts_with_debt)
            self.assertEqual(Decimal("8000.00"), dashboard.aging[0].amount)
            self.assertEqual("Envío estándar", dashboard.by_tariff[0].tariff_name)
            self.assertEqual(Decimal("8000.00"), dashboard.by_tariff[0].applied_total)

            sender_account = db.scalar(
                select(CommissionAccount).where(CommissionAccount.user_id == SENDER_ID)
            )
            collection = create_commission_collection(
                db,
                sender_account.id,
                CommissionCollectionCreate(
                    amount=Decimal("1500.00"),
                    method="transferencia",
                    reference="TRX-001",
                ),
                admin_id=str(ADMIN_ID),
            )
            db.commit()
            self.assertEqual("remitente", collection.user_role)
            self.assertEqual("transferencia", collection.method)

            dashboard = build_finance_dashboard(db)
            self.assertEqual(Decimal("1500.00"), dashboard.collected_total)
            self.assertEqual(Decimal("6500.00"), dashboard.outstanding_total)
            self.assertEqual(Decimal("18.75"), dashboard.collection_rate)
            self.assertEqual(Decimal("81.25"), dashboard.portfolio_level)
            self.assertEqual(1, dashboard.collections_count)
            sender_summary = next(
                row for row in dashboard.accounts if row.user_id == str(SENDER_ID)
            )
            self.assertEqual(Decimal("1500.00"), sender_summary.collected_total)
            self.assertEqual(Decimal("2500.00"), sender_summary.outstanding_total)

            with self.assertRaises(HTTPException) as context:
                create_commission_collection(
                    db,
                    sender_account.id,
                    CommissionCollectionCreate(amount=Decimal("3000.00")),
                    admin_id=str(ADMIN_ID),
                )
            self.assertEqual(409, context.exception.status_code)

            create_commission_collection(
                db,
                sender_account.id,
                CommissionCollectionCreate(amount=Decimal("2500.00")),
                admin_id=str(ADMIN_ID),
            )
            db.commit()
            dashboard = build_finance_dashboard(db)
            self.assertEqual(Decimal("4000.00"), dashboard.collected_total)
            self.assertEqual(Decimal("4000.00"), dashboard.outstanding_total)
            self.assertEqual(Decimal("50.00"), dashboard.collection_rate)
            self.assertEqual(Decimal("50.00"), dashboard.portfolio_level)
            self.assertEqual(1, dashboard.accounts_with_debt)

            with self.assertRaises(HTTPException) as context:
                create_commission_collection(
                    db,
                    sender_account.id,
                    CommissionCollectionCreate(amount=Decimal("1.00")),
                    admin_id=str(ADMIN_ID),
                )
            self.assertEqual(409, context.exception.status_code)

    def test_suspended_account_does_not_receive_new_settlements(self) -> None:
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=2),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(assignments={str(SENDER_ID): ["comision|t-fixed"], str(CARRIER_ID): ["comision|t-fixed"]}),
                    ),
                ]
            )
            shipment = self._seed_shipment(db, payment_timing="pago_recogida")
            carrier_account = ensure_commission_account(db, CARRIER_ID)
            carrier_account.status = "suspended"
            db.commit()

            created = settle_shipment_commissions(db, shipment, "pickup")
            db.commit()
            self.assertEqual([SENDER_ID], [item.user_id for item in created])
            db.refresh(carrier_account)
            self.assertEqual(Decimal("0.00"), carrier_account.balance)

            account_out = serialize_account(db, db.get(AppUser, CARRIER_ID))
            self.assertEqual("suspended", account_out.status)

    def test_account_endpoint_exposes_balance_and_settlements(self) -> None:
        with self.Session() as db:
            db.add_all(
                [
                    make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                    make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=1),
                    make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=1),
                    RateManagementSettings(
                        id=1,
                        state=make_state(assignments={str(SENDER_ID): ["comision|t-fixed"]}),
                    ),
                ]
            )
            shipment = self._seed_shipment(db, payment_timing="pago_recogida")
            db.commit()
            settle_shipment_commissions(db, shipment, "pickup")
            db.commit()

        client = TestClient(app)
        self.addCleanup(client.close)
        self.addCleanup(app.dependency_overrides.clear)

        def override_db():
            with self.Session() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(SENDER_ID),
            email="sender@example.com",
            name="Usuario remitente",
            role="remitente",
            is_admin=False,
        )
        response = client.get("/api/v1/commissions/account")
        self.assertEqual(200, response.status_code, response.text)
        payload = response.json()
        self.assertEqual("COP", payload["currency"])
        self.assertEqual("active", payload["status"])
        self.assertEqual("8000.00", payload["balance"])
        self.assertEqual(1, len(payload["settlements"]))
        self.assertEqual("Envío estándar", payload["settlements"][0]["items"][0]["tariff_name"])

    def _seed_vas_users(self, db: Session, assignments: dict[str, list[str]], vas_tariffs: list[dict] | None = None) -> None:
        db.add_all(
            [
                make_user(SENDER_ID, role="remitente", email="sender@example.com", account_type_id=2),
                make_user(CARRIER_ID, role="transportista", email="carrier@example.com", account_type_id=1),
                make_user(RECIPIENT_ID, role="destinatario", email="recipient@example.com", account_type_id=2),
                RateManagementSettings(
                    id=1,
                    state=make_state(assignments=assignments, vas_tariffs=vas_tariffs or VAS_TARIFFS),
                ),
            ]
        )

    def _add_document(self, db: Session, shipment_id: UUID, suffix: str = "pdf") -> ShipmentAttachment:
        attachment = ShipmentAttachment(
            id=uuid4(),
            shipment_id=shipment_id,
            kind="factura",
            original_name=f"factura-{uuid4()}.{suffix}",
            stored_name=f"FAC-{uuid4()}.{suffix}",
            file_path=f"assets/documents/FAC-{uuid4()}.{suffix}",
            content_type="application/pdf",
            size_bytes=10,
            created_at=datetime.now(timezone.utc),
        )
        db.add(attachment)
        return attachment

    def test_receipt_only_shows_commissions_charged_to_the_viewer(self) -> None:
        with self.Session() as db:
            self._seed_vas_users(
                db,
                {
                    str(SENDER_ID): [],
                    str(RECIPIENT_ID): ["vas|v-evidence"],
                },
                vas_tariffs=[dict(VAS_TARIFFS[3], freeLimit=0)],
            )
            shipment = self._seed_shipment(db, payment_timing="pago_recogida")
            db.commit()

            sender_created = settle_shipment_commissions(db, shipment, "pickup")
            recipient_usage = record_vas_usage(db, shipment, RECIPIENT_ID, "evidence")
            db.commit()
            self.assertEqual([SENDER_ID], [row.user_id for row in sender_created])
            self.assertTrue(recipient_usage.charged)

            recipient_receipt = build_shipment_receipt(db, shipment, RECIPIENT_ID)
            self.assertEqual(1, len(recipient_receipt.commission_settlements))
            self.assertEqual(str(RECIPIENT_ID), recipient_receipt.commission_settlements[0].user_id)
            self.assertEqual("vas", recipient_receipt.commission_settlements[0].charge_kind)

            sender_receipt = build_shipment_receipt(db, shipment, SENDER_ID)
            self.assertEqual(1, len(sender_receipt.commission_settlements))
            self.assertEqual(str(SENDER_ID), sender_receipt.commission_settlements[0].user_id)
            self.assertEqual("freight", sender_receipt.commission_settlements[0].charge_kind)

            admin_receipt = build_shipment_receipt(db, shipment, SENDER_ID, is_admin=True)
            self.assertEqual(
                [str(SENDER_ID)],
                [row.user_id for row in admin_receipt.commission_settlements],
            )

    def test_vas_documents_bills_each_file_after_free_limit_and_is_idempotent(self) -> None:
        with self.Session() as db:
            self._seed_vas_users(db, {str(SENDER_ID): ["vas|v-docs"]})
            shipment = self._seed_shipment(db)
            db.commit()

            results = []
            references = []
            for _ in range(4):
                attachment = self._add_document(db, shipment.id)
                references.append(str(attachment.id))
                results.append(
                    record_vas_usage(
                        db,
                        shipment,
                        SENDER_ID,
                        "documents",
                        reference_id=references[-1],
                    )
                )
            db.commit()

            self.assertEqual([1, 2, 3, 4], [result.sequence for result in results])
            self.assertEqual([False, False, True, True], [result.charged for result in results])
            self.assertEqual([None, None, Decimal("3000.00"), Decimal("3000.00")], [result.total_amount for result in results])
            account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == SENDER_ID))
            self.assertEqual(Decimal("6000.00"), account.balance)

            settlements = db.scalars(
                select(CommissionSettlement)
                .where(CommissionSettlement.shipment_id == shipment.id)
                .order_by(CommissionSettlement.charge_key.asc())
            ).all()
            self.assertEqual(2, len(settlements))
            self.assertTrue(all(row.charge_kind == "vas" and row.vas_service == "documents" for row in settlements))
            self.assertTrue(all(row.event == "vas" for row in settlements))
            self.assertEqual(
                4,
                len(db.scalars(select(CommissionVasUsage).where(CommissionVasUsage.shipment_id == shipment.id)).all()),
            )

            duplicate = record_vas_usage(
                db,
                shipment,
                SENDER_ID,
                "documents",
                reference_id=references[-1],
            )
            self.assertEqual(4, duplicate.sequence)
            self.assertTrue(duplicate.charged)
            self.assertEqual(Decimal("3000.00"), duplicate.total_amount)
            db.commit()
            self.assertEqual(2, len(db.scalars(select(CommissionSettlement)).all()))

            receipt = build_shipment_receipt(db, shipment, SENDER_ID)
            self.assertEqual(2, len(receipt.commission_settlements))
            self.assertTrue(all(row.charge_kind == "vas" for row in receipt.commission_settlements))
            pdf = build_receipt_pdf(receipt, db)
            self.assertTrue(pdf.startswith(b"%PDF"))

    def test_vas_free_limit_is_configurable(self) -> None:
        custom_vas = [dict(VAS_TARIFFS[2], freeLimit=1)]
        with self.Session() as db:
            self._seed_vas_users(db, {str(SENDER_ID): ["vas|v-docs"]}, vas_tariffs=custom_vas)
            shipment = self._seed_shipment(db)
            db.commit()

            first = record_vas_usage(db, shipment, SENDER_ID, "documents", reference_id=str(self._add_document(db, shipment.id).id))
            second = record_vas_usage(db, shipment, SENDER_ID, "documents", reference_id=str(self._add_document(db, shipment.id).id))
            db.commit()
            self.assertFalse(first.charged)
            self.assertEqual(1, first.free_limit)
            self.assertTrue(second.charged)
            self.assertEqual(Decimal("3000.00"), second.total_amount)

    def test_vas_evidence_photos_bill_third_and_fourth_photo(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(settings, "storage_root", tmp):
                with self.Session() as db:
                    self._seed_vas_users(db, {str(RECIPIENT_ID): ["vas|v-evidence"]})
                    shipment = self._seed_shipment(db)
                    db.commit()

                    photo = "data:image/png;base64,AAAA"
                    records = store_reception_evidence(
                        db,
                        shipment.id,
                        photo,
                        [photo, photo, photo, photo],
                        actor_id=RECIPIENT_ID,
                    )
                    db.commit()

                    self.assertEqual(5, len(records))
                    usages = db.scalars(
                        select(CommissionVasUsage)
                        .where(
                            CommissionVasUsage.shipment_id == shipment.id,
                            CommissionVasUsage.service == "evidence",
                        )
                        .order_by(CommissionVasUsage.sequence.asc())
                    ).all()
                    self.assertEqual([1, 2, 3, 4], [row.sequence for row in usages])
                    self.assertEqual([False, False, True, True], [row.billable for row in usages])
                    account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == RECIPIENT_ID))
                    self.assertEqual(Decimal("10000.00"), account.balance)
                    settlements = db.scalars(select(CommissionSettlement)).all()
                    self.assertEqual(2, len(settlements))
                    self.assertTrue(all(row.vas_service == "evidence" for row in settlements))

    def test_vas_tracking_endpoint_bills_from_third_query_and_receipt_contains_detail(self) -> None:
        with self.Session() as db:
            self._seed_vas_users(db, {str(SENDER_ID): ["vas|v-tracking"]})
            shipment = self._seed_shipment(db)
            shipment_id = shipment.id
            db.commit()

        client = TestClient(app)
        self.addCleanup(client.close)
        self.addCleanup(app.dependency_overrides.clear)

        def override_db():
            with self.Session() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(SENDER_ID),
            email="sender@example.com",
            name="Usuario remitente",
            role="remitente",
            is_admin=False,
        )
        responses = [
            client.post(f"/api/v1/shipments/{shipment_id}/tracking-query")
            for _ in range(4)
        ]
        self.assertEqual([200, 200, 200, 200], [response.status_code for response in responses])
        payloads = [response.json() for response in responses]
        self.assertEqual([1, 2, 3, 4], [row["query_number"] for row in payloads])
        self.assertEqual([False, False, True, True], [row["charged"] for row in payloads])
        self.assertEqual([None, None, "3000.00", "3000.00"], [row["total_amount"] for row in payloads])
        self.assertEqual("Tracking Envío Adicional", payloads[2]["tariff_name"])

        with self.Session() as db:
            account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == SENDER_ID))
            self.assertEqual(Decimal("6000.00"), account.balance)
            settlements = db.scalars(
                select(CommissionSettlement).where(CommissionSettlement.charge_kind == "vas")
            ).all()
            self.assertEqual(2, len(settlements))
            self.assertEqual(4, len(db.scalars(select(CommissionVasUsage)).all()))

        receipt_response = client.get(f"/api/v1/shipments/{shipment_id}/receipt")
        self.assertEqual(200, receipt_response.status_code, receipt_response.text)
        settlements = receipt_response.json()["commission_settlements"]
        self.assertEqual(2, len(settlements))
        self.assertEqual("vas", settlements[0]["charge_kind"])
        self.assertEqual("tracking", settlements[0]["vas_service"])
        self.assertEqual("Tracking Envío Adicional", settlements[0]["items"][0]["tariff_name"])

        pdf_response = client.get(f"/api/v1/shipments/{shipment_id}/receipt.pdf")
        self.assertEqual(200, pdf_response.status_code)
        self.assertTrue(pdf_response.content.startswith(b"%PDF"))

    def test_upload_attachment_endpoint_bills_from_third_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(settings, "storage_root", tmp):
                with self.Session() as db:
                    self._seed_vas_users(db, {str(SENDER_ID): ["vas|v-docs"]})
                    shipment = self._seed_shipment(db)
                    shipment_id = shipment.id
                    db.commit()

                client = TestClient(app)
                self.addCleanup(client.close)
                self.addCleanup(app.dependency_overrides.clear)

                def override_db():
                    with self.Session() as db:
                        yield db

                app.dependency_overrides[get_db] = override_db
                app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
                    id=str(SENDER_ID),
                    email="sender@example.com",
                    name="Usuario remitente",
                    role="remitente",
                    is_admin=False,
                )
                for index in range(1, 4):
                    response = client.post(
                        f"/api/v1/shipments/{shipment_id}/attachments",
                        data={
                            "kind": "factura",
                            "document_number": f"FAC-{index:03d}",
                            "physical_document": "false",
                        },
                        files={"file": (f"factura-{index}.pdf", b"%PDF-1.4", "application/pdf")},
                    )
                    self.assertEqual(201, response.status_code, response.text)

                with self.Session() as db:
                    account = db.scalar(select(CommissionAccount).where(CommissionAccount.user_id == SENDER_ID))
                    self.assertEqual(Decimal("3000.00"), account.balance)
                    usage_rows = db.scalars(
                        select(CommissionVasUsage)
                        .where(CommissionVasUsage.service == "documents")
                        .order_by(CommissionVasUsage.sequence.asc())
                    ).all()
                    self.assertEqual([False, False, True], [row.billable for row in usage_rows])
                    self.assertEqual(1, len(db.scalars(select(CommissionSettlement)).all()))


if __name__ == "__main__":
    unittest.main()
