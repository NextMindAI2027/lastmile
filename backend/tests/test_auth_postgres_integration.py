import os
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.auth.models import AccountType, AppUser
from app.auth.security import create_access_token, hash_password, verify_password
from app.core.config import settings
from app.db.session import Base, get_db
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile

RUN_INTEGRATION = os.getenv("RUN_POSTGRES_INTEGRATION") == "1"
CURRENT_PASSWORD = "Actual1!Segura"
NEW_PASSWORD = "Nueva2#Segura"


@unittest.skipUnless(
    RUN_INTEGRATION and settings.database_url.startswith("postgresql"),
    "Define RUN_POSTGRES_INTEGRATION=1 y una DATABASE_URL PostgreSQL para ejecutar la integración",
)
class AuthPostgresIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.schema = f"auth_it_{uuid4().hex[:10]}"
        self.admin_engine = create_engine(settings.database_url, isolation_level="AUTOCOMMIT")
        with self.admin_engine.connect() as connection:
            connection.execute(text(f'CREATE SCHEMA "{self.schema}"'))

        self.engine = create_engine(
            settings.database_url,
            connect_args={"options": f"-csearch_path={self.schema}"},
        )
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)

        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add_all(
                [
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(code="BOG", country_code="CO", name="Bogotá", is_active=True, created_at=now),
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    Profile(
                        code="remitente",
                        database_role="remitente",
                        display_name="Remitente",
                        description="",
                        is_active=True,
                        created_at=now,
                    ),
                ]
            )
            db.flush()
            self.user = AppUser(
                id=uuid4(),
                email=f"integration-{uuid4().hex[:8]}@example.com",
                name="Usuario Integración",
                password_hash=hash_password(CURRENT_PASSWORD),
                role="remitente",
                company="",
                phone="",
                photo_path="",
                address="Calle 1 # 2-3",
                city="Bogotá",
                country="Colombia",
                city_id="BOG",
                usage_type="personal",
                account_type_id=1,
                bc_node_id=str(uuid4()),
                public_key_b64="",
                rating_avg=Decimal("0.00"),
                rating_count=0,
                is_active=True,
                is_staff=False,
                is_superuser=False,
                is_verified=True,
                token_version=0,
                created_at=now,
                updated_at=now,
                last_login=None,
            )
            db.add(self.user)
            db.commit()
            db.refresh(self.user)
            self.token = create_access_token(self.user)

        def override_db():
            with self.Session() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def tearDown(self) -> None:
        self.engine.dispose()
        with self.admin_engine.connect() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{self.schema}" CASCADE'))
        self.admin_engine.dispose()

    def test_change_password_revokes_old_token_and_allows_new_login(self) -> None:
        headers = {"Authorization": f"Bearer {self.token}"}

        changed = self.client.post(
            "/api/v1/auth/change-password",
            headers=headers,
            json={
                "current_password": CURRENT_PASSWORD,
                "new_password": NEW_PASSWORD,
            },
        )

        self.assertEqual(204, changed.status_code, changed.text)
        with self.Session() as db:
            refreshed = db.get(AppUser, self.user.id)
            self.assertIsNotNone(refreshed)
            self.assertTrue(verify_password(NEW_PASSWORD, refreshed.password_hash))
            self.assertEqual(1, refreshed.token_version)

        revoked = self.client.get("/api/v1/auth/me", headers=headers)
        self.assertEqual(401, revoked.status_code, revoked.text)

        old_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": self.user.email, "password": CURRENT_PASSWORD},
        )
        self.assertEqual(401, old_login.status_code, old_login.text)

        new_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": self.user.email, "password": NEW_PASSWORD},
        )
        self.assertEqual(200, new_login.status_code, new_login.text)
        new_token = new_login.json()["access_token"]
        self.assertTrue(new_token)

        logout = self.client.post(
            "/api/v1/auth/logout",
            headers={"Authorization": f"Bearer {new_token}"},
        )
        self.assertEqual(204, logout.status_code, logout.text)

        after_logout = self.client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {new_token}"},
        )
        self.assertEqual(401, after_logout.status_code, after_logout.text)


if __name__ == "__main__":
    unittest.main()
