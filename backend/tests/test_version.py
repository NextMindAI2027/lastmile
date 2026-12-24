from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.version import (
    BUILD_DATE_PATTERN,
    SEMVER_PATTERN,
    VERSION_PATTERN,
    get_version_info,
)
from app.main import app


class VersionControlTests(unittest.TestCase):
    def test_version_file_uses_date_and_semver_format(self) -> None:
        info = get_version_info()
        self.assertRegex(info.version, VERSION_PATTERN)
        self.assertRegex(info.build_date, BUILD_DATE_PATTERN)
        self.assertRegex(info.semantic_version, SEMVER_PATTERN)
        self.assertEqual(info.version, f"{info.build_date}_{info.semantic_version}")

    def test_app_openapi_version_matches_version_file(self) -> None:
        info = get_version_info()
        self.assertEqual(app.version, info.version)

    def test_health_exposes_version_and_build_date(self) -> None:
        info = get_version_info()
        client = TestClient(app)
        response = client.get("/health")
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertEqual("ok", body["status"])
        self.assertEqual(info.version, body["version"])
        self.assertEqual(info.build_date, body["build_date"])

    def test_app_version_environment_override(self) -> None:
        with patch.dict(os.environ, {"APP_VERSION": "2030.01.02_2.3.4"}):
            info = get_version_info()
        self.assertEqual("2030.01.02_2.3.4", info.version)
        self.assertEqual("2.3.4", info.semantic_version)
        self.assertEqual("2030.01.02", info.build_date)

    def test_invalid_environment_override_falls_back_to_file(self) -> None:
        with patch.dict(os.environ, {"APP_VERSION": "version-invalida"}):
            info = get_version_info()
        self.assertRegex(info.version, VERSION_PATTERN)


if __name__ == "__main__":
    unittest.main()
