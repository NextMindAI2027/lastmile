from __future__ import annotations

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.email.config import EmailSettings, apply_email_settings, email_settings
from app.main import app
from app.system_settings import service
from app.system_settings.models import SystemSettings


class SystemSettingsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SystemSettings.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)

        self.original_settings = {
            "is_doble_opt_in": settings.is_doble_opt_in,
            "is_transition_emails": settings.is_transition_emails,
            "is_guest": settings.is_guest,
            "blockchain_on": settings.blockchain_on,
            "validate_delivery_location": settings.validate_delivery_location,
            "frontend_url": settings.frontend_url,
            "timezone": settings.timezone,
        }
        self.original_email = {
            field_name: getattr(email_settings, field_name)
            for field_name in EmailSettings.model_fields
        }
        self.admin = AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000001",
            email="admin@example.com",
            name="Administrador",
            role="administrador",
            is_admin=True,
        )
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: self.admin
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        self.addCleanup(self._restore_runtime)
        patcher = patch("app.system_settings.router.audit_event")
        patcher.start()
        self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _restore_runtime(self) -> None:
        for key, value in self.original_settings.items():
            setattr(settings, key, value)
        for field_name, value in self.original_email.items():
            setattr(email_settings, field_name, value)

    def test_get_settings_returns_defaults_without_exposing_passwords(self) -> None:
        response = self.client.get("/api/v1/admin/settings")

        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertIn("email", body)
        self.assertIn("global_variables", body)
        self.assertIn("validate_delivery_location", body["global_variables"])
        self.assertFalse(body["global_variables"]["validate_delivery_location"])
        self.assertIn("is_guest", body["global_variables"])
        self.assertFalse(body["global_variables"]["is_guest"])
        self.assertIn("database", body)
        self.assertIn("menu", body)
        self.assertTrue(body["menu"]["single_package"]["remitente"]["freemium"]["personal"])
        self.assertFalse(body["menu"]["multi_package"]["remitente"]["freemium"]["personal"])
        self.assertTrue(body["menu"]["multi_package"]["remitente"]["premium"]["personal"])
        self.assertTrue(body["menu"]["cargo_single"]["remitente"]["freemium"]["empresarial"])
        self.assertFalse(body["menu"]["cargo_single"]["remitente"]["freemium"]["personal"])
        self.assertNotIn("smtp_password", body["email"])
        self.assertIn("smtp_password_configured", body["email"])
        self.assertNotIn("password", body["database"])
        self.assertIn("password_configured", body["database"])
        self.assertIn("***", body["database"]["database_url"])

    def test_update_global_settings_applies_runtime_and_persists(self) -> None:
        response = self.client.put(
            "/api/v1/admin/settings/global",
            json={
                "is_doble_opt_in": False,
                "is_transition_emails": False,
                "is_guest": True,
                "blockchain_on": False,
                "validate_delivery_location": True,
                "frontend_url": "https://enviofacil.example/",
                "timezone": "America/Mexico_City",
            },
        )

        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertFalse(body["is_doble_opt_in"])
        self.assertFalse(body["is_transition_emails"])
        self.assertTrue(body["is_guest"])
        self.assertFalse(body["blockchain_on"])
        self.assertTrue(body["validate_delivery_location"])
        self.assertEqual("https://enviofacil.example", body["frontend_url"])
        self.assertEqual("America/Mexico_City", body["timezone"])
        self.assertFalse(settings.is_doble_opt_in)
        self.assertFalse(settings.is_transition_emails)
        self.assertTrue(settings.is_guest)
        self.assertEqual(0, settings.blockchain_on)
        self.assertTrue(settings.validate_delivery_location)
        self.assertEqual("https://enviofacil.example", settings.frontend_url)
        self.assertEqual("America/Mexico_City", settings.timezone)

        with self.Session() as db:
            saved = service.get_settings(db)
            self.assertFalse(saved.global_variables.is_doble_opt_in)
            self.assertTrue(saved.global_variables.is_guest)
            self.assertTrue(saved.global_variables.validate_delivery_location)
            self.assertIsNotNone(saved.updated_at)

    def test_menu_options_default_resolution_and_persistence(self) -> None:
        remitente_free_personal = AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000010",
            email="remitente@example.com",
            name="Remitente",
            role="remitente",
            usage_type="personal",
            account_type="Freemium",
            account_type_id=1,
        )
        transportista_premium_empresarial = AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000011",
            email="transportador@example.com",
            name="Transportador",
            role="transportista",
            usage_type="empresarial",
            account_type="Premium",
            account_type_id=2,
        )

        app.dependency_overrides[get_current_user] = lambda: remitente_free_personal
        default_options = self.client.get("/api/v1/menu/options")
        self.assertEqual(200, default_options.status_code, default_options.text)
        self.assertEqual(
            {
                "single_package": True,
                "multi_package": False,
                "cargo_single": False,
                "cargo_multiple": False,
            },
            default_options.json(),
        )

        menu = service.default_menu_config().model_dump()
        for role in ("remitente", "transportista", "receptor"):
            for account in ("freemium", "premium"):
                for usage in ("personal", "empresarial"):
                    menu["single_package"][role][account][usage] = role != "transportista"
                    menu["multi_package"][role][account][usage] = False
                    menu["cargo_single"][role][account][usage] = False
                    menu["cargo_multiple"][role][account][usage] = False
        menu["multi_package"]["remitente"]["freemium"]["personal"] = True
        menu["cargo_single"]["remitente"]["premium"]["empresarial"] = True

        app.dependency_overrides[get_current_user] = lambda: self.admin
        saved = self.client.put("/api/v1/admin/settings/menu", json=menu)
        self.assertEqual(200, saved.status_code, saved.text)
        self.assertTrue(saved.json()["multi_package"]["remitente"]["freemium"]["personal"])
        self.assertFalse(saved.json()["single_package"]["transportista"]["premium"]["empresarial"])

        with self.Session() as db:
            stored = service.get_settings(db)
            self.assertTrue(stored.menu.multi_package.remitente.freemium.personal)
            self.assertFalse(stored.menu.single_package.transportista.premium.empresarial)

        app.dependency_overrides[get_current_user] = lambda: remitente_free_personal
        resolved = self.client.get("/api/v1/menu/options")
        self.assertEqual(200, resolved.status_code, resolved.text)
        self.assertEqual(
            {
                "single_package": True,
                "multi_package": True,
                "cargo_single": False,
                "cargo_multiple": False,
            },
            resolved.json(),
        )
        app.dependency_overrides[get_current_user] = lambda: transportista_premium_empresarial
        blocked = self.client.get("/api/v1/menu/options")
        self.assertEqual(200, blocked.status_code, blocked.text)
        self.assertFalse(blocked.json()["single_package"])
        self.assertFalse(blocked.json()["multi_package"])
        self.assertFalse(blocked.json()["cargo_single"])

    def test_update_email_settings_applies_runtime_and_preserves_blank_password(self) -> None:
        first = self.client.put(
            "/api/v1/admin/settings/email",
            json={
                "enabled": True,
                "smtp_host": "smtp.example.com",
                "smtp_port": 587,
                "smtp_username": "correo@example.com",
                "smtp_password": "secreto-smtp",
                "smtp_use_starttls": True,
                "smtp_use_ssl": False,
                "smtp_timeout_seconds": 12,
                "from_address": "no-reply@example.com",
                "from_name": "Envío Fácil",
            },
        )
        self.assertEqual(200, first.status_code, first.text)
        self.assertTrue(first.json()["smtp_password_configured"])
        self.assertEqual("smtp.example.com", email_settings.smtp_host)
        self.assertEqual("secreto-smtp", email_settings.smtp_password.get_secret_value())

        second = self.client.put(
            "/api/v1/admin/settings/email",
            json={"from_name": "Soporte", "smtp_password": ""},
        )
        self.assertEqual(200, second.status_code, second.text)
        self.assertEqual("Soporte", email_settings.from_name)
        self.assertEqual("secreto-smtp", email_settings.smtp_password.get_secret_value())

    def test_invalid_email_configuration_is_rejected(self) -> None:
        response = self.client.put(
            "/api/v1/admin/settings/email",
            json={"smtp_use_ssl": True, "smtp_use_starttls": True},
        )

        self.assertEqual(422, response.status_code, response.text)

    def test_update_database_settings_masks_password_and_test_connection(self) -> None:
        response = self.client.put(
            "/api/v1/admin/settings/database",
            json={
                "host": "db.example.com",
                "port": 5433,
                "database": "lastmile",
                "username": "admin_db",
                "password": "clave-db",
                "ssl_mode": "require",
            },
        )
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertTrue(body["password_configured"])
        self.assertEqual("db.example.com", body["host"])
        self.assertEqual("require", body["ssl_mode"])
        self.assertIn("***", body["database_url"])
        self.assertNotIn("clave-db", body["database_url"])

        with patch(
            "app.system_settings.service.create_engine",
            side_effect=RuntimeError("sin conexión"),
        ):
            tested = self.client.post("/api/v1/admin/settings/database/test", json={})
        self.assertEqual(200, tested.status_code, tested.text)
        self.assertFalse(tested.json()["ok"])
        self.assertIn("No se pudo conectar", tested.json()["message"])

    def test_load_stored_settings_applies_persisted_configuration(self) -> None:
        with self.Session() as db:
            service.update_global_config(
                db,
                service.GlobalSettingsUpdate(is_doble_opt_in=False, blockchain_on=False, frontend_url="https://app.example"),
                admin_id=self.admin.id,
            )
            service.update_email_config(
                db,
                service.EmailConfigUpdate(
                    enabled=True,
                    smtp_host="smtp.persistido.com",
                    smtp_port=587,
                    smtp_username="u@example.com",
                    smtp_password="p",
                    smtp_use_starttls=True,
                    smtp_use_ssl=False,
                    from_address="u@example.com",
                    from_name="Persistido",
                ),
                admin_id=self.admin.id,
            )
        apply_email_settings(
            {
                "enabled": False,
                "smtp_host": "otro.example.com",
                "smtp_port": 25,
                "smtp_username": "",
                "smtp_password": "",
                "smtp_use_starttls": False,
                "smtp_use_ssl": False,
                "smtp_timeout_seconds": 10,
                "from_address": "",
                "from_name": "Otro",
            }
        )
        settings.is_doble_opt_in = True
        settings.frontend_url = "http://localhost:5173"

        with self.Session() as db:
            service.load_stored_runtime_settings(db)

        self.assertEqual("smtp.persistido.com", email_settings.smtp_host)
        self.assertFalse(settings.is_doble_opt_in)
        self.assertEqual("https://app.example", settings.frontend_url)


if __name__ == "__main__":
    unittest.main()
