from __future__ import annotations

import re
import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.security import hash_password, verify_password
from app.db.session import get_db
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile

OLD_PASSWORD = "ClaveVieja1!"
NEW_PASSWORD = "ClaveNueva2#"


class PasswordResetTests(unittest.TestCase):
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
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        self.user_id = uuid4()
        password_hash = hash_password(OLD_PASSWORD)
        with self.Session() as db:
            db.add_all(
                [
                    Profile(
                        code="remitente",
                        database_role="remitente",
                        display_name="Remitente",
                        description="Remitente",
                        is_active=True,
                        created_at=now,
                    ),
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(
                        code="BOG",
                        country_code="CO",
                        name="Bogotá",
                        is_active=True,
                        created_at=now,
                    ),
                    AppUser(
                        id=self.user_id,
                        email="recuperar@example.com",
                        name="Usuario Recuperación",
                        password_hash=password_hash,
                        role="remitente",
                        company="Empresa",
                        phone="3001234567",
                        photo_path="",
                        address="Calle 1 # 2-3",
                        city="Bogotá",
                        country="Colombia",
                        city_id="BOG",
                        usage_type="personal",
                        account_type_id=1,
                        bc_node_id=str(uuid4()),
                        public_key_b64="test",
                        rating_avg=0,
                        rating_count=0,
                        is_active=True,
                        is_staff=False,
                        is_superuser=False,
                        is_verified=True,
                        token_version=0,
                        created_at=now,
                        updated_at=now,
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

    def test_forgot_password_sends_email_and_reset_works_once(self) -> None:
        with patch("app.auth.email_verification.send_email") as fake_send:
            response = self.client.post(
                "/api/v1/auth/forgot-password",
                json={"email": "Recuperar@Example.com"},
            )

        self.assertEqual(200, response.status_code, response.text)
        self.assertIn("Si el correo está registrado", response.json()["message"])
        fake_send.assert_called_once()
        kwargs = fake_send.call_args.kwargs
        self.assertEqual("recuperar@example.com", kwargs["to"])
        context = kwargs["context"]
        placeholders = set(re.findall(r"\{\{\s*([A-Z_]+)\s*\}\}", kwargs["template"]))
        self.assertTrue(placeholders.issubset(context.keys()), placeholders - set(context.keys()))
        parsed = urlparse(context["URL_RESTABLECER"])
        self.assertEqual("/recuperar-password", parsed.path)
        token = parse_qs(parsed.query)["token"][0]

        valid = self.client.get(f"/api/v1/auth/reset-password/validate?token={token}")
        self.assertEqual(200, valid.status_code)
        self.assertTrue(valid.json()["valid"])

        reset = self.client.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "new_password": NEW_PASSWORD},
        )
        self.assertEqual(204, reset.status_code, reset.text)

        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.id == self.user_id))
            self.assertIsNotNone(user)
            self.assertTrue(verify_password(NEW_PASSWORD, user.password_hash))
            self.assertFalse(verify_password(OLD_PASSWORD, user.password_hash))
            self.assertEqual(1, user.token_version)

        old_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "recuperar@example.com", "password": OLD_PASSWORD},
        )
        self.assertEqual(401, old_login.status_code)
        new_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "recuperar@example.com", "password": NEW_PASSWORD},
        )
        self.assertEqual(200, new_login.status_code, new_login.text)

        reused = self.client.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "new_password": "OtraClave3$"},
        )
        self.assertEqual(400, reused.status_code)
        valid_after = self.client.get(f"/api/v1/auth/reset-password/validate?token={token}")
        self.assertFalse(valid_after.json()["valid"])

    def test_forgot_password_does_not_reveal_unknown_email(self) -> None:
        with patch("app.auth.email_verification.send_email") as fake_send:
            response = self.client.post(
                "/api/v1/auth/forgot-password",
                json={"email": "noexiste@example.com"},
            )
        self.assertEqual(200, response.status_code)
        self.assertIn("Si el correo está registrado", response.json()["message"])
        fake_send.assert_not_called()

    def test_reset_rejects_weak_password(self) -> None:
        response = self.client.post(
            "/api/v1/auth/reset-password",
            json={"token": "token-invalido", "new_password": "debil"},
        )
        self.assertEqual(422, response.status_code)


if __name__ == "__main__":
    unittest.main()
