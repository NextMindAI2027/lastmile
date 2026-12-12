import unittest
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.shipments.qr import QR_TTL_SECONDS, ensure_qr_fresh, qr_expired


class QrTtlTests(unittest.TestCase):
    def test_ttl_is_fifteen_minutes(self) -> None:
        self.assertEqual(900, QR_TTL_SECONDS)

    def test_fresh_qr_is_accepted(self) -> None:
        now = datetime.now(timezone.utc)
        self.assertFalse(qr_expired(now - timedelta(minutes=14, seconds=59), now=now))
        ensure_qr_fresh(now - timedelta(minutes=14), label="QR de prueba", now=now)

    def test_expired_qr_is_rejected(self) -> None:
        now = datetime.now(timezone.utc)
        self.assertTrue(qr_expired(now - timedelta(minutes=15, seconds=1), now=now))
        with self.assertRaises(HTTPException) as context:
            ensure_qr_fresh(now - timedelta(minutes=16), label="QR de prueba", now=now)
        self.assertEqual(409, context.exception.status_code)
        self.assertIn("15 minutos", str(context.exception.detail))

    def test_naive_timestamp_is_treated_as_utc(self) -> None:
        now = datetime.now(timezone.utc)
        naive = (now - timedelta(minutes=16)).replace(tzinfo=None)
        self.assertTrue(qr_expired(naive, now=now))


if __name__ == "__main__":
    unittest.main()
