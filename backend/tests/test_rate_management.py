from __future__ import annotations

import unittest
from copy import deepcopy
from unittest.mock import patch
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.main import app
from app.profiles.models import Profile, ProfilePermission
from app.rates.models import RateManagementSettings

ADMIN_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
ADMIN = AuthenticatedUser(
    id=str(ADMIN_ID),
    email="admin@example.com",
    name="Admin",
    role="administrador",
    is_admin=True,
)

EMPTY_CATEGORIES = {
    "comision": [],
    "vas": [],
    "suscripcion": [],
    "publicidad": [],
}


def make_state() -> dict:
    return {
        "data": {
            "empresarial": {
                "freemium": deepcopy(EMPTY_CATEGORIES),
                "premium": deepcopy(EMPTY_CATEGORIES),
            },
            "personal": {
                "freemium": deepcopy(EMPTY_CATEGORIES),
                "premium": deepcopy(EMPTY_CATEGORIES),
            },
        },
        "currency": {
            "currency": "COP",
            "trm": 4000,
            "trmSource": "manual",
            "trmLastUpdate": None,
        },
        "projections": {"comision|tariff-1": 25},
        "checked": ["empresarial|premium|comision|tariff-1"],
        "assignments": {"user-1": ["comision|tariff-1"]},
        "defaultRates": [
            {
                "id": "dr-personal-premium-comision-envio-estandar",
                "usage": "personal",
                "account": "premium",
                "category": "comision",
                "tariffName": "Envío estándar",
            }
        ],
    }


class RateManagementPersistenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Profile.__table__.create(self.engine)
        ProfilePermission.__table__.create(self.engine)
        RateManagementSettings.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        from datetime import datetime, timezone
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add(Profile(
                code="administrador",
                database_role="admin",
                display_name="Administrador",
                description="Administrador",
                is_active=True,
                created_at=now,
            ))
            db.add_all([
                ProfilePermission(
                    profile_code="administrador",
                    permission_code="rate:read",
                    description="Consultar tarifas",
                ),
                ProfilePermission(
                    profile_code="administrador",
                    permission_code="rate:manage",
                    description="Gestionar tarifas",
                ),
            ])
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: ADMIN
        patcher = patch("app.rates.router.audit_event")
        patcher.start()
        self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_returns_unconfigured_when_no_settings_exist(self) -> None:
        response = self.client.get("/api/v1/admin/rates")

        self.assertEqual(200, response.status_code, response.text)
        self.assertFalse(response.json()["configured"])
        self.assertIsNone(response.json()["state"])

    def test_saves_and_reads_full_configuration(self) -> None:
        state = make_state()

        saved = self.client.put("/api/v1/admin/rates", json=state)

        self.assertEqual(200, saved.status_code, saved.text)
        body = saved.json()
        self.assertTrue(body["configured"])
        self.assertEqual(state["projections"], body["state"]["projections"])
        self.assertEqual(state["defaultRates"], body["state"]["defaultRates"])
        self.assertEqual(state["currency"], body["state"]["currency"])
        self.assertEqual(str(ADMIN_ID), body["updated_by"])

        loaded = self.client.get("/api/v1/admin/rates")
        self.assertEqual(200, loaded.status_code, loaded.text)
        self.assertEqual(body["state"], loaded.json()["state"])

        with self.Session() as db:
            rows = db.scalars(select(RateManagementSettings)).all()
            self.assertEqual(1, len(rows))
            self.assertEqual(1, rows[0].id)
            self.assertEqual(1, rows[0].schema_version)

    def test_save_is_singleton_and_updates_existing_row(self) -> None:
        first = make_state()
        second = make_state()
        second["currency"]["trm"] = 4100

        self.assertEqual(200, self.client.put("/api/v1/admin/rates", json=first).status_code)
        self.assertEqual(200, self.client.put("/api/v1/admin/rates", json=second).status_code)

        with self.Session() as db:
            count = db.scalar(select(func.count()).select_from(RateManagementSettings))
            row = db.get(RateManagementSettings, 1)
            self.assertEqual(1, count)
            self.assertEqual(4100, row.state["currency"]["trm"])

    def test_non_admin_cannot_read_or_write_settings(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id="user-1",
            email="user@example.com",
            name="Usuario",
            role="remitente",
            is_admin=False,
        )

        self.assertEqual(403, self.client.get("/api/v1/admin/rates").status_code)
        self.assertEqual(
            403,
            self.client.put("/api/v1/admin/rates", json=make_state()).status_code,
        )

    def test_saves_and_reads_free_usage_limits_per_tariff(self) -> None:
        state = make_state()
        state["data"]["personal"]["premium"]["vas"] = [
            {
                "id": "vas-tracking",
                "name": "Tracking del envío",
                "value": 0.5,
                "type": "fijo",
                "desc": "Seguimiento",
                "active": True,
                "freeLimit": 4,
            },
            {
                "id": "vas-docs",
                "name": "Gestión de documentos adjuntos",
                "value": 0.75,
                "type": "fijo",
                "desc": "Documentos",
                "active": True,
                "freeLimit": 0,
            },
        ]
        state["assignments"] = {"user-1": ["vas|vas-tracking"]}

        saved = self.client.put("/api/v1/admin/rates", json=state)
        self.assertEqual(200, saved.status_code, saved.text)
        tariffs = saved.json()["state"]["data"]["personal"]["premium"]["vas"]
        self.assertEqual(4, tariffs[0]["freeLimit"])
        self.assertEqual(0, tariffs[1]["freeLimit"])

        loaded = self.client.get("/api/v1/admin/rates")
        self.assertEqual(200, loaded.status_code, loaded.text)
        self.assertEqual(4, loaded.json()["state"]["data"]["personal"]["premium"]["vas"][0]["freeLimit"])

    def test_authenticated_user_reads_assigned_and_default_tariffs(self) -> None:
        state = make_state()
        state["data"]["empresarial"]["premium"]["comision"] = [
            {
                "id": "freight-4",
                "name": "Envío estándar",
                "value": 0.04,
                "type": "porcentaje",
                "desc": "4% del valor del flete",
                "active": True,
                "freeLimit": 2,
            },
            {
                "id": "fixed-500",
                "name": "Tarifa fija",
                "value": 500,
                "type": "fijo",
                "desc": "Valor fijo",
                "active": False,
                "freeLimit": 2,
            },
        ]
        state["assignments"] = {
            "premium-user": ["comision|freight-4", "comision|inexistente"],
        }
        state["defaultRates"] = [
            {
                "id": "dr-empresarial-premium-comision-fija",
                "usage": "empresarial",
                "account": "premium",
                "category": "comision",
                "tariffName": "Tarifa fija",
            }
        ]
        saved = self.client.put("/api/v1/admin/rates", json=state)
        self.assertEqual(200, saved.status_code, saved.text)

        premium_user = AuthenticatedUser(
            id="premium-user",
            email="premium@example.com",
            name="Premium",
            role="remitente",
            usage_type="empresarial",
            account_type="Premium",
            account_type_id=2,
        )
        app.dependency_overrides[get_current_user] = lambda: premium_user
        assigned = self.client.get("/api/v1/account/rates")
        self.assertEqual(200, assigned.status_code, assigned.text)
        assigned_body = assigned.json()
        self.assertTrue(assigned_body["configured"])
        self.assertEqual("empresarial", assigned_body["usage"])
        self.assertEqual("premium", assigned_body["account"])
        self.assertEqual("COP", assigned_body["currency"])
        self.assertEqual(4000, assigned_body["trm"])
        self.assertEqual(1, len(assigned_body["items"]))
        self.assertEqual("freight-4", assigned_body["items"][0]["id"])
        self.assertEqual("comision", assigned_body["items"][0]["category"])
        self.assertEqual("assigned", assigned_body["items"][0]["source"])
        self.assertEqual(0.04, assigned_body["items"][0]["value"])
        self.assertEqual("porcentaje", assigned_body["items"][0]["type"])

        default_user = AuthenticatedUser(
            id="default-user",
            email="default@example.com",
            name="Default",
            role="transportista",
            usage_type="empresarial",
            account_type="Premium",
            account_type_id=2,
        )
        app.dependency_overrides[get_current_user] = lambda: default_user
        defaulted = self.client.get("/api/v1/account/rates")
        self.assertEqual(200, defaulted.status_code, defaulted.text)
        default_body = defaulted.json()
        self.assertEqual(1, len(default_body["items"]))
        self.assertEqual("fixed-500", default_body["items"][0]["id"])
        self.assertEqual("default", default_body["items"][0]["source"])
        self.assertFalse(default_body["items"][0]["active"])

        freemium_user = AuthenticatedUser(
            id="free-user",
            email="free@example.com",
            name="Free",
            role="receptor",
            usage_type="personal",
            account_type="Freemium",
            account_type_id=1,
        )
        app.dependency_overrides[get_current_user] = lambda: freemium_user
        freemium = self.client.get("/api/v1/account/rates")
        self.assertEqual(200, freemium.status_code, freemium.text)
        freemium_body = freemium.json()
        self.assertEqual("freemium", freemium_body["account"])
        self.assertEqual("personal", freemium_body["usage"])
        self.assertEqual([], freemium_body["items"])

    def test_account_rates_without_settings_returns_empty(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id="user-sin-config",
            email="sinconfig@example.com",
            name="Sin Config",
            role="remitente",
            usage_type="personal",
            account_type="Premium",
            account_type_id=2,
        )
        response = self.client.get("/api/v1/account/rates")
        self.assertEqual(200, response.status_code, response.text)
        body = response.json()
        self.assertFalse(body["configured"])
        self.assertEqual("premium", body["account"])
        self.assertEqual("personal", body["usage"])
        self.assertEqual([], body["items"])

    def test_rejects_invalid_state(self) -> None:
        state = make_state()
        state["currency"]["trm"] = 0

        response = self.client.put("/api/v1/admin/rates", json=state)

        self.assertEqual(422, response.status_code)


if __name__ == "__main__":
    unittest.main()
