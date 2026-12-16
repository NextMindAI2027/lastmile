from __future__ import annotations

import base64
import unittest

from fastapi import HTTPException

from app.auth.photos import MAX_USER_PHOTO_BYTES, _decode_user_photo
from app.auth.schemas import RegisterCommand

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1EAAAAASUVORK5CYII="
)
PHOTO_DATA_URL = "data:image/png;base64," + base64.b64encode(PNG).decode("ascii")


def register_payload(**overrides) -> dict:
    values = {
        "full_name": "Ana Pérez",
        "email": "ana@example.com",
        "phone": "",
        "company": "",
        "address": "Calle 100 # 15-20, Bogotá D.C., Cundinamarca",
        "role": "remitente",
        "usage_type": "personal",
        "password": "ClaveSegura123",
        "terms_accepted": True,
        "registration_location": {
            "latitude": 4.711,
            "longitude": -74.0721,
            "accuracy_m": 12.5,
        },
    }
    values.update(overrides)
    return values


class UserPhotoSchemaTests(unittest.TestCase):
    def test_accepts_optional_photo(self) -> None:
        command = RegisterCommand(**register_payload(photo_data_url=PHOTO_DATA_URL))

        self.assertEqual(command.photo_data_url, PHOTO_DATA_URL)

    def test_empty_photo_becomes_none(self) -> None:
        command = RegisterCommand(**register_payload(photo_data_url="   "))

        self.assertIsNone(command.photo_data_url)

    def test_decodes_valid_photo(self) -> None:
        content, suffix, content_type = _decode_user_photo(PHOTO_DATA_URL)

        self.assertEqual(content, PNG)
        self.assertEqual(suffix, ".png")
        self.assertEqual(content_type, "image/png")

    def test_rejects_non_image_data_url(self) -> None:
        with self.assertRaisesRegex(HTTPException, "PNG, JPG o WEBP"):
            _decode_user_photo("data:text/plain;base64," + base64.b64encode(b"hola").decode("ascii"))

    def test_rejects_invalid_base64(self) -> None:
        with self.assertRaisesRegex(HTTPException, "datos válidos"):
            _decode_user_photo("data:image/png;base64,abc")

    def test_rejects_photo_over_limit(self) -> None:
        oversized = b"x" * (MAX_USER_PHOTO_BYTES + 1)
        data_url = "data:image/png;base64," + base64.b64encode(oversized).decode("ascii")

        with self.assertRaises(HTTPException) as context:
            _decode_user_photo(data_url)

        self.assertEqual(context.exception.status_code, 413)


if __name__ == "__main__":
    unittest.main()
