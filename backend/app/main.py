import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.admin.router import router as admin_router
from app.auth.bootstrap import ensure_admin_user
from app.auth.router import router as auth_router
from app.chat.router import router as chat_router
from app.chatbot.router import admin_router as chatbot_admin_router
from app.chatbot.router import router as chatbot_router
from app.commissions.router import admin_router as commissions_admin_router
from app.commissions.router import router as commissions_router
from app.core.config import settings
from app.core.request_id import RequestIdMiddleware
from app.core.security_headers import SecurityHeadersMiddleware
from app.core.version import get_version_info
from app.db.session import SessionLocal
from app.events.middleware import EventsGuardMiddleware
from app.events.router import router as events_router
from app.geo.router import router as geo_router
from app.incidents.router import router as incidents_router
from app.incidents.support_router import router as incident_support_router
from app.locations.router import router as locations_router
from app.notifications.router import router as notifications_router
from app.profiles.router import router as profiles_router
from app.rates.router import (
    account_router as account_rates_router,
    router as rates_router,
)
from app.ratings.router import router as ratings_router
from app.shipments.expiry import expire_overdue_shipments
from app.shipments.overdue_incidents import generate_overdue_transit_incidents
from app.shipments.router import bids_router, router as shipments_router
from app.shipping_routes.router import router as shipping_routes_router
from app.support.router import admin_router as support_admin_router
from app.support.router import router as support_router
from app.system_settings.router import (
    menu_router as menu_router,
    router as system_settings_router,
)
from app.system_settings.service import load_stored_runtime_settings

logger = logging.getLogger(__name__)


async def _expiry_worker() -> None:
    while True:
        await asyncio.sleep(settings.expiry_check_interval_seconds)
        try:
            with SessionLocal() as db:
                expired = expire_overdue_shipments(db)
            if expired:
                logger.info("Envíos marcados como vencidos por el job periódico: %s", expired)
        except Exception:
            logger.exception("No fue posible ejecutar el job de expiración de envíos")
        try:
            with SessionLocal() as db:
                overdue = generate_overdue_transit_incidents(db)
            if overdue:
                logger.info(
                    "Incidentes por entrega excedida generados por el job periódico: %s",
                    overdue,
                )
        except Exception:
            logger.exception("No fue posible validar entregas estimadas excedidas")


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        with SessionLocal() as db:
            ensure_admin_user(db)
    except Exception:
        logger.exception("No fue posible crear o verificar el administrador inicial")

    try:
        with SessionLocal() as db:
            load_stored_runtime_settings(db)
    except Exception:
        logger.exception("No fue posible cargar la configuración del sistema")

    try:
        with SessionLocal() as db:
            expired = expire_overdue_shipments(db)
    except Exception:
        logger.exception("No fue posible marcar los envíos vencidos al iniciar")
    else:
        if expired:
            logger.info("Envíos marcados como vencidos al iniciar: %s", expired)

    try:
        with SessionLocal() as db:
            overdue = generate_overdue_transit_incidents(db)
    except Exception:
        logger.exception("No fue posible validar entregas estimadas excedidas al iniciar")
    else:
        if overdue:
            logger.info("Incidentes por entrega excedida generados al iniciar: %s", overdue)

    expiry_task = asyncio.create_task(_expiry_worker())
    try:
        yield
    finally:
        expiry_task.cancel()
        with suppress(asyncio.CancelledError):
            await expiry_task


def create_app() -> FastAPI:
    docs_enabled = not settings.is_production
    version_info = get_version_info()
    application = FastAPI(
        title=settings.app_name,
        version=version_info.version,
        lifespan=lifespan,
        docs_url="/docs" if docs_enabled else None,
        redoc_url="/redoc" if docs_enabled else None,
        openapi_url="/openapi.json" if docs_enabled else None,
    )
    application.add_middleware(EventsGuardMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Service-Token"],
        expose_headers=["Idempotency-Replayed", "Retry-After", "X-Request-ID"],
    )
    application.add_middleware(SecurityHeadersMiddleware)
    application.add_middleware(RequestIdMiddleware)
    application.include_router(auth_router, prefix=settings.api_v1_prefix)
    application.include_router(commissions_router, prefix=settings.api_v1_prefix)
    application.include_router(commissions_admin_router, prefix=settings.api_v1_prefix)
    application.include_router(locations_router, prefix=settings.api_v1_prefix)
    application.include_router(notifications_router, prefix=settings.api_v1_prefix)
    application.include_router(shipments_router, prefix=settings.api_v1_prefix)
    application.include_router(bids_router, prefix=settings.api_v1_prefix)
    application.include_router(profiles_router, prefix=settings.api_v1_prefix)
    application.include_router(rates_router, prefix=settings.api_v1_prefix)
    application.include_router(account_rates_router, prefix=settings.api_v1_prefix)
    application.include_router(events_router, prefix=settings.api_v1_prefix)
    application.include_router(geo_router, prefix=settings.api_v1_prefix)
    application.include_router(ratings_router, prefix=settings.api_v1_prefix)
    application.include_router(chat_router, prefix=settings.api_v1_prefix)
    application.include_router(chatbot_router, prefix=settings.api_v1_prefix)
    application.include_router(chatbot_admin_router, prefix=settings.api_v1_prefix)
    application.include_router(incidents_router, prefix=settings.api_v1_prefix)
    application.include_router(incident_support_router, prefix=settings.api_v1_prefix)
    application.include_router(admin_router, prefix=settings.api_v1_prefix)
    application.include_router(system_settings_router, prefix=settings.api_v1_prefix)
    application.include_router(menu_router, prefix=settings.api_v1_prefix)
    application.include_router(shipping_routes_router, prefix=settings.api_v1_prefix)
    application.include_router(support_router, prefix=settings.api_v1_prefix)
    application.include_router(support_admin_router, prefix=settings.api_v1_prefix)

    @application.get("/health", tags=["salud"])
    def health():
        current = get_version_info()
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": current.version,
            "build_date": current.build_date,
        }

    return application


app = create_app()
