import unittest
from types import SimpleNamespace
from uuid import uuid4

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient

from app.auth.schemas import AuthenticatedUser
from app.auth.security import create_access_token, get_current_user
from app.db.session import get_db
from app.main import app


def make_user(role: str = "remitente", token_version: int = 0) -> SimpleNamespace:
    return SimpleNamespace(
        id=uuid4(),
        email=f"{role}@example.com",
        name="Usuario de prueba",
        role=role,
        is_active=True,
        token_version=token_version,
        usage_type="personal",
        account_type_id=1,
        account_type_record=None,
    )


def credentials(token: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


class FakeUserSession:
    def __init__(self, user: SimpleNamespace) -> None:
        self.user = user
        self.committed = False

    def scalar(self, *_args, **_kwargs):
        return self.user

    def get(self, _model, _key):
        return self.user

    def commit(self) -> None:
        self.committed = True


class SessionRevocationTests(unittest.TestCase):
    def test_accepts_current_token_version(self) -> None:
        user = make_user()
        token = create_access_token(user)

        authenticated = get_current_user(credentials(token), FakeUserSession(user))

        self.assertEqual("remitente", authenticated.role)
        self.assertFalse(authenticated.is_admin)

    def test_rejects_revoked_token_version(self) -> None:
        user = make_user(token_version=0)
        token = create_access_token(user)
        user.token_version = 1

        with self.assertRaises(HTTPException) as context:
            get_current_user(credentials(token), FakeUserSession(user))

        self.assertEqual(401, context.exception.status_code)
        self.assertIn("revocada", context.exception.detail)

    def test_rejects_token_when_database_role_changed(self) -> None:
        user = make_user(role="remitente")
        token = create_access_token(user)
        user.role = "transportista"

        with self.assertRaises(HTTPException) as context:
            get_current_user(credentials(token), FakeUserSession(user))

        self.assertEqual(401, context.exception.status_code)

    def test_admin_keeps_virtual_profile_but_is_admin_from_database(self) -> None:
        user = make_user(role="admin")
        token = create_access_token(user, active_role="transportista")

        authenticated = get_current_user(credentials(token), FakeUserSession(user))

        self.assertEqual("transportista", authenticated.role)
        self.assertTrue(authenticated.is_admin)

    def test_demoted_admin_token_is_rejected(self) -> None:
        user = make_user(role="admin")
        token = create_access_token(user, active_role="administrador")
        user.role = "remitente"

        with self.assertRaises(HTTPException) as context:
            get_current_user(credentials(token), FakeUserSession(user))

        self.assertEqual(401, context.exception.status_code)


class LogoutTests(unittest.TestCase):
    def setUp(self) -> None:
        self.user = make_user(token_version=0)
        self.db = FakeUserSession(self.user)
        self.authenticated = AuthenticatedUser(
            id=str(self.user.id),
            email=self.user.email,
            name=self.user.name,
            role="remitente",
        )
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.authenticated
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def test_logout_revokes_all_sessions(self) -> None:
        response = self.client.post("/api/v1/auth/logout")

        self.assertEqual(204, response.status_code)
        self.assertEqual(1, self.user.token_version)
        self.assertTrue(self.db.committed)

    def test_logout_requires_authentication(self) -> None:
        app.dependency_overrides.pop(get_current_user, None)
        app.dependency_overrides[get_db] = lambda: None

        response = self.client.post("/api/v1/auth/logout")

        self.assertEqual(401, response.status_code)


if __name__ == "__main__":
    unittest.main()
