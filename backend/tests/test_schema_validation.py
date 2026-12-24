import unittest
from decimal import Decimal
from uuid import uuid4

from pydantic import ValidationError

from app.auth.schemas import RegisterCommand, UserProfileUpdateCommand
from app.shipments.schemas import BidCreateCommand, ShipmentCreateCommand


def register_payload(**overrides):
    payload = {
        "full_name": "Usuario de Prueba",
        "email": "usuario@example.com",
        "phone": "3001234567",
        "company": "Empresa de Prueba",
        "address": "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
        "role": "remitente",
        "usage_type": "personal",
        "account_type": "freemium",
        "city_id": "BOG",
        "password": "Clave1!Segura",
        "terms_accepted": True,
        "registration_location": {"latitude": 4.6, "longitude": -74.0},
    }
    payload.update(overrides)
    return payload


class ValidationAlignmentTests(unittest.TestCase):
    def test_register_accepts_column_limits(self) -> None:
        command = RegisterCommand(
            **register_payload(
                full_name="A" * 160,
                phone="1" * 32,
                company="B" * 160,
            )
        )

        self.assertEqual(160, len(command.full_name))
        self.assertEqual(32, len(command.phone))
        self.assertEqual(160, len(command.company))

    def test_register_rejects_values_above_column_limits(self) -> None:
        cases = (
            {"full_name": "A" * 161},
            {"phone": "1" * 33},
            {"company": "B" * 161},
        )
        for overrides in cases:
            with self.subTest(field=next(iter(overrides))):
                with self.assertRaises(ValidationError):
                    RegisterCommand(**register_payload(**overrides))

    def test_register_rejects_non_standard_address(self) -> None:
        with self.assertRaises(ValidationError):
            RegisterCommand(**register_payload(address="por la esquina"))

    def test_register_allows_empty_company_for_personal_usage_in_all_roles(self) -> None:
        vehicle = {
            "vehicle_type": "camion",
            "plate": "ABC-123",
            "capacity_kg": 1000,
            "model": "2024",
        }
        for role in ("remitente", "transportista", "receptor"):
            with self.subTest(role=role):
                overrides = {"role": role, "usage_type": "personal", "company": ""}
                if role == "transportista":
                    overrides["vehicles"] = [vehicle]
                command = RegisterCommand(**register_payload(**overrides))
                self.assertEqual("", command.company.strip())

    def test_register_requires_company_for_business_usage_in_all_roles(self) -> None:
        vehicle = {
            "vehicle_type": "camion",
            "plate": "ABC-123",
            "capacity_kg": 1000,
            "model": "2024",
        }
        for role in ("remitente", "transportista", "receptor"):
            with self.subTest(role=role):
                overrides = {"role": role, "usage_type": "empresarial", "company": "  "}
                if role == "transportista":
                    overrides["vehicles"] = [vehicle]
                with self.assertRaisesRegex(ValidationError, "empresa es obligatoria"):
                    RegisterCommand(**register_payload(**overrides))

    def test_profile_update_respects_column_limits(self) -> None:
        command = UserProfileUpdateCommand(
            name="A" * 160,
            phone="1" * 32,
            company="B" * 160,
        )
        self.assertEqual(160, len(command.name or ""))

        for field, value in (
            ("name", "A" * 161),
            ("phone", "1" * 33),
            ("company", "B" * 161),
        ):
            with self.subTest(field=field):
                with self.assertRaises(ValidationError):
                    UserProfileUpdateCommand(**{field: value})

    def test_bid_amount_matches_numeric_10_2(self) -> None:
        command = BidCreateCommand(
            shipment_id=uuid4(),
            monto=Decimal("99999999.99"),
        )
        self.assertEqual(Decimal("99999999.99"), command.monto)

        with self.assertRaises(ValidationError):
            BidCreateCommand(shipment_id=uuid4(), monto=Decimal("100000000.00"))

    def test_declared_value_matches_numeric_14_2(self) -> None:
        address_data = {
            "department": "Cundinamarca",
            "city": "Bogotá D.C.",
            "address_line": "Calle 1 # 2-3",
        }
        command = ShipmentCreateCommand(
            description="Caja",
            weight_kg=Decimal("1.00"),
            origin_address="Calle 1 # 2-3",
            origin_address_data=address_data,
            destination_address="Calle 1 # 2-3",
            destination_address_data=address_data,
            declared_value=Decimal("999999999999.99"),
        )
        self.assertEqual(Decimal("999999999999.99"), command.declared_value)

        with self.assertRaises(ValidationError):
            ShipmentCreateCommand(
                description="Caja",
                weight_kg=Decimal("1.00"),
                origin_address="Calle 1 # 2-3",
                origin_address_data=address_data,
                destination_address="Calle 1 # 2-3",
                destination_address_data=address_data,
                declared_value=Decimal("1000000000000.00"),
            )


if __name__ == "__main__":
    unittest.main()
