from __future__ import annotations

import unittest

from pydantic import ValidationError

from app.auth.schemas import RegisterCommand
from app.vehicles.schemas import CarrierVehicleCommand


def vehicle_payload(**overrides) -> dict:
    values = {
        "vehicle_type": "camion",
        "plate": "ABC-123",
        "capacity_kg": 3500,
        "model": "2024",
    }
    values.update(overrides)
    return values


def register_payload(**overrides) -> dict:
    values = {
        "full_name": "Transportes Andinos",
        "email": "transportes@example.com",
        "phone": "3001234567",
        "company": "Transportes Andinos SAS",
        "address": "Calle 100 # 15-20, Bogotá D.C., Cundinamarca",
        "role": "transportista",
        "usage_type": "empresarial",
        "password": "ClaveSegura123",
        "terms_accepted": True,
        "registration_location": {
            "latitude": 4.711,
            "longitude": -74.0721,
            "accuracy_m": 12.5,
        },
        "vehicles": [vehicle_payload()],
    }
    values.update(overrides)
    return values


class CarrierVehicleSchemaTests(unittest.TestCase):
    def test_normalizes_plate_and_crew(self) -> None:
        command = CarrierVehicleCommand(
            **vehicle_payload(
                plate=" abc 123 ",
                driver={
                    "name": "  Ana Pérez ",
                    "document": " 1020304050 ",
                    "phone": " 300-123-4567 ",
                    "license": " C2-998877 ",
                },
                helper={
                    "name": "Luis Gómez",
                    "document": "99887766",
                    "phone": "310-987-6543",
                    "license": "  ",
                },
            )
        )

        self.assertEqual(command.plate, "ABC-123")
        self.assertEqual(command.driver.name, "Ana Pérez")
        self.assertEqual(command.driver.license, "C2-998877")
        self.assertIsNone(command.helper.license)

    def test_rejects_invalid_plate(self) -> None:
        with self.assertRaisesRegex(ValidationError, "placa"):
            CarrierVehicleCommand(**vehicle_payload(plate="ABC1234"))

    def test_accepts_current_and_legacy_motorcycle_plates(self) -> None:
        current = CarrierVehicleCommand(
            **vehicle_payload(vehicle_type="moto", plate=" abc 12d ")
        )
        legacy = CarrierVehicleCommand(
            **vehicle_payload(vehicle_type="moto", plate="ABC·12")
        )

        self.assertEqual(current.plate, "ABC-12D")
        self.assertEqual(legacy.plate, "ABC-12")

    def test_motorcycle_rejects_automotor_plate(self) -> None:
        with self.assertRaisesRegex(ValidationError, "ABC-12D o ABC-12"):
            CarrierVehicleCommand(**vehicle_payload(vehicle_type="moto", plate="ABC-123"))

    def test_automotor_rejects_motorcycle_plate(self) -> None:
        with self.assertRaisesRegex(ValidationError, "automotor"):
            CarrierVehicleCommand(**vehicle_payload(vehicle_type="camion", plate="ABC-12D"))

    def test_rejects_non_positive_capacity(self) -> None:
        with self.assertRaises(ValidationError):
            CarrierVehicleCommand(**vehicle_payload(capacity_kg=0))

    def test_driver_requires_license(self) -> None:
        with self.assertRaises(ValidationError):
            CarrierVehicleCommand(
                **vehicle_payload(
                    driver={
                        "name": "Ana Pérez",
                        "document": "1020304050",
                        "phone": "3001234567",
                    }
                )
            )


class RegisterCommandVehicleTests(unittest.TestCase):
    def test_accepts_carrier_with_vehicle(self) -> None:
        command = RegisterCommand(**register_payload())

        self.assertEqual(len(command.vehicles), 1)
        self.assertEqual(command.vehicles[0].plate, "ABC-123")

    def test_carrier_requires_at_least_one_vehicle(self) -> None:
        with self.assertRaisesRegex(ValidationError, "al menos un vehículo"):
            RegisterCommand(**register_payload(vehicles=[]))

    def test_rejects_duplicate_plates(self) -> None:
        with self.assertRaisesRegex(ValidationError, "misma placa"):
            RegisterCommand(
                **register_payload(
                    vehicles=[
                        vehicle_payload(plate="ABC-123"),
                        vehicle_payload(plate="abc 123"),
                    ]
                )
            )

    def test_non_carrier_cannot_register_vehicles(self) -> None:
        with self.assertRaisesRegex(ValidationError, "Solo los transportistas"):
            RegisterCommand(
                **register_payload(
                    role="remitente",
                    usage_type="personal",
                    vehicles=[vehicle_payload()],
                )
            )


if __name__ == "__main__":
    unittest.main()
