import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


class AuthRateLimitTests(unittest.TestCase):
    def _assert_rate_limited(
        self,
        path: str,
        payload: dict,
        expected_status: int,
    ) -> None:
        with (
            patch.object(settings, "auth_rate_limit_requests", 2),
            patch.object(settings, "auth_rate_limit_window_seconds", 60),
            patch("app.events.middleware.audit_event"),
        ):
            client = TestClient(create_app())
            self.addCleanup(client.close)

            for _ in range(2):
                response = client.post(path, json=payload)
                self.assertEqual(expected_status, response.status_code, response.text)

            response = client.post(path, json=payload)

        self.assertEqual(429, response.status_code, response.text)
        self.assertIn("Retry-After", response.headers)

    def test_login_is_rate_limited(self) -> None:
        self._assert_rate_limited("/api/v1/auth/login", {}, 422)

    def test_register_is_rate_limited(self) -> None:
        self._assert_rate_limited("/api/v1/auth/register", {}, 422)

    def test_select_profile_is_rate_limited(self) -> None:
        self._assert_rate_limited("/api/v1/auth/select-profile", {}, 422)

    def test_change_password_is_rate_limited(self) -> None:
        self._assert_rate_limited(
            "/api/v1/auth/change-password",
            {"current_password": "Actual1!", "new_password": "Nueva2#Segura"},
            401,
        )


if __name__ == "__main__":
    unittest.main()
