import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.auth.bootstrap import ensure_admin_user
from app.auth.security import verify_password


class FakeCountry:
    name = "Colombia"


class FakeCity:
    code = "BOG"
    name = "Bogotá"
    country = FakeCountry()


class FakeSession:
    def __init__(self, admin=None, conflicting=None) -> None:
        self.results = [admin, conflicting]
        self.added = []

    def scalar(self, *_args, **_kwargs):
        return self.results.pop(0) if self.results else None

    def get(self, _model, _key):
        return FakeCity()

    def add(self, value) -> None:
        self.added.append(value)

    def commit(self) -> None:
        pass

    def flush(self) -> None:
        pass

    def refresh(self, _value) -> None:
        pass


class AdminBootstrapTests(unittest.TestCase):
    def test_skips_creation_without_configured_credentials(self) -> None:
        session = FakeSession()
        with (
            patch("app.auth.bootstrap.settings") as settings,
            patch("app.auth.bootstrap.logger") as logger,
        ):
            settings.admin_email = ""
            settings.admin_password = ""

            created = ensure_admin_user(session)

        self.assertIsNone(created)
        self.assertEqual([], session.added)
        logger.warning.assert_called_once()

    def test_creates_admin_with_configured_credentials(self) -> None:
        session = FakeSession()
        with patch("app.auth.bootstrap.settings") as settings:
            settings.admin_email = "Admin.Nuevo@Example.com"
            settings.admin_password = "clave-segura-123"

            created = ensure_admin_user(session)

        self.assertIsNotNone(created)
        self.assertEqual("admin.nuevo@example.com", created.email)
        self.assertEqual("admin", created.role)
        self.assertEqual("Administrador", created.name)
        self.assertEqual(0, created.token_version)
        self.assertTrue(verify_password("clave-segura-123", created.password_hash))
        self.assertEqual([created], [value for value in session.added if value.__class__.__name__ == "AppUser"])
        self.assertTrue(any(value.__class__.__name__ == "CommissionAccount" for value in session.added))

    def test_returns_configured_admin_without_creating_a_duplicate(self) -> None:
        existing = SimpleNamespace(
            email="admin.nuevo@example.com",
            role="admin",
            is_active=True,
        )
        session = FakeSession(admin=existing)
        with patch("app.auth.bootstrap.settings") as settings:
            settings.admin_email = "admin.nuevo@example.com"
            settings.admin_password = "clave-segura-123"

            created = ensure_admin_user(session)

        self.assertIs(existing, created)
        self.assertEqual([], session.added)

    def test_does_not_promote_an_existing_non_admin(self) -> None:
        conflicting = SimpleNamespace(
            email="admin.nuevo@example.com",
            role="remitente",
            is_active=True,
        )
        session = FakeSession(conflicting=conflicting)
        with (
            patch("app.auth.bootstrap.settings") as settings,
            patch("app.auth.bootstrap.logger") as logger,
        ):
            settings.admin_email = "admin.nuevo@example.com"
            settings.admin_password = "clave-segura-123"

            created = ensure_admin_user(session)

        self.assertIsNone(created)
        self.assertEqual([], session.added)
        logger.warning.assert_called_once()

    def test_does_not_create_another_admin_when_configured_one_is_inactive(self) -> None:
        existing = SimpleNamespace(
            email="admin.nuevo@example.com",
            role="admin",
            is_active=False,
        )
        session = FakeSession(admin=existing)
        with (
            patch("app.auth.bootstrap.settings") as settings,
            patch("app.auth.bootstrap.logger") as logger,
        ):
            settings.admin_email = "admin.nuevo@example.com"
            settings.admin_password = "clave-segura-123"

            created = ensure_admin_user(session)

        self.assertIs(existing, created)
        self.assertEqual([], session.added)
        logger.warning.assert_called_once()


if __name__ == "__main__":
    unittest.main()
