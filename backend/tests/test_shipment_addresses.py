from __future__ import annotations

import unittest

from pydantic import ValidationError

from app.core.address_validation import (
    is_valid_address_line,
    normalize_address_line,
    validate_address_string,
    validate_address_with_location,
)
from app.shipments.addresses import (
    LEGACY_STATUS,
    VALIDATED_STATUS,
    address_from_text,
    validate_address_data,
)
from app.shipments.schemas import ShipmentAddressCommand


class AddressValidationTests(unittest.TestCase):
    def test_validates_and_formats_colombian_address(self) -> None:
        address = validate_address_data(
            "Cundinamarca",
            "Bogotá D.C.",
            "KR 7 # 45-12",
        )

        self.assertEqual(address.department, "Cundinamarca")
        self.assertEqual(address.city, "Bogotá D.C.")
        self.assertEqual(address.address_line, "KR 7 # 45-12")
        self.assertEqual(
            address.formatted_address,
            "KR 7 # 45-12, Bogotá D.C., Cundinamarca",
        )
        self.assertEqual(address.validation_status, VALIDATED_STATUS)

    def test_normalizes_street_type_aliases(self) -> None:
        self.assertEqual(
            normalize_address_line("Avenida Carrera 68 # 22-47"),
            "AK 68 # 22-47",
        )
        self.assertEqual(
            normalize_address_line("Avenida Calle 26 # 68-30"),
            "AC 26 # 68-30",
        )
        self.assertEqual(normalize_address_line("Cll 44 # 52-165"), "CL 44 # 52-165")
        self.assertEqual(normalize_address_line("Cra. 7 # 45 - 12"), "KR 7 # 45 - 12")
        self.assertEqual(
            normalize_address_line("Carrera 50C # 8 B - 23-29"),
            "KR 50C # 8 B - 23-29",
        )

    def test_standard_accepts_urban_and_rural_addresses(self) -> None:
        valid_addresses = (
            "Calle 100 # 15-20",
            "KR 7 # 45 - 12",
            "KR 50C # 8 B - 23-29",
            "DG 8 B # 10AA - 20AA",
            "CL 100 # 8 AA - 20AA",
            "Avenida Carrera 68 # 22-47",
            "CT Central # Km 5",
            "CL 100 # 15 - 20 AP 502",
            "CL 100 # 15BIS - 20BIS AP 502",
            "KR 7 # 45 - 12 IN 201",
            "CL 100 # 15 - 20 TO 3",
            "CL 100 # 15 - 20 APARTAMENTO 502",
            "CL 100 # 15 - 20 N AP 502",
            "CL 100 # 15 A - 20 B",
            "CL 100 # 8 B - 23 B AP 502",
            "CL 100 # 15 - 20 BIS",
            "CAM Vereda El Rosal",
            "KM 5 Vía La Calera",
            "BQ El Prado",
            "MZ 4 Casa 12",
            "IN 3 Apto 201",
        )

        for value in valid_addresses:
            with self.subTest(value=value):
                self.assertTrue(is_valid_address_line(value))

    def test_standard_rejects_trailing_text_and_control_characters(self) -> None:
        invalid_addresses = (
            "KR 7 # 45-12 por la esquina",
            "KR 7 # 45-12\nBogotá",
            "CL 100 # 15 - 20 AP",
            "CL 100 # 15 - 20 AP 502 EXTRA",
            "sin nomenclatura",
        )

        for value in invalid_addresses:
            with self.subTest(value=value):
                self.assertFalse(is_valid_address_line(value))

    def test_standard_extracts_address_line_from_formatted_text(self) -> None:
        self.assertEqual(
            validate_address_string("Calle 100 # 15-20, Bogotá, Cundinamarca"),
            "CL 100 # 15-20",
        )
        self.assertEqual(
            validate_address_string("KR 7 # 45-12, Apto 201, Bogotá"),
            "KR 7 # 45-12",
        )
        self.assertEqual(
            validate_address_string("KR 50C # 8 B - 23-29, Bogotá, Cundinamarca"),
            "KR 50C # 8 B - 23-29",
        )
        self.assertEqual(
            validate_address_with_location(
                "Calle 100 # 15 - 20 AP 502, Bogotá D.C., Cundinamarca"
            ),
            "CL 100 # 15 - 20 AP 502, Bogotá D.C., Cundinamarca",
        )

    def test_rejects_unknown_department(self) -> None:
        with self.assertRaisesRegex(ValueError, "departamento"):
            validate_address_data("Departamento Inventado", "Bogotá", "Calle 1 # 2-3")

    def test_rejects_invalid_address_line(self) -> None:
        with self.assertRaisesRegex(ValueError, "dirección"):
            validate_address_data("Cundinamarca", "Bogotá", "por la esquina")

    def test_parses_formatted_legacy_text_as_validated(self) -> None:
        address = address_from_text("Calle 100 # 15-20, Medellín, Antioquia")

        self.assertEqual(address.department, "Antioquia")
        self.assertEqual(address.city, "Medellín")
        self.assertEqual(address.validation_status, VALIDATED_STATUS)

    def test_keeps_unstructured_text_as_legacy(self) -> None:
        address = address_from_text("Frente al parque principal")

        self.assertEqual(address.formatted_address, "Frente al parque principal")
        self.assertEqual(address.address_line, "Frente al parque principal")
        self.assertEqual(address.validation_status, LEGACY_STATUS)

    def test_schema_normalizes_nested_address(self) -> None:
        command = ShipmentAddressCommand(
            department="  cundinamarca ",
            city="  Bogotá D.C. ",
            address_line="  Calle   100 # 15-20 ",
        )

        self.assertEqual(command.department, "Cundinamarca")
        self.assertEqual(command.city, "Bogotá D.C.")
        self.assertEqual(command.address_line, "Calle 100 # 15-20")

    def test_schema_rejects_invalid_nested_address(self) -> None:
        with self.assertRaises(ValidationError):
            ShipmentAddressCommand(
                department="Cundinamarca",
                city="Bogotá",
                address_line="sin nomenclatura",
            )


if __name__ == "__main__":
    unittest.main()
