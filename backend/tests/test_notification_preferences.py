from __future__ import annotations

import unittest
from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.incidents.models import ShipmentIncidentRecord
from app.locations.models import City, Country
from app.main import app
from app.notifications import preferences
from app.notifications.models import (
    NotificationRead,
    NotificationType,
    UserNotificationSetting,
)
from app.profiles.models import Profile, ProfilePermission
from app.shipments.email_notifications import notify_shipment_transition
from app.shipments.models import (
    BidRecord,
    DeliveryValidation,
    ShipmentContact,
    ShipmentRecord,
    ShipmentStatusHistory,
)
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)

CATALOG = [
    ("shipment_created", "Nuevo envío", "envíos", True, False, 10),
    ("shipment_bid_received", "Nuevas ofertas", "envíos", True, False, 30),
    ("shipment_in_transit", "Paquete en tránsito", "envíos", True, True, 60),
    ("shipment_delivered", "Paquete entregado", "envíos", True, True, 70),
    ("shipment_incident", "Incidencia", "incidencias", True, True, 80),
    ("shipment_status_other", "Otros estados", "envíos", True, False, 110),
    ("incident_support_request", "Apoyo por incidente", "incidencias", True, True, 120),
]


def make_app_user(
    user_id: UUID,
    *,
    name: str,
    email: str,
    role: str = "remitente",
) -> AppUser:
    now = datetime.now(UTC)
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


def seed_catalog(db) -> None:
    db.add_all(
        [
            NotificationType(
                code=code,
                name=name,
                description=f"Descripción de {name}",
                category=category,
                in_app_enabled=in_app,
                email_enabled=email,
                default_enabled=True,
                sort_order=order,
            )
            for code, name, category, in_app, email, order in CATALOG
        ]
    )


class NotificationPreferenceServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            NotificationType.__table__,
            UserNotificationSetting.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.user_id = uuid4()
        with self.Session() as db:
            db.add(make_app_user(self.user_id, name="Usuario", email="user@example.com"))
            seed_catalog(db)
            db.commit()

    def test_defaults_to_enabled_and_updates_preferences(self) -> None:
        with self.Session() as db:
            items = preferences.list_notification_preferences(db, self.user_id)
            self.assertTrue(items)
            self.assertTrue(all(item.enabled for item in items))
            self.assertTrue(
                preferences.is_notification_enabled(
                    db,
                    self.user_id,
                    preferences.SHIPMENT_DELIVERED,
                )
            )
            updated = preferences.update_notification_preference(
                db,
                self.user_id,
                preferences.SHIPMENT_DELIVERED,
                False,
            )
            db.commit()
            self.assertFalse(updated.enabled)
            self.assertFalse(
                preferences.is_notification_enabled(
                    db,
                    self.user_id,
                    preferences.SHIPMENT_DELIVERED,
                )
            )
            enabled_map = preferences.get_user_preference_map(db, self.user_id)
            self.assertFalse(enabled_map[preferences.SHIPMENT_DELIVERED])
            self.assertTrue(enabled_map[preferences.SHIPMENT_IN_TRANSIT])

    def test_bulk_update_and_unknown_code(self) -> None:
        with self.Session() as db:
            items = preferences.update_notification_preferences(
                db,
                self.user_id,
                [
                    (preferences.SHIPMENT_IN_TRANSIT, False),
                    (preferences.SHIPMENT_DELIVERED, False),
                ],
            )
            db.commit()
            states = {item.code: item.enabled for item in items}
            self.assertFalse(states[preferences.SHIPMENT_IN_TRANSIT])
            self.assertFalse(states[preferences.SHIPMENT_DELIVERED])
            self.assertTrue(states[preferences.SHIPMENT_CREATED])
            with self.assertRaises(preferences.NotificationPreferenceNotFoundError):
                preferences.update_notification_preference(
                    db,
                    self.user_id,
                    "no_existe",
                    True,
                )

    def test_missing_preferences_table_defaults_to_enabled(self) -> None:
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        AppUser.__table__.create(engine)
        Session = sessionmaker(bind=engine)
        self.addCleanup(engine.dispose)
        with Session() as db:
            self.assertTrue(
                preferences.is_notification_enabled(
                    db,
                    self.user_id,
                    preferences.SHIPMENT_IN_TRANSIT,
                )
            )
            self.assertEqual({}, preferences.get_user_preference_map(db, self.user_id))


class NotificationPreferenceEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            NotificationType.__table__,
            UserNotificationSetting.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.user_id = uuid4()
        with self.Session() as db:
            db.add(make_app_user(self.user_id, name="Usuario", email="user@example.com"))
            seed_catalog(db)
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(self.user_id),
            email="user@example.com",
            name="Usuario",
            role="remitente",
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_get_update_single_and_bulk_preferences(self) -> None:
        response = self.client.get("/api/v1/notifications/preferences")
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual(len(CATALOG), body["total_count"])
        self.assertEqual(len(CATALOG), body["enabled_count"])
        delivered = next(
            item for item in body["items"]
            if item["code"] == preferences.SHIPMENT_DELIVERED
        )
        self.assertTrue(delivered["enabled"])
        self.assertTrue(delivered["email_enabled"])

        single = self.client.put(
            f"/api/v1/notifications/preferences/{preferences.SHIPMENT_DELIVERED}",
            json={"enabled": False},
        )
        self.assertEqual(200, single.status_code, single.text)
        self.assertFalse(single.json()["enabled"])

        bulk = self.client.put(
            "/api/v1/notifications/preferences",
            json={
                "items": [
                    {"code": preferences.SHIPMENT_IN_TRANSIT, "enabled": False},
                    {"code": preferences.SHIPMENT_DELIVERED, "enabled": True},
                ]
            },
        )
        self.assertEqual(200, bulk.status_code, bulk.text)
        states = {item["code"]: item["enabled"] for item in bulk.json()["items"]}
        self.assertFalse(states[preferences.SHIPMENT_IN_TRANSIT])
        self.assertTrue(states[preferences.SHIPMENT_DELIVERED])
        self.assertEqual(len(CATALOG) - 1, bulk.json()["enabled_count"])

        unknown = self.client.put(
            "/api/v1/notifications/preferences/no_existe",
            json={"enabled": True},
        )
        self.assertEqual(404, unknown.status_code)


class NotificationFeedPreferenceTests(unittest.TestCase):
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
            NotificationType.__table__,
            UserNotificationSetting.__table__,
            NotificationRead.__table__,
            ShipmentRecord.__table__,
            ShipmentStatusHistory.__table__,
            ShipmentIncidentRecord.__table__,
            BidRecord.__table__,
            ShippingRoute.__table__,
            ShippingRouteRecipient.__table__,
            ShippingRoutePackage.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.sender_id = uuid4()
        self.recipient_id = uuid4()
        self.carrier_id = uuid4()
        self.shipment_id = uuid4()
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(self.sender_id, name="Remitente", email="s@example.com"),
                    make_app_user(
                        self.recipient_id,
                        name="Receptor",
                        email="r@example.com",
                        role="destinatario",
                    ),
                    make_app_user(
                        self.carrier_id,
                        name="Transportador",
                        email="c@example.com",
                        role="transportista",
                    ),
                ]
            )
            seed_catalog(db)
            db.add(
                ShipmentRecord(
                    id=self.shipment_id,
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="",
                    dir_recogida="Origen",
                    hora_recogida=now,
                    prioridad="normal",
                    hora_entrega_sugerida=now,
                    hora_recibo_desde=now,
                    hora_recibo_hasta=now,
                    peso_kg=Decimal("1.00"),
                    alto_cm=Decimal("10.00"),
                    ancho_cm=Decimal("10.00"),
                    largo_cm=Decimal("10.00"),
                    descripcion_contenido="Caja",
                    nota_paquete="",
                    nombre_resp_destino="Receptor",
                    empresa_destino="",
                    dir_entrega="Destino",
                    estado="EN_TRANSITO",
                    created_at=now,
                    updated_at=now,
                    remitente_id=self.sender_id,
                    destinatario_id=self.recipient_id,
                    transportador_id=self.carrier_id,
                )
            )
            db.add(
                ShipmentStatusHistory(
                    id=uuid4(),
                    shipment_id=self.shipment_id,
                    from_status="PENDIENTE_RECOGIDA",
                    to_status="EN_TRANSITO",
                    actor_id=self.carrier_id,
                    observation="",
                    occurred_at=now,
                    operation="pickup",
                )
            )
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(self.sender_id),
            email="s@example.com",
            name="Remitente",
            role="remitente",
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_feed_hides_disabled_notification_codes(self) -> None:
        response = self.client.get("/api/v1/notifications")
        self.assertEqual(200, response.status_code, response.text)
        self.assertTrue(
            any(
                item["notification_code"] == preferences.SHIPMENT_IN_TRANSIT
                for item in response.json()["items"]
            ),
            response.json(),
        )
        disabled = self.client.put(
            f"/api/v1/notifications/preferences/{preferences.SHIPMENT_IN_TRANSIT}",
            json={"enabled": False},
        )
        self.assertEqual(200, disabled.status_code, disabled.text)
        filtered = self.client.get("/api/v1/notifications")
        self.assertEqual(200, filtered.status_code, filtered.text)
        codes = {item["notification_code"] for item in filtered.json()["items"]}
        self.assertNotIn(preferences.SHIPMENT_IN_TRANSIT, codes)
        self.assertEqual(0, filtered.json()["total_count"])


class ShipmentEmailPreferenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            NotificationType.__table__,
            UserNotificationSetting.__table__,
            ShipmentRecord.__table__,
            ShipmentContact.__table__,
            ShipmentStatusHistory.__table__,
            BidRecord.__table__,
            DeliveryValidation.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.sender_id = uuid4()
        self.recipient_id = uuid4()
        self.carrier_id = uuid4()
        self.shipment_id = uuid4()
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(self.sender_id, name="Remitente", email="sender@example.com"),
                    make_app_user(
                        self.recipient_id,
                        name="Receptor",
                        email="recipient@example.com",
                        role="destinatario",
                    ),
                    make_app_user(
                        self.carrier_id,
                        name="Transportador",
                        email="carrier@example.com",
                        role="transportista",
                    ),
                ]
            )
            seed_catalog(db)
            db.add(
                ShipmentRecord(
                    id=self.shipment_id,
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="",
                    dir_recogida="Origen",
                    hora_recogida=now,
                    prioridad="normal",
                    hora_entrega_sugerida=now,
                    hora_recibo_desde=now,
                    hora_recibo_hasta=now,
                    peso_kg=Decimal("1.00"),
                    alto_cm=Decimal("10.00"),
                    ancho_cm=Decimal("10.00"),
                    largo_cm=Decimal("10.00"),
                    descripcion_contenido="Caja",
                    nota_paquete="",
                    nombre_resp_destino="Receptor",
                    empresa_destino="",
                    dir_entrega="Destino",
                    estado="PENDIENTE_RECOGIDA",
                    created_at=now,
                    updated_at=now,
                    remitente_id=self.sender_id,
                    destinatario_id=self.recipient_id,
                    transportador_id=self.carrier_id,
                    hora_recogida_real=now,
                    hora_entrega_real=now,
                )
            )
            db.add(
                ShipmentContact(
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
            )
            db.commit()
        self.original = settings.is_transition_emails
        self.addCleanup(setattr, settings, "is_transition_emails", self.original)
        settings.is_transition_emails = True

    def _set_preference(self, user_id: UUID, code: str, enabled: bool) -> None:
        with self.Session() as db:
            preferences.update_notification_preference(db, user_id, code, enabled)
            db.commit()

    def test_in_transit_email_respects_recipient_preference(self) -> None:
        self._set_preference(self.recipient_id, preferences.SHIPMENT_IN_TRANSIT, False)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(
                    db,
                    shipment,
                    "PENDIENTE_RECOGIDA",
                    "EN_TRANSITO",
                )
        fake_send.assert_not_called()

    def test_delivered_email_respects_sender_preference(self) -> None:
        self._set_preference(self.sender_id, preferences.SHIPMENT_DELIVERED, False)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            shipment.estado = "ENTREGADO"
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(db, shipment, "EN_TRANSITO", "ENTREGADO")
        fake_send.assert_not_called()

    def test_enabled_preference_still_sends_email(self) -> None:
        self._set_preference(self.recipient_id, preferences.SHIPMENT_IN_TRANSIT, True)
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with patch("app.shipments.email_notifications.send_email") as fake_send:
                notify_shipment_transition(
                    db,
                    shipment,
                    "PENDIENTE_RECOGIDA",
                    "EN_TRANSITO",
                )
        fake_send.assert_called_once()


class AdminUserNotificationPreferenceEndpointTests(unittest.TestCase):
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
            Profile.__table__,
            ProfilePermission.__table__,
            AppUser.__table__,
            NotificationType.__table__,
            UserNotificationSetting.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.admin_id = uuid4()
        self.target_id = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    Profile(
                        code="administrador",
                        database_role="admin",
                        display_name="Administrador",
                        description="Admin",
                        is_active=True,
                    ),
                    Profile(
                        code="remitente",
                        database_role="remitente",
                        display_name="Remitente",
                        description="Remitente",
                        is_active=True,
                    ),
                    ProfilePermission(
                        profile_code="administrador",
                        permission_code="user:manage",
                        description="Gestionar usuarios",
                    ),
                ]
            )
            db.add_all(
                [
                    make_app_user(
                        self.admin_id,
                        name="Admin Notificaciones",
                        email="admin-notif@example.com",
                        role="administrador",
                    ),
                    make_app_user(
                        self.target_id,
                        name="Usuario Objetivo",
                        email="target@example.com",
                    ),
                ]
            )
            seed_catalog(db)
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(self.admin_id),
            email="admin-notif@example.com",
            name="Admin Notificaciones",
            role="administrador",
            is_admin=True,
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_admin_can_read_and_update_target_user_preferences(self) -> None:
        response = self.client.get(
            f"/api/v1/admin/users/{self.target_id}/notifications/preferences"
        )
        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual(len(CATALOG), response.json()["total_count"])
        self.assertEqual(len(CATALOG), response.json()["enabled_count"])

        single = self.client.put(
            f"/api/v1/admin/users/{self.target_id}/notifications/preferences/"
            f"{preferences.SHIPMENT_DELIVERED}",
            json={"enabled": False},
        )
        self.assertEqual(200, single.status_code, single.text)
        self.assertFalse(single.json()["enabled"])

        with self.Session() as db:
            setting = db.scalar(
                select(UserNotificationSetting).where(
                    UserNotificationSetting.user_id == self.target_id,
                    UserNotificationSetting.notification_code
                    == preferences.SHIPMENT_DELIVERED,
                )
            )
            self.assertIsNotNone(setting)
            self.assertFalse(setting.enabled)

        bulk = self.client.put(
            f"/api/v1/admin/users/{self.target_id}/notifications/preferences",
            json={
                "items": [
                    {"code": preferences.SHIPMENT_IN_TRANSIT, "enabled": False},
                    {"code": preferences.SHIPMENT_DELIVERED, "enabled": True},
                ]
            },
        )
        self.assertEqual(200, bulk.status_code, bulk.text)
        states = {item["code"]: item["enabled"] for item in bulk.json()["items"]}
        self.assertFalse(states[preferences.SHIPMENT_IN_TRANSIT])
        self.assertTrue(states[preferences.SHIPMENT_DELIVERED])

        missing = self.client.get(
            f"/api/v1/admin/users/{uuid4()}/notifications/preferences"
        )
        self.assertEqual(404, missing.status_code)

    def test_non_admin_cannot_manage_other_user_preferences(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(self.target_id),
            email="target@example.com",
            name="Usuario Objetivo",
            role="remitente",
            is_admin=False,
        )
        response = self.client.get(
            f"/api/v1/admin/users/{self.target_id}/notifications/preferences"
        )
        self.assertEqual(403, response.status_code, response.text)


if __name__ == "__main__":
    unittest.main()
