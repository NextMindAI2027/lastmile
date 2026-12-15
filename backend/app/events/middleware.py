"""Rate limiting y auditoría HTTP para eventos y autenticación."""

from __future__ import annotations

import math
import time
from collections import deque
from threading import Lock

import logging
from uuid import uuid4

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

try:
    from redis import Redis
    from redis.exceptions import RedisError
except ImportError:  # pragma: no cover - dependencia opcional en entornos mínimos
    Redis = None
    RedisError = Exception

from app.auth.security import get_access_token_subject
from app.core.audit import audit_event, get_client_ip
from app.core.config import settings

logger = logging.getLogger(__name__)


_REDIS_RATE_LIMIT_SCRIPT = """
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry = 1
  if oldest[2] then
    retry = math.max(1, math.ceil(window - (now - tonumber(oldest[2]))))
  end
  return {0, retry}
end
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, math.ceil(window) + 1)
return {1, 0}
"""


class SlidingWindowRateLimiter:
    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = Lock()

    def allow(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= cutoff:
                hits.popleft()

            if len(hits) >= self.limit:
                retry_after = max(1, math.ceil(self.window_seconds - (now - hits[0])))
                return False, retry_after

            hits.append(now)
            if len(self._hits) > 10_000:
                self._prune(cutoff)
            return True, 0

    def _prune(self, cutoff: float) -> None:
        stale = [
            key
            for key, hits in self._hits.items()
            if not hits or hits[-1] <= cutoff
        ]
        for key in stale:
            self._hits.pop(key, None)


class RedisSlidingWindowRateLimiter:
    """Limitador compartido entre workers usando sorted sets de Redis."""

    def __init__(self, url: str, limit: int, window_seconds: int, namespace: str) -> None:
        if Redis is None:
            raise RuntimeError("redis no está instalado")
        self.limit = limit
        self.window_seconds = window_seconds
        self.namespace = namespace
        self._client = Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=1,
            socket_timeout=1,
        )
        self._script = self._client.register_script(_REDIS_RATE_LIMIT_SCRIPT)
        self._fallback = SlidingWindowRateLimiter(limit, window_seconds)

    def ping(self) -> None:
        self._client.ping()

    def allow(self, key: str) -> tuple[bool, int]:
        try:
            allowed, retry_after = self._script(
                keys=[f"{self.namespace}:{key}"],
                args=[
                    time.time(),
                    self.window_seconds,
                    self.limit,
                    uuid4().hex,
                ],
            )
            return bool(int(allowed)), int(retry_after)
        except Exception:
            logger.warning(
                "Redis no disponible para rate limiting; usando fallback en memoria",
                exc_info=True,
            )
            return self._fallback.allow(key)


def build_rate_limiter(namespace: str, limit: int, window_seconds: int):
    url = settings.rate_limit_redis_url.strip()
    if url and Redis is not None:
        limiter = RedisSlidingWindowRateLimiter(url, limit, window_seconds, namespace)
        try:
            limiter.ping()
            logger.info("Rate limiting compartido activo en Redis (%s)", namespace)
            return limiter
        except Exception:
            logger.warning(
                "No fue posible conectar a Redis para rate limiting; usando memoria",
                exc_info=True,
            )
    elif url and Redis is None:
        logger.warning(
            "RATE_LIMIT_REDIS_URL está configurado pero redis no está instalado; usando memoria"
        )
    return SlidingWindowRateLimiter(limit, window_seconds)


def _events_prefix() -> str:
    return f"{settings.api_v1_prefix.rstrip('/')}/events"


def _is_events_path(path: str) -> bool:
    prefix = _events_prefix()
    normalized = path.rstrip("/") or "/"
    return normalized == prefix or normalized.startswith(f"{prefix}/")


def _auth_prefix() -> str:
    return f"{settings.api_v1_prefix.rstrip('/')}/auth"


