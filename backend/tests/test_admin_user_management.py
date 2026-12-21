from __future__ import annotations

import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, hash_password, verify_password
from app.commissions.models import CommissionAccount
from app.db.session import get_db
from app.events.models import StoredEvent
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile, ProfilePermission

ADMIN_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
TARGET_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


def make_user(
    user_id: UUID,
    *,
    role: str = "remitente",
    email: str | None = None,
    is_active: bool = True,
) -> AppUser:
    now = datetime.now(timezone.utc)
    return AppUser(
        id=user_id,
        email=email or f"{user_id}@example.com",
        name="Usuario de prueba",
        password_hash=hash_password("Clave123!"),
        role=role,
        company="Empresa de prueba",
        phone="3001234567",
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
        is_active=is_active,
        is_staff=False,
        is_superuser=False,
        is_verified=False,
        token_version=0,
        created_at=now,
        updated_at=now,
        last_login=None,
    )


class AdminUserManagementTests(unittest.TestCase):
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
            StoredEvent.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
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
                    Profile(
                        code="transportista",
                        database_role="transportista",
                        display_name="Transportista",
                        description="Transportista",
                        is_active=True,
                        created_at=now,
                    ),
                    Profile(
                        code="receptor",
                        database_role="destinatario",
                        display_name="Receptor",
                        description="Receptor",
                        is_active=True,
                        created_at=now,
                    ),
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
                        permission_code="user:read_all",
                        description="Consultar usuarios",
                    ),
                    ProfilePermission(
                        profile_code="administrador",
                        permission_code="user:manage",
                        description="Gestionar usuarios",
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
                    City(
                        code="MDE",
                        country_code="CO",
                        name="Medellín",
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
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(ADMIN_ID),
            email="admin@example.com",
            name="Admin",
            role="administrador",
            is_admin=True,
        )
        for target in (
            "app.admin.users.audit_event",
            "app.admin.users.send_registration_confirmation_email",
        ):
            patcher = patch(target)
            patcher.start()
            self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _admin_user(self) -> AppUser:
        now = datetime.now(timezone.utc)
        return AppUser(
            id=ADMIN_ID,
            email="admin@example.com",
            name="Admin",
            password_hash=hash_password("Clave123!"),
            role="admin",
            company="Envío Fácil",
            phone="3000000000",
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
            is_verified=False,
            token_version=0,
            created_at=now,
            updated_at=now,
            last_login=None,
        )

    def _seed_user(self, user: AppUser) -> None:
        with self.Session() as db:
            db.add(user)
            db.commit()

    def test_admin_creates_user_with_hashed_password_and_role(self) -> None:
        response = self.client.post(
            "/api/v1/admin/users",
            json={
                "name": "Nuevo Usuario",
                "email": "Nuevo@Example.com",
                "password": "Clave123!",
                "role": "transportista",
                "company": "",
                "phone": "3001112233",
                "address": "Calle 10 # 20-30, Medellín, Antioquia",
                "city_id": "MDE",
                "usage_type": "personal",
                "account_type": "premium",
                "is_active": True,
            },
        )

        self.assertEqual(201, response.status_code, response.text)
        body = response.json()
        self.assertEqual("nuevo@example.com", body["email"])
        self.assertEqual("transportista", body["role"])
        self.assertEqual("Medellín", body["city"])
        self.assertEqual("Premium", body["account_type"])
        self.assertNotIn("password", body)

        with self.Session() as db:
            created = db.scalar(select(AppUser).where(AppUser.email == "nuevo@example.com"))
            self.assertIsNotNone(created)
            assert created is not None
            self.assertTrue(verify_password("Clave123!", created.password_hash))
            self.assertEqual("transportista", created.role)

    def test_duplicate_email_and_role_is_rejected(self) -> None:
        self._seed_user(make_user(TARGET_ID, email="duplicado@example.com"))

        response = self.client.post(
            "/api/v1/admin/users",
            json={
                "name": "Duplicado",
                "email": "duplicado@example.com",
                "password": "Clave123!",
                "role": "remitente",
                "phone": "",
                "city_id": "BOG",
                "usage_type": "personal",
                "account_type": "freemium",
            },
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("correo y ese rol", response.json()["detail"])

    def test_update_role_and_deactivate_revoke_sessions(self) -> None:
        self._seed_user(make_user(TARGET_ID, email="cambio@example.com"))

        update = self.client.patch(
            f"/api/v1/admin/users/{TARGET_ID}",
            json={"role": "receptor", "is_active": True},
        )
        self.assertEqual(200, update.status_code, update.text)
        self.assertEqual("receptor", update.json()["role"])

        delete = self.client.delete(f"/api/v1/admin/users/{TARGET_ID}")
        self.assertEqual(204, delete.status_code, delete.text)

        with self.Session() as db:
            updated = db.get(AppUser, TARGET_ID)
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertFalse(updated.is_active)
            self.assertEqual("destinatario", updated.role)
            self.assertGreater(updated.token_version, 0)

    def test_admin_lists_blocked_carriers_and_unblocks_them(self) -> None:
        carrier = make_user(
            TARGET_ID,
            role="transportista",
            email="carrier-bloqueado@example.com",
        )
        now = datetime.now(timezone.utc)
        carrier.bids_blocked = True
        carrier.bids_blocked_at = now
        carrier.bids_blocked_reason = "Incidente INC-2026-0001: fecha de entrega excedida"
        self._seed_user(carrier)

        listed = self.client.get("/api/v1/admin/blocked-carriers")
        self.assertEqual(200, listed.status_code, listed.text)
        rows = listed.json()
        self.assertEqual(1, len(rows))
        self.assertEqual("carrier-bloqueado@example.com", rows[0]["email"])
        self.assertTrue(rows[0]["bids_blocked"])
        self.assertIn("fecha de entrega excedida", rows[0]["bids_blocked_reason"])

        unblocked = self.client.post(
            f"/api/v1/admin/users/{TARGET_ID}/unblock-bids"
        )
        self.assertEqual(200, unblocked.status_code, unblocked.text)
        body = unblocked.json()
        self.assertFalse(body["bids_blocked"])
        self.assertIsNone(body["bids_blocked_at"])
        self.assertIsNone(body["bids_blocked_reason"])

        with self.Session() as db:
            updated = db.get(AppUser, TARGET_ID)
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertFalse(updated.bids_blocked)
            self.assertIsNone(updated.bids_blocked_at)
            self.assertEqual("", updated.bids_blocked_reason)

        listed_after = self.client.get("/api/v1/admin/blocked-carriers")
        self.assertEqual(200, listed_after.status_code, listed_after.text)
        self.assertEqual([], listed_after.json())

    def test_admin_can_unblock_carrier_with_patch(self) -> None:
        carrier = make_user(
            TARGET_ID,
            role="transportista",
            email="carrier-patch@example.com",
        )
        carrier.bids_blocked = True
        carrier.bids_blocked_at = datetime.now(timezone.utc)
        carrier.bids_blocked_reason = "Bloqueado"
        self._seed_user(carrier)

        response = self.client.patch(
            f"/api/v1/admin/users/{TARGET_ID}",
            json={"bids_blocked": False},
        )
        self.assertEqual(200, response.status_code, response.text)
        self.assertFalse(response.json()["bids_blocked"])
        with self.Session() as db:
            updated = db.get(AppUser, TARGET_ID)
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertFalse(updated.bids_blocked)
            self.assertEqual("", updated.bids_blocked_reason)

    def test_unblocking_non_carrier_is_rejected(self) -> None:
        self._seed_user(make_user(TARGET_ID, role="remitente", email="sender@example.com"))
        response = self.client.post(f"/api/v1/admin/users/{TARGET_ID}/unblock-bids")
        self.assertEqual(422, response.status_code, response.text)
        self.assertIn("transportadores", response.json()["detail"])

    def test_admin_cannot_deactivate_self(self) -> None:
        self._seed_user(self._admin_user())

        response = self.client.delete(f"/api/v1/admin/users/{ADMIN_ID}")

        self.assertEqual(409, response.status_code)
        self.assertIn("propia cuenta", response.json()["detail"])

    def test_admin_can_edit_own_profile_without_revoking_session(self) -> None:
        self._seed_user(self._admin_user())

        response = self.client.patch(
            f"/api/v1/admin/users/{ADMIN_ID}",
            json={"name": "Administrador actualizado"},
        )

        self.assertEqual(200, response.status_code, response.text)
        with self.Session() as db:
            admin = db.get(AppUser, ADMIN_ID)
            self.assertIsNotNone(admin)
            assert admin is not None
            self.assertEqual("Administrador actualizado", admin.name)
            self.assertEqual(0, admin.token_version)

    def test_admin_can_change_email_without_phone_colliding_with_itself(self) -> None:
        self._seed_user(make_user(TARGET_ID, email="correo-viejo@example.com"))

        response = self.client.patch(
            f"/api/v1/admin/users/{TARGET_ID}",
            json={"email": "correo-nuevo@example.com"},
        )

        self.assertEqual(200, response.status_code, response.text)
        self.assertEqual("correo-nuevo@example.com", response.json()["email"])

    def test_admin_cannot_demote_last_active_admin(self) -> None:
        self._seed_user(
            make_user(
                TARGET_ID,
                role="admin",
                email="otro-admin@example.com",
                is_active=True,
            )
        )

        response = self.client.patch(
            f"/api/v1/admin/users/{TARGET_ID}",
            json={"role": "remitente"},
        )

        self.assertEqual(409, response.status_code)
        self.assertIn("al menos un administrador", response.json()["detail"])

    def test_admin_without_user_manage_permission_is_rejected(self) -> None:
        with self.Session() as db:
            db.execute(
                delete(ProfilePermission).where(
                    ProfilePermission.profile_code == "administrador",
                    ProfilePermission.permission_code == "user:manage",
                )
            )
            db.commit()

        response = self.client.post(
            "/api/v1/admin/users",
            json={
                "name": "Sin permiso",
                "email": "sin-permiso@example.com",
                "password": "Clave123!",
                "role": "remitente",
                "phone": "",
                "city_id": "BOG",
                "usage_type": "personal",
                "account_type": "freemium",
            },
        )

        self.assertEqual(403, response.status_code)
        self.assertIn("permiso requerido", response.json()["detail"])

    def test_non_admin_cannot_manage_users(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(TARGET_ID),
            email="remitente@example.com",
            name="Remitente",
            role="remitente",
            is_admin=False,
        )

        response = self.client.post(
            "/api/v1/admin/users",
            json={
                "name": "No permitido",
                "email": "no-permitido@example.com",
                "password": "Clave123!",
                "role": "remitente",
                "phone": "",
                "city_id": "BOG",
                "usage_type": "personal",
                "account_type": "freemium",
            },
        )

        self.assertEqual(403, response.status_code)


if __name__ == "__main__":
    unittest.main()
