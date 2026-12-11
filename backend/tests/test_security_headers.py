import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


class SecurityHeadersTests(unittest.TestCase):
    def test_health_includes_baseline_security_headers(self) -> None:
        client = TestClient(create_app())
        self.addCleanup(client.close)

        response = client.get("/health")

        self.assertEqual(200, response.status_code)
        self.assertEqual("nosniff", response.headers["X-Content-Type-Options"])
        self.assertEqual("DENY", response.headers["X-Frame-Options"])
        self.assertEqual("strict-origin-when-cross-origin", response.headers["Referrer-Policy"])
        self.assertIn("geolocation=(self)", response.headers["Permissions-Policy"])

    def test_auth_responses_include_csp_and_no_store(self) -> None:
        client = TestClient(create_app())
        self.addCleanup(client.close)

        response = client.get("/api/v1/auth/me")

        self.assertEqual(401, response.status_code)
        self.assertIn("default-src 'none'", response.headers["Content-Security-Policy"])
        self.assertEqual("no-store", response.headers["Cache-Control"])

    def test_hsts_is_only_sent_in_production(self) -> None:
        client = TestClient(create_app())
        self.addCleanup(client.close)
        self.assertNotIn("Strict-Transport-Security", client.get("/health").headers)

        with patch.object(settings, "env", "production"):
            production_client = TestClient(create_app())
            self.addCleanup(production_client.close)
            response = production_client.get("/health")

        self.assertIn("max-age=31536000", response.headers["Strict-Transport-Security"])

    def test_request_id_is_propagated_and_generated(self) -> None:
        client = TestClient(create_app())
        self.addCleanup(client.close)

        propagated = client.get("/health", headers={"X-Request-ID": "req-test-123"})
        generated = client.get("/health")

        self.assertEqual("req-test-123", propagated.headers["X-Request-ID"])
        self.assertTrue(generated.headers["X-Request-ID"])

    def test_docs_do_not_receive_api_csp(self) -> None:
        client = TestClient(create_app())
        self.addCleanup(client.close)

        response = client.get("/docs")

        self.assertEqual(200, response.status_code)
        self.assertNotIn("Content-Security-Policy", response.headers)


if __name__ == "__main__":
    unittest.main()