_AUTH_RATE_LIMITED_ENDPOINTS = {
    "login": "login",
    "register": "register",
    "select-profile": "select-profile",
    "change-password": "change-password",
    "forgot-password": "forgot-password",
    "reset-password": "reset-password",
}


def _auth_category(path: str) -> str | None:
    prefix = _auth_prefix()
    normalized = path.rstrip("/") or "/"
    if not normalized.startswith(f"{prefix}/"):
        return None
    suffix = normalized[len(prefix) + 1:]
    return _AUTH_RATE_LIMITED_ENDPOINTS.get(suffix)


def _request_auth(request: Request) -> tuple[str, str | None]:
    authorization = request.headers.get("authorization", "")
    if authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        return "bearer", get_access_token_subject(token)
    if request.headers.get("x-service-token") is not None:
        return "service", None
    return "none", None


def _outcome(status_code: int) -> str:
    if status_code < 400:
        return "success"
    return {
        401: "unauthenticated",
        403: "forbidden",
        404: "not_found",
        409: "conflict",
        422: "invalid",
        429: "rate_limited",
    }.get(status_code, "error" if status_code >= 500 else "failure")


class EventsGuardMiddleware(BaseHTTPMiddleware):
    def __init__(self, app) -> None:
        super().__init__(app)
        self._limiter = build_rate_limiter(
            "events",
            settings.events_rate_limit_requests,
            settings.events_rate_limit_window_seconds,
        )
        self._auth_limiter = build_rate_limiter(
            "auth",
            settings.auth_rate_limit_requests,
            settings.auth_rate_limit_window_seconds,
        )

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return await call_next(request)

        if _is_events_path(request.url.path):
            return await self._dispatch_events(request, call_next)

        auth_category = _auth_category(request.url.path)
        if auth_category is not None:
            return await self._dispatch_auth(request, call_next, auth_category)

        return await call_next(request)

    async def _dispatch_auth(self, request: Request, call_next, category: str):
        client_ip = get_client_ip(request)
        allowed, retry_after = self._auth_limiter.allow(f"{client_ip}:auth:{category}")
        if not allowed:
            audit_event(
                action="auth.http",
                outcome="rate_limited",
                method=request.method,
                path=request.url.path,
                status_code=429,
                client_ip=client_ip,
                retry_after=retry_after,
            )
            return JSONResponse(
                status_code=429,
                content={"detail": "Demasiados intentos. Intenta de nuevo más tarde."},
                headers={"Retry-After": str(retry_after)},
            )
        return await call_next(request)

    async def _dispatch_events(self, request: Request, call_next):
        started_at = time.perf_counter()
        client_ip = get_client_ip(request)
        auth_type, actor_id = _request_auth(request)
        category = "read" if request.method in {"GET", "HEAD"} else "write"
        allowed, retry_after = self._limiter.allow(f"{client_ip}:{category}")

        if not allowed:
            audit_event(
                action="events.http",
                outcome="rate_limited",
                method=request.method,
                path=request.url.path,
                status_code=429,
                duration_ms=round((time.perf_counter() - started_at) * 1000, 2),
                client_ip=client_ip,
                auth_type=auth_type,
                actor_id=actor_id,
                retry_after=retry_after,
            )
            return JSONResponse(
                status_code=429,
                content={"detail": "Demasiadas solicitudes. Intenta de nuevo más tarde."},
                headers={"Retry-After": str(retry_after)},
            )

        try:
            response = await call_next(request)
        except Exception:
            audit_event(
                action="events.http",
                outcome="error",
                method=request.method,
                path=request.url.path,
                status_code=500,
                duration_ms=round((time.perf_counter() - started_at) * 1000, 2),
                client_ip=client_ip,
                auth_type=auth_type,
                actor_id=actor_id,
            )
            raise

        audit_event(
            action="events.http",
            outcome=_outcome(response.status_code),
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=round((time.perf_counter() - started_at) * 1000, 2),
            client_ip=client_ip,
            auth_type=auth_type,
            actor_id=actor_id,
            user_agent=request.headers.get("user-agent", "")[:200],
        )
        return response
