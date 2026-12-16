import unittest

from app.auth.schemas import RegisterCommand


def register_payload(**overrides) -> dict:
    payload = {
        "full_name": "Nuevo Usuario",
        "email": "nuevo@example.com",
        "phone": "3001234567",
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
        },
    }
    payload.update(overrides)
    return payload


class ReferralSchemaTests(unittest.TestCase):
    def test_referral_email_is_optional(self) -> None:
        command = RegisterCommand(**register_payload())
        self.assertIsNone(command.referral_email)

    def test_referral_email_is_trimmed_and_lowercased(self) -> None:
        command = RegisterCommand(**register_payload(referral_email="  Referente@Example.COM  "))
        self.assertEqual(command.referral_email, "referente@example.com")

    def test_blank_referral_email_becomes_none(self) -> None:
        command = RegisterCommand(**register_payload(referral_email="   "))
        self.assertIsNone(command.referral_email)


if __name__ == "__main__":
    unittest.main()
