import unittest
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.shipments.qr import (
    QR_TTL_SECONDS,
    ensure_qr_fresh,
    ensure_qr_token,
    issue_qr_token,
    qr_expired,
    qr_token_hash,
)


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

    def test_issued_token_matches_hash_and_expires(self) -> None:
        now = datetime.now(timezone.utc)
        token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
        self.assertEqual(qr_token_hash(token), token_hash)
        self.assertEqual(now + timedelta(seconds=QR_TTL_SECONDS), expires_at)
        ensure_qr_token(
            token=token,
            stored_hash=token_hash,
            expires_at=expires_at,
            used_at=None,
            label="QR de prueba",
            now=issued_at + timedelta(minutes=1),
        )

    def test_token_rejects_wrong_used_and_expired_values(self) -> None:
        now = datetime.now(timezone.utc)
        token, token_hash, _, expires_at = issue_qr_token(now=now)
        with self.assertRaises(HTTPException):
            ensure_qr_token(
                token="token-incorrecto",
                stored_hash=token_hash,
                expires_at=expires_at,
                used_at=None,
                now=now,
            )
        with self.assertRaises(HTTPException):
            ensure_qr_token(
                token=token,
                stored_hash=token_hash,
                expires_at=expires_at,
                used_at=now,
                now=now,
            )
        with self.assertRaises(HTTPException):
            ensure_qr_token(
                token=token,
                stored_hash=token_hash,
                expires_at=expires_at,
                used_at=None,
                now=expires_at + timedelta(seconds=1),
            )


if __name__ == "__main__":
    unittest.main()
