from types import SimpleNamespace
import unittest

from fastapi.testclient import TestClient

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, hash_password, verify_password
from app.db.session import get_db
from app.main import app

USER_ID = "00000000-0000-0000-0000-000000000001"
CURRENT_PASSWORD = "ClaveActual1!"
NEW_PASSWORD = "ClaveNueva2#"


class FakeSession:
    def __init__(self, user) -> None:
        self.user = user
        self.committed = False

    def get(self, _model, _key):
        return self.user

    def commit(self) -> None:
        self.committed = True


class ChangePasswordTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.password_hash = hash_password(CURRENT_PASSWORD)

    def setUp(self) -> None:
        self.user = SimpleNamespace(
            password_hash=self.password_hash,
            is_active=True,
            token_version=0,
            updated_at=None,
        )
        self.db = FakeSession(self.user)
        self.authenticated = AuthenticatedUser(
            id=USER_ID,
            email="user@example.com",
            name="Usuario",
            role="remitente",
        )
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.authenticated
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def test_changes_password_with_persistence(self) -> None:
        response = self.client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": CURRENT_PASSWORD,
                "new_password": NEW_PASSWORD,
            },
        )

        self.assertEqual(204, response.status_code)
        self.assertTrue(self.db.committed)
        self.assertTrue(verify_password(NEW_PASSWORD, self.user.password_hash))
        self.assertEqual(1, self.user.token_version)

    def test_rejects_wrong_current_password(self) -> None:
        response = self.client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": "ClaveIncorrecta1!",
                "new_password": NEW_PASSWORD,
            },
        )

        self.assertEqual(400, response.status_code)
        self.assertEqual("La contraseña actual es incorrecta", response.json()["detail"])
        self.assertFalse(self.db.committed)

    def test_rejects_reusing_current_password(self) -> None:
        response = self.client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": CURRENT_PASSWORD,
                "new_password": CURRENT_PASSWORD,
            },
        )

        self.assertEqual(400, response.status_code)
        self.assertIn("diferente", response.json()["detail"])
        self.assertFalse(self.db.committed)

    def test_rejects_weak_new_password(self) -> None:
        response = self.client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": CURRENT_PASSWORD,
                "new_password": "debil",
            },
        )

        self.assertEqual(422, response.status_code)
        self.assertFalse(self.db.committed)

    def test_requires_authentication(self) -> None:
        app.dependency_overrides.pop(get_current_user, None)
        app.dependency_overrides[get_db] = lambda: None

        response = self.client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": CURRENT_PASSWORD,
                "new_password": NEW_PASSWORD,
            },
        )

        self.assertEqual(401, response.status_code)


if __name__ == "__main__":
    unittest.main()
