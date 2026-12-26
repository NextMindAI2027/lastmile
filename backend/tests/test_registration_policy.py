from __future__ import annotations

import unittest
from datetime import UTC, datetime
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser, UserRegistrationLocation
from app.auth.router import (
    GUEST_INVITATION_REQUIRED_MESSAGE,
    REGISTRATION_OUTSIDE_ZONE_MESSAGE,
    registration_address_has_zone,
)
from app.commissions.models import CommissionAccount
from app.core.config import settings
from app.db.session import get_db
from app.events.models import StoredEvent
from app.geo import service as geo_service
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile
from app.referrals.models import UserReferral

INVITER_ID = uuid4()


def registration_payload(email: str, **overrides) -> dict:
    payload = {
        "full_name": "Nuevo Usuario",
        "email": email,
        "phone": "3009876543",
        "company": "",
        "address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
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
    payload.update(overrides)
    return payload


def make_user(
    *,
    user_id,
    email: str,
    role: str,
    phone: str,
    is_active: bool = True,
) -> AppUser:
    now = datetime.now(UTC)
    return AppUser(
        id=user_id,
        email=email,
        name="Usuario Existente",
        password_hash="hash",
        role=role,
        company="",
        phone=phone,
        photo_path="",
        address="Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
        city="Bogotá",
        country="Colombia",
        city_id="BOG",
        usage_type="personal",
        account_type_id=1,
        bc_node_id=str(uuid4()),
        public_key_b64="cHVibGlj",
        rating_avg=0,
        rating_count=0,
        is_active=is_active,
        is_staff=False,
        is_superuser=False,
        is_verified=True,
        islocal=False,
        created_at=now,
        updated_at=now,
    )


class RegistrationPolicyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.original_is_guest = settings.is_guest
        settings.is_guest = False
        self.addCleanup(setattr, settings, "is_guest", self.original_is_guest)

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
            CommissionAccount.__table__,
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
                    make_user(
                        user_id=INVITER_ID,
                        email="invitador@example.com",
                        role="remitente",
                        phone="3001111111",
                    ),
                    make_user(
                        user_id=uuid4(),
                        email="inactivo@example.com",
                        role="remitente",
                        phone="3002222222",
                        is_active=False,
                    ),
                ]
            )
            db.commit()

        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        email_patcher = patch("app.auth.router.send_registration_confirmation_email")
        email_patcher.start()
        self.addCleanup(email_patcher.stop)
        ip_patcher = patch(
            "app.events.middleware.get_client_ip",
            return_value=f"test-{uuid4()}",
        )
        ip_patcher.start()
        self.addCleanup(ip_patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _post_register(self, email: str, **overrides):
        payload = registration_payload(email, **overrides)
        return self.client.post("/api/v1/auth/register", json=payload)

    def _assert_user_absent(self, email: str) -> None:
        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == email))
            self.assertIsNone(user)

    def test_registration_policy_endpoint_reflects_is_guest(self) -> None:
        response = self.client.get("/api/v1/auth/registration-policy")
        self.assertEqual(200, response.status_code, response.text)
        self.assertFalse(response.json()["is_guest"])

        settings.is_guest = True
        response = self.client.get("/api/v1/auth/registration-policy")
        self.assertEqual(200, response.status_code, response.text)
        self.assertTrue(response.json()["is_guest"])

    def test_guest_mode_rejects_registration_without_valid_invitation(self) -> None:
        settings.is_guest = True
        cases = [
            ("sin-invitacion@example.com", {}),
            ("invitacion-inexistente@example.com", {"referral_email": "nadie@example.com"}),
            ("invitacion-inactiva@example.com", {"referral_email": "inactivo@example.com"}),
            ("invitacion-propia@example.com", {"referral_email": "invitacion-propia@example.com"}),
        ]
        with patch("app.auth.router.registration_address_has_zone") as zone_check:
            for email, overrides in cases:
                response = self._post_register(email, **overrides)
                self.assertEqual(403, response.status_code, response.text)
                self.assertEqual(GUEST_INVITATION_REQUIRED_MESSAGE, response.json()["detail"])
                self._assert_user_absent(email)
        zone_check.assert_not_called()

    def test_guest_mode_accepts_valid_invitation_without_zone_check(self) -> None:
        settings.is_guest = True
        with patch("app.auth.router.registration_address_has_zone") as zone_check:
            response = self._post_register(
                "invitado@example.com",
                referral_email="invitador@example.com",
            )
        self.assertEqual(201, response.status_code, response.text)
        zone_check.assert_not_called()
        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == "invitado@example.com"))
            self.assertIsNotNone(user)
            referral = db.scalar(
                select(UserReferral).where(UserReferral.referred_id == user.id)
            )
            self.assertIsNotNone(referral)
            self.assertEqual(INVITER_ID, referral.referrer_id)

    def test_free_mode_without_invitation_inside_zone_registers(self) -> None:
        with patch("app.auth.router.registration_address_has_zone", return_value=True):
            response = self._post_register("dentro-zona@example.com")
        self.assertEqual(201, response.status_code, response.text)
        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == "dentro-zona@example.com"))
            self.assertIsNotNone(user)

    def test_free_mode_without_invitation_outside_zone_requires_confirmation(self) -> None:
        with patch("app.auth.router.registration_address_has_zone", return_value=False):
            blocked = self._post_register("fuera-zona@example.com")
        self.assertEqual(409, blocked.status_code, blocked.text)
        self.assertEqual(REGISTRATION_OUTSIDE_ZONE_MESSAGE, blocked.json()["detail"])
        self._assert_user_absent("fuera-zona@example.com")

        response = self._post_register(
            "fuera-zona@example.com",
            confirm_outside_zone=True,
        )
        self.assertEqual(201, response.status_code, response.text)
        with self.Session() as db:
            user = db.scalar(select(AppUser).where(AppUser.email == "fuera-zona@example.com"))
            self.assertIsNotNone(user)
            event = db.scalar(
                select(StoredEvent).where(
                    StoredEvent.aggregate_id == str(user.id),
                    StoredEvent.event_type == "UserRegistered",
                )
            )
            self.assertIsNotNone(event)
            self.assertTrue(event.payload["outside_zone_confirmed"])
            self.assertIsNone(event.payload["referred_by"])

    def test_free_mode_with_valid_referral_skips_zone_check(self) -> None:
        with patch("app.auth.router.registration_address_has_zone") as zone_check:
            response = self._post_register(
                "referido@example.com",
                referral_email="invitador@example.com",
            )
        self.assertEqual(201, response.status_code, response.text)
        zone_check.assert_not_called()

    def test_registration_address_has_zone_returns_false_when_lookup_fails(self) -> None:
        with (
            patch(
                "app.auth.router.parse_address_location",
                return_value=("Bogotá D.C.", "Cundinamarca"),
            ),
            patch(
                "app.auth.router.geo_service.find_geolocation_zones_containing_address",
                side_effect=geo_service.GeoEasyServiceError("Nominatim no disponible"),
            ),
        ):
            with self.Session() as db:
                self.assertFalse(
                    registration_address_has_zone(
                        db,
                        "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    )
                )

    def test_registration_address_has_zone_returns_true_when_zone_matches(self) -> None:
        with (
            patch(
                "app.auth.router.parse_address_location",
                return_value=("Bogotá D.C.", "Cundinamarca"),
            ),
            patch(
                "app.auth.router.geo_service.find_geolocation_zones_containing_address",
                return_value=["Zona Bogotá"],
            ) as finder,
        ):
            with self.Session() as db:
                self.assertTrue(
                    registration_address_has_zone(
                        db,
                        "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    )
                )
        finder.assert_called_once()


if __name__ == "__main__":
    unittest.main()
