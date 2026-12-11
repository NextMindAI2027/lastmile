import os
import unittest
from unittest.mock import patch

from pydantic import ValidationError

from app.core.config import DEFAULT_AUTH_SECRET, Settings

STRONG_SECRET = "test-only-secret-with-at-least-32-characters"


class EnvironmentSettingsTests(unittest.TestCase):
    def test_accepts_supported_environments(self) -> None:
        for value in ("development", "staging", "production"):
            with self.subTest(value=value):
                with patch.dict(os.environ, {"ENV": value, "AUTH_SECRET": STRONG_SECRET}):
                    settings = Settings()

                self.assertEqual(value, settings.env)

    def test_rejects_unknown_environment(self) -> None:
        with patch.dict(os.environ, {"ENV": "qa"}):
            with self.assertRaises(ValidationError):
                Settings()

    def test_is_production(self) -> None:
        with patch.dict(os.environ, {"ENV": "production", "AUTH_SECRET": STRONG_SECRET}):
            self.assertTrue(Settings().is_production)
        with patch.dict(os.environ, {"ENV": "staging", "AUTH_SECRET": STRONG_SECRET}):
            self.assertFalse(Settings().is_production)

    def test_rejects_default_secret_in_production(self) -> None:
        with patch.dict(
            os.environ,
            {"ENV": "production", "AUTH_SECRET": DEFAULT_AUTH_SECRET},
        ):
            with self.assertRaises(ValidationError):
                Settings()

    def test_rejects_default_secret_in_staging(self) -> None:
        with patch.dict(
            os.environ,
            {"ENV": "staging", "AUTH_SECRET": DEFAULT_AUTH_SECRET},
        ):
            with self.assertRaises(ValidationError):
                Settings()

    def test_allows_default_secret_in_development(self) -> None:
        with patch.dict(
            os.environ,
            {"ENV": "development", "AUTH_SECRET": DEFAULT_AUTH_SECRET},
        ):
            self.assertEqual(DEFAULT_AUTH_SECRET, Settings().auth_secret)

    def test_rejects_short_secret(self) -> None:
        with patch.dict(os.environ, {"ENV": "production", "AUTH_SECRET": "too-short"}):
            with self.assertRaises(ValidationError):
                Settings()


if __name__ == "__main__":
    unittest.main()
