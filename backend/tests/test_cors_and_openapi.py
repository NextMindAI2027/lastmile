import unittest
from collections import Counter
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


class CorsContractTests(unittest.TestCase):
    def test_preflight_allows_write_methods_and_service_token_header(self) -> None:
        with patch.object(settings, "cors_origins", "http://localhost:5173"):
            client = TestClient(create_app())
            self.addCleanup(client.close)

            for method in ("PATCH", "PUT", "DELETE"):
                with self.subTest(method=method):
                    response = client.options(
                        "/api/v1/auth/profile",
                        headers={
                            "Origin": "http://localhost:5173",
                            "Access-Control-Request-Method": method,
                            "Access-Control-Request-Headers": (
                                "authorization,content-type,x-service-token"
                            ),
                        },
                    )

                    self.assertEqual(200, response.status_code)
                    allowed_methods = response.headers["access-control-allow-methods"]
                    self.assertIn(method, allowed_methods)
                    allowed_headers = response.headers[
                        "access-control-allow-headers"
                    ].lower()
                    self.assertIn("x-service-token", allowed_headers)


class OpenApiContractTests(unittest.TestCase):
    def test_operation_ids_are_unique_and_post_shipments_is_not_duplicated(self) -> None:
        application = create_app()
        spec = application.openapi()
        operation_ids = [
            operation["operationId"]
            for path in spec["paths"].values()
            for operation in path.values()
            if isinstance(operation, dict) and operation.get("operationId")
        ]
        duplicates = {
            operation_id: count
            for operation_id, count in Counter(operation_ids).items()
            if count > 1
        }

        self.assertEqual({}, duplicates)
        self.assertIn("post", spec["paths"]["/api/v1/shipments"])


if __name__ == "__main__":
    unittest.main()
