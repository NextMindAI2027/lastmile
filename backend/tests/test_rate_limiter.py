import os
import unittest
from unittest.mock import patch

from app.core.config import settings
from app.events.middleware import (
    RedisSlidingWindowRateLimiter,
    SlidingWindowRateLimiter,
    build_rate_limiter,
)


class MemoryRateLimiterTests(unittest.TestCase):
    def test_allows_until_limit_and_reports_retry_after(self) -> None:
        limiter = SlidingWindowRateLimiter(limit=2, window_seconds=60)

        self.assertEqual((True, 0), limiter.allow("client:a"))
        self.assertEqual((True, 0), limiter.allow("client:a"))
        allowed, retry_after = limiter.allow("client:a")

        self.assertFalse(allowed)
        self.assertGreaterEqual(retry_after, 1)

    def test_build_uses_memory_without_redis_url(self) -> None:
        with patch.object(settings, "rate_limit_redis_url", ""):
            limiter = build_rate_limiter("test", 2, 60)

        self.assertIsInstance(limiter, SlidingWindowRateLimiter)


@unittest.skipUnless(os.getenv("REDIS_URL"), "Define REDIS_URL para probar el limitador Redis")
class RedisRateLimiterTests(unittest.TestCase):
    def test_redis_limiter_shares_state(self) -> None:
        url = os.environ["REDIS_URL"]
        namespace = f"test-rate-{os.getpid()}"
        limiter = RedisSlidingWindowRateLimiter(url, 2, 60, namespace)
        limiter.ping()

        self.assertEqual((True, 0), limiter.allow("client:a"))
        self.assertEqual((True, 0), limiter.allow("client:a"))
        allowed, retry_after = limiter.allow("client:a")

        self.assertFalse(allowed)
        self.assertGreaterEqual(retry_after, 1)


if __name__ == "__main__":
    unittest.main()
