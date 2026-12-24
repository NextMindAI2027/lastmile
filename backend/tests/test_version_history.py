from __future__ import annotations

import unittest
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.admin.version_history import VersionHistoryRecord
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app
from app.profiles.models import Profile, ProfilePermission


class VersionHistoryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            Profile.__table__,
            ProfilePermission.__table__,
            VersionHistoryRecord.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add(
                Profile(
                    code="administrador",
                    database_role="admin",
                    display_name="Administrador",
                    description="Administrador",
                    is_active=True,
                    created_at=now,
                )
            )
            db.add(
                ProfilePermission(
                    profile_code="administrador",
                    permission_code="dashboard:read_all",
                    description="Consultar métricas globales",
                )
            )
            db.add_all(
                [
                    VersionHistoryRecord(
                        version="2026.12.24_1.2.1",
                        semantic_version="1.2.1",
                        build_date="2026.12.24",
                        change_type="PATCH",
                        title="Mejoras de contraste en el tema claro",
                        changes=["Notificaciones", "Estados de envío"],
                    ),
                    VersionHistoryRecord(
                        version="2026.12.24_1.3.0",
                        semantic_version="1.3.0",
                        build_date="2026.12.24",
                        change_type="MINOR",
                        title="Historial de versiones en el Panel Administrador",
                        changes=["Tabla version_history", "Vista en Panel Admin"],
                    ),
                ]
            )
            db.commit()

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

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_list_version_history_returns_changes_in_descending_order(self) -> None:
        response = self.client.get("/api/v1/admin/version-history")

        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual(2, len(body))
        self.assertEqual("2026.12.24_1.3.0", body[0]["version"])
        self.assertEqual("1.3.0", body[0]["semantic_version"])
        self.assertEqual("MINOR", body[0]["change_type"])
        self.assertEqual("Historial de versiones en el Panel Administrador", body[0]["title"])
        self.assertEqual(["Tabla version_history", "Vista en Panel Admin"], body[0]["changes"])
        self.assertEqual("2026.12.24", body[0]["build_date"])
        self.assertIn("created_at", body[0])
        self.assertEqual("2026.12.24_1.2.1", body[1]["version"])

    def test_version_history_respects_limit(self) -> None:
        response = self.client.get("/api/v1/admin/version-history?limit=1")

        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual(1, len(body))
        self.assertEqual("2026.12.24_1.3.0", body[0]["version"])

    def test_non_admin_cannot_list_version_history(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000002",
            email="user@example.com",
            name="Usuario",
            role="remitente",
            is_admin=False,
        )

        response = self.client.get("/api/v1/admin/version-history")

        self.assertEqual(403, response.status_code, response.text)


if __name__ == "__main__":
    unittest.main()
