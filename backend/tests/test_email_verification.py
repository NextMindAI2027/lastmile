from __future__ import annotations

import re
import unittest
from datetime import UTC, datetime
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.email_verification import TEMPLATE_PATH
from app.auth.models import AccountType, AppUser, UserRegistrationLocation
from app.auth.security import EMAIL_NOT_VERIFIED_MESSAGE
from app.db.session import get_db
from app.events.models import StoredEvent
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile
from app.referrals.models import UserReferral


def registration_payload(email: str) -> dict:
    return {
        "full_name": "Nuevo Usuario",
        "email": email,
        "phone": "3001234567",
        "company": "",
        "address": "Calle 1 # 2-3",
        "role": "remitente",
        "usage_type": "personal",
        "account_type": "freemium",
        "city_id": "BOG",
        "password": "Clave123!",
        "terms_accepted": True,
        "registration_location": {
            "latitude": 4.711,
            "longitude": -74.0721,
            "accuracy_m": 12.5,
        },
    }


class RegistrationEmailConfirmationTests(unittest.TestCase):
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
            UserRegistrationLocation.__table__,
            StoredEvent.__table__,
            UserReferral.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(UTC)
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
                    AccountType(id=2, name="Premium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(
                        code="BOG",
                        country_code="CO",
                        name="Bogotá",
                        is_active=True,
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

    def _register(self, email: str):
        with patch("app.auth.email_verification.send_email") as fake_send:
            response = self.client.post("/api/v1/auth/register", json=registration_payload(email))
        return response, fake_send

    def test_register_sends_template_email_and_confirmation_url_verifies_user(self) -> None:
        response, fake_send = self._register("nuevo@example.com")

        self.assertEqual(201, response.status_code, response.text)
        self.assertFalse(response.json()["user"]["is_verified"])
        fake_send.assert_called_once()
        send_kwargs = fake_send.call_args.kwargs
        self.assertEqual("nuevo@example.com", send_kwargs["to"])
        self.assertIn("Envío Fácil", send_kwargs["subject"])
        self.assertNotIn("Entrega-Chain", send_kwargs["template"])
        self.assertIn("Envío Fácil", send_kwargs["template"])

        context = send_kwargs["context"]
        placeholders = set(re.findall(r"\{\{\s*([A-Z_]+)\s*\}\}", send_kwargs["template"]))
        self.assertTrue(placeholders)
        self.assertTrue(placeholders.issubset(context.keys()), placeholders - set(context.keys()))
        self.assertEqual("Nuevo Usuario", context["NOMBRE_USUARIO"])
        self.assertEqual("nuevo@example.com", context["EMAIL_USUARIO"])
        self.assertEqual("remitente", context["ROL_USUARIO"])

        parsed = urlparse(context["URL_CONFIRMACION"])
        self.assertEqual("/api/v1/auth/confirm-email", parsed.path)
        token = parse_qs(parsed.query)["token"][0]
        self.assertTrue(token)

        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == "nuevo@example.com"))
            self.assertIsNotNone(user)
            self.assertFalse(user.is_verified)
            user_id = user.id

        confirmed = self.client.get(
            f"/api/v1/auth/confirm-email?token={token}",
            follow_redirects=False,
        )
        self.assertEqual(303, confirmed.status_code, confirmed.text)
        self.assertTrue(confirmed.headers["location"].endswith("/login?confirmacion=ok"))

        with self.Session() as db:
            user = db.get(AppUser, user_id)
            self.assertIsNotNone(user)
            self.assertTrue(user.is_verified)

        login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "nuevo@example.com", "password": "Clave123!"},
        )
        self.assertEqual(200, login.status_code, login.text)
        self.assertTrue(login.json()["user"]["is_verified"])

        repeated = self.client.get(
            f"/api/v1/auth/confirm-email?token={token}",
            follow_redirects=False,
        )
        self.assertEqual(303, repeated.status_code)
        self.assertTrue(repeated.headers["location"].endswith("/login?confirmacion=ok"))

    def test_unverified_user_cannot_login_when_doble_opt_in_is_enabled(self) -> None:
        response, _ = self._register("sinvalidar@example.com")
        self.assertEqual(201, response.status_code, response.text)

        login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "sinvalidar@example.com", "password": "Clave123!"},
        )

        self.assertEqual(403, login.status_code)
        self.assertEqual(EMAIL_NOT_VERIFIED_MESSAGE, login.json()["detail"])

    def test_invalid_confirmation_token_redirects_with_error(self) -> None:
        response = self.client.get(
            "/api/v1/auth/confirm-email?token=token-invalido",
            follow_redirects=False,
        )

        self.assertEqual(303, response.status_code)
        self.assertTrue(response.headers["location"].endswith("/login?confirmacion=invalido"))

    def test_cancel_registration_url_deactivates_new_user(self) -> None:
        response, fake_send = self._register("cancelar@example.com")
        self.assertEqual(201, response.status_code, response.text)
        cancel_url = fake_send.call_args.kwargs["context"]["URL_CANCELAR_REGISTRO"]
        parsed = urlparse(cancel_url)
        self.assertEqual("/api/v1/auth/cancel-registration", parsed.path)
        token = parse_qs(parsed.query)["token"][0]

        cancelled = self.client.get(
            f"/api/v1/auth/cancel-registration?token={token}",
            follow_redirects=False,
        )

        self.assertEqual(303, cancelled.status_code)
        self.assertTrue(cancelled.headers["location"].endswith("/login?registro=cancelado"))
        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == "cancelar@example.com"))
            self.assertIsNotNone(user)
            self.assertFalse(user.is_active)
            self.assertEqual(1, user.token_version)

    def test_template_has_no_old_brand(self) -> None:
        template = TEMPLATE_PATH.read_text(encoding="utf-8")
        self.assertNotIn("Entrega-Chain", template)
        self.assertNotIn("entrega-chain", template)
        self.assertIn("Envío Fácil", template)


if __name__ == "__main__":
    unittest.main()
