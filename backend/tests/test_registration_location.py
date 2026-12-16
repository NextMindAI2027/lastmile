import unittest
from datetime import datetime, timezone

from pydantic import ValidationError

from app.auth.schemas import RegisterCommand


def register_payload(**overrides) -> dict:
    payload = {
        "full_name": "Nuevo Usuario",
        "email": "nuevo@example.com",
        "phone": "",
        "company": "",
        "address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
        "role": "remitente",
        "usage_type": "personal",
        "password": "clave-segura-123",
        "terms_accepted": True,
        "registration_location": {
            "latitude": 4.711,
            "longitude": -74.0721,
            "accuracy_m": 12.5,
            "captured_at": datetime.now(timezone.utc).isoformat(),
        },
    }
    payload.update(overrides)
    return payload


class RegistrationLocationSchemaTests(unittest.TestCase):
    def test_accepts_valid_location(self) -> None:
        command = RegisterCommand(**register_payload())
        self.assertEqual(command.registration_location.latitude, 4.711)
        self.assertEqual(command.registration_location.longitude, -74.0721)

    def test_requires_location(self) -> None:
        payload = register_payload()
        payload.pop("registration_location")
        with self.assertRaises(ValidationError):
            RegisterCommand(**payload)

    def test_rejects_out_of_range_coordinates(self) -> None:
        with self.assertRaises(ValidationError):
            RegisterCommand(
                **register_payload(
                    registration_location={
                        "latitude": 91,
                        "longitude": -74.0721,
                    }
                )
            )


if __name__ == "__main__":
    unittest.main()
