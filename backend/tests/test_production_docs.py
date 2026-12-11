import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


class ProductionDocsTests(unittest.TestCase):
    def test_docs_are_disabled_in_production(self) -> None:
        with patch.object(settings, "env", "production"):
            application = create_app()
            client = TestClient(application)
            self.addCleanup(client.close)

            self.assertIsNone(application.docs_url)
            self.assertIsNone(application.redoc_url)
            self.assertIsNone(application.openapi_url)
            self.assertEqual(404, client.get("/docs").status_code)
            self.assertEqual(404, client.get("/redoc").status_code)
            self.assertEqual(404, client.get("/openapi.json").status_code)

    def test_docs_are_available_outside_production(self) -> None:
        with patch.object(settings, "env", "development"):
            application = create_app()
            client = TestClient(application)
            self.addCleanup(client.close)

            self.assertEqual("/docs", application.docs_url)
            self.assertEqual("/openapi.json", application.openapi_url)
            self.assertEqual(200, client.get("/openapi.json").status_code)


if __name__ == "__main__":
    unittest.main()
