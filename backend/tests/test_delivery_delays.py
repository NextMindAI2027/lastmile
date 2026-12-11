from datetime import datetime, timedelta, timezone
import unittest

from app.shipments.durations import (
    delivery_delay_seconds,
    parse_estimated_duration_seconds,
    split_delay,
)


class DeliveryDelayTests(unittest.TestCase):
    def test_late_delivery_returns_seconds(self) -> None:
        desired = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)
        actual = desired + timedelta(days=1, hours=2, minutes=30)
        self.assertEqual(delivery_delay_seconds(desired, actual), 95400)

    def test_on_time_delivery_is_not_a_delay(self) -> None:
        desired = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)
        self.assertIsNone(delivery_delay_seconds(desired, desired))
        self.assertIsNone(delivery_delay_seconds(desired, desired - timedelta(minutes=5)))

    def test_missing_dates_are_not_delays(self) -> None:
        now = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)
        self.assertIsNone(delivery_delay_seconds(None, now))
        self.assertIsNone(delivery_delay_seconds(now, None))

    def test_split_delay_into_days_hours_minutes(self) -> None:
        self.assertEqual(split_delay(0), (0, 0, 0))
        self.assertEqual(split_delay(59), (0, 0, 0))
        self.assertEqual(split_delay(60), (0, 0, 1))
        self.assertEqual(split_delay(3661), (0, 1, 1))
        self.assertEqual(split_delay(90061), (1, 1, 1))

    def test_parse_estimated_duration(self) -> None:
        self.assertEqual(parse_estimated_duration_seconds("2 horas"), 2 * 3600)
        self.assertEqual(
            parse_estimated_duration_seconds("1 día 2 horas 30 minutos"),
            86400 + 2 * 3600 + 30 * 60,
        )
        self.assertEqual(parse_estimated_duration_seconds("3"), 3 * 3600)
        self.assertIsNone(parse_estimated_duration_seconds(""))
        self.assertIsNone(parse_estimated_duration_seconds(None))


if __name__ == "__main__":
    unittest.main()
