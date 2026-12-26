from __future__ import annotations

import json
import unittest
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.models import AccountType, AppUser, UserRegistrationLocation
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.commissions.models import CommissionAccount
from app.db.session import get_db
from app.events.models import StoredEvent
from app.geo import service
from app.geo.models import GeolocationZone, UserGeolocationZone
from app.locations.models import City, Country
from app.main import app
from app.profiles.models import Profile
from app.referrals.models import UserReferral

GEOJSON_PATH = Path(__file__).resolve().parents[2] / "PuenteNacional.geojson"


def geojson_payload() -> dict:
    return json.loads(GEOJSON_PATH.read_text(encoding="utf-8"))


def make_app_user(
    user_id: UUID,
    *,
    name: str,
    email: str,
    role: str = "remitente",
    address: str = "",
) -> AppUser:
    now = datetime.now(UTC)
    return AppUser(
        id=user_id,
        email=email,
        name=name,
        password_hash="x",
        role=role,
        company="",
        phone="",
        address=address,
        bc_node_id="",
        public_key_b64="",
        rating_avg=Decimal("0.00"),
        rating_count=0,
        is_active=True,
        is_staff=role == "administrador",
        is_superuser=role == "administrador",
        is_verified=True,
        usage_type="personal",
        created_at=now,
        updated_at=now,
    )


def add_registration_location(
    db,
    user_id: UUID,
    latitude: float,
    longitude: float,
) -> None:
    now = datetime.now(UTC)
    db.add(
        UserRegistrationLocation(
            id=uuid4(),
            user_id=user_id,
            latitude=Decimal(str(latitude)),
            longitude=Decimal(str(longitude)),
            accuracy_m=None,
            captured_at=now,
            created_at=now,
        )
    )


class GeolocationZoneServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            UserRegistrationLocation.__table__,
            GeolocationZone.__table__,
            UserGeolocationZone.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.inside_one = uuid4()
        self.inside_two = uuid4()
        self.outside = uuid4()
        self.no_location = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(
                        self.inside_one,
                        name="Usuario Puente Uno",
                        email="puente1@example.com",
                        address="Calle 1 # 2-3, Puente Nacional, Santander",
                    ),
                    make_app_user(
                        self.inside_two,
                        name="Usuario Puente Dos",
                        email="puente2@example.com",
                        role="transportista",
                        address="Calle 4 # 5-6, Puente Nacional, Santander",
                    ),
                    make_app_user(
                        self.outside,
                        name="Usuario Bogotá",
                        email="bogota@example.com",
                        address="Calle 7 # 8-9, Bogotá D.C., Cundinamarca",
                    ),
                    make_app_user(
                        self.no_location,
                        name="Usuario Sin Ubicación",
                        email="sinubicacion@example.com",
                        address="Calle 10 # 11-12, Bogotá D.C., Cundinamarca",
                    ),
                ]
            )
            add_registration_location(db, self.inside_one, 5.8733, -73.7406)
            add_registration_location(db, self.inside_two, 5.8, -73.7)
            add_registration_location(db, self.outside, 4.711, -74.0721)
            db.commit()

    def test_point_in_local_polygon_handles_polygon_and_outside_points(self) -> None:
        polygon = service.setLocalPolygon("PuenteNacional.geojson")
        self.assertTrue(service.point_in_local_polygon(polygon, 5.8733, -73.7406))
        self.assertTrue(service.point_in_local_polygon(polygon, 5.8, -73.7))
        self.assertFalse(service.point_in_local_polygon(polygon, 4.711, -74.0721))

    def test_create_geolocation_zone_assigns_registered_users_inside_polygon(self) -> None:
        with self.Session() as db:
            zone, assigned_user_ids = service.create_geolocation_zone(
                db,
                geojson_payload(),
                filename="PuenteNacional.geojson",
                department="Santander",
                city="Puente Nacional",
            )
            db.commit()
            self.assertEqual("Puente Nacional", zone.name)
            self.assertEqual("PuenteNacional.geojson", zone.filename)
            self.assertEqual("Santander", zone.department)
            self.assertEqual("Puente Nacional", zone.city)
            self.assertEqual("Polygon", zone.geometry_type)
            self.assertEqual("Polygon", zone.geojson["type"])
            self.assertEqual(1, len(zone.geojson["coordinates"]))
            self.assertEqual({self.inside_one, self.inside_two}, set(assigned_user_ids))
            assignments = db.scalars(
                select(UserGeolocationZone).where(UserGeolocationZone.zone_id == zone.id)
            ).all()
            self.assertEqual(
                {self.inside_one, self.inside_two},
                {assignment.user_id for assignment in assignments},
            )
            users = service.get_geolocation_zone_users(db, [zone.id])[zone.id]
            self.assertEqual({"Usuario Puente Uno", "Usuario Puente Dos"}, {u.name for u in users})
            self.assertEqual(
                "transportista",
                next(u.role for u in users if u.id == self.inside_two),
            )
            self.assertTrue(service.get_user_geolocation_zones(db, self.inside_one))
            self.assertFalse(service.get_user_geolocation_zones(db, self.outside))
            inside_is_local = db.scalar(
                select(AppUser.islocal).where(AppUser.id == self.inside_one)
            )
            outside_is_local = db.scalar(
                select(AppUser.islocal).where(AppUser.id == self.outside)
            )
            self.assertTrue(inside_is_local)
            self.assertFalse(outside_is_local)

    def test_zone_creation_filters_users_by_department_and_city(self) -> None:
        with self.Session() as db:
            wrong_location = uuid4()
            db.add(
                make_app_user(
                    wrong_location,
                    name="Usuario Mismo Polígono Otra Ciudad",
                    email="otra-ciudad@example.com",
                    address="Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                )
            )
            add_registration_location(db, wrong_location, 5.8733, -73.7406)
            db.commit()
            zone, assigned_user_ids = service.create_geolocation_zone(
                db,
                geojson_payload(),
                filename="PuenteNacional.geojson",
                department="Santander",
                city="Puente Nacional",
            )
            db.commit()
            self.assertEqual({self.inside_one, self.inside_two}, set(assigned_user_ids))
            self.assertNotIn(wrong_location, assigned_user_ids)
            self.assertEqual("Santander", zone.department)
            wrong_is_local = db.scalar(select(AppUser.islocal).where(AppUser.id == wrong_location))
            self.assertFalse(wrong_is_local)

    def test_new_user_location_is_assigned_to_existing_zone(self) -> None:
        with self.Session() as db:
            zone, _ = service.create_geolocation_zone(
                db,
                geojson_payload(),
                filename="PuenteNacional.geojson",
                name="Zona Puente Nacional",
                department="Santander",
                city="Puente Nacional",
            )
            db.commit()
            new_inside = uuid4()
            new_outside = uuid4()
            new_same_polygon_wrong_city = uuid4()
            db.add_all(
                [
                    make_app_user(
                        new_inside,
                        name="Nuevo Dentro",
                        email="dentro@example.com",
                        address="Calle 1 # 2-3, Puente Nacional, Santander",
                    ),
                    make_app_user(
                        new_outside,
                        name="Nuevo Fuera",
                        email="fuera@example.com",
                        address="Calle 1 # 2-3, Medellín, Antioquia",
                    ),
                    make_app_user(
                        new_same_polygon_wrong_city,
                        name="Nuevo Otra Ciudad",
                        email="otra-ciudad@example.com",
                        address="Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
                    ),
                ]
            )
            add_registration_location(db, new_inside, 5.85, -73.73)
            add_registration_location(db, new_outside, 6.25, -75.56)
            add_registration_location(db, new_same_polygon_wrong_city, 5.85, -73.73)
            db.commit()
            self.assertEqual(
                [zone.id],
                service.assign_geolocation_zones_for_user_location(
                    db,
                    new_inside,
                    5.85,
                    -73.73,
                    department="Santander",
                    city="Puente Nacional",
                ),
            )
            self.assertEqual(
                [],
                service.assign_geolocation_zones_for_user_location(
                    db,
                    new_outside,
                    6.25,
                    -75.56,
                    department="Antioquia",
                    city="Medellín",
                ),
            )
            self.assertEqual(
                [],
                service.assign_geolocation_zones_for_user_location(
                    db,
                    new_same_polygon_wrong_city,
                    5.85,
                    -73.73,
                    department="Cundinamarca",
                    city="Bogotá D.C.",
                ),
            )
            db.commit()
            inside_assignments = db.scalars(
                select(UserGeolocationZone).where(
                    UserGeolocationZone.user_id == new_inside
                )
            ).all()
            outside_assignments = db.scalars(
                select(UserGeolocationZone).where(
                    UserGeolocationZone.user_id == new_outside
                )
            ).all()
            self.assertEqual([zone.id], [item.zone_id for item in inside_assignments])
            self.assertEqual([], list(outside_assignments))


class GeolocationZoneEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            UserRegistrationLocation.__table__,
            GeolocationZone.__table__,
            UserGeolocationZone.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.admin_id = uuid4()
        self.user_id = uuid4()
        with self.Session() as db:
            db.add_all(
                [
                    make_app_user(
                        self.admin_id,
                        name="Administrador Geo",
                        email="admin-geo@example.com",
                        role="administrador",
                    ),
                    make_app_user(
                        self.user_id,
                        name="Remitente Geo",
                        email="remitente-geo@example.com",
                        address="Calle 1 # 2-3, Puente Nacional, Santander",
                    ),
                ]
            )
            add_registration_location(db, self.user_id, 5.8733, -73.7406)
            db.commit()
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=str(self.admin_id),
            email="admin-geo@example.com",
            name="Administrador Geo",
            role="administrador",
            is_admin=True,
        )

    def _override_db(self):
        with self.Session() as db:
            yield db

    def test_create_list_and_get_zone_users_through_api(self) -> None:
        content = GEOJSON_PATH.read_bytes()
        response = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("PuenteNacional.geojson", content, "application/geo+json")},
            data={
                "name": "Zona Puente API",
                "department": "Santander",
                "city": "Puente Nacional",
            },
        )
        self.assertEqual(201, response.status_code, response.text)
        body = response.json()
        self.assertEqual("Zona Puente API", body["name"])
        self.assertEqual("Santander", body["department"])
        self.assertEqual("Puente Nacional", body["city"])
        self.assertEqual("Polygon", body["geometry_type"])
        self.assertEqual(1, body["assigned_count"])
        self.assertEqual("Remitente Geo", body["assigned_users"][0]["name"])
        zone_id = body["id"]

        listed = self.client.get("/api/v1/geo/geolocation-zones")
        self.assertEqual(200, listed.status_code, listed.text)
        self.assertEqual(1, len(listed.json()))
        self.assertEqual(zone_id, listed.json()[0]["id"])

        users = self.client.get(f"/api/v1/geo/geolocation-zones/{zone_id}/users")
        self.assertEqual(200, users.status_code, users.text)
        self.assertEqual(["remitente-geo@example.com"], [item["email"] for item in users.json()])

    def test_rejects_non_geojson_and_invalid_payloads(self) -> None:
        bad_extension = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("zona.json", b"{}", "application/json")},
        )
        self.assertEqual(422, bad_extension.status_code)
        invalid_json = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("rota.geojson", b"{no-json", "application/geo+json")},
        )
        self.assertEqual(422, invalid_json.status_code)
        point_payload = json.dumps({"type": "Point", "coordinates": [0, 0]}).encode()
        invalid_geometry = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("punto.geojson", point_payload, "application/geo+json")},
        )
        self.assertEqual(422, invalid_geometry.status_code)
        valid_payload = json.dumps(geojson_payload()).encode()
        missing_location = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("PuenteNacional.geojson", valid_payload, "application/geo+json")},
        )
        self.assertEqual(422, missing_location.status_code)
        invalid_department = self.client.post(
            "/api/v1/geo/geolocation-zones",
            files={"file": ("PuenteNacional.geojson", valid_payload, "application/geo+json")},
            data={"department": "Departamento inventado", "city": "Puente Nacional"},
        )
        self.assertEqual(422, invalid_department.status_code)


class GeolocationZoneRegistrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            Profile.__table__,
            AccountType.__table__,
            Country.__table__,
            City.__table__,
            AppUser.__table__,
            UserRegistrationLocation.__table__,
            CommissionAccount.__table__,
            StoredEvent.__table__,
            UserReferral.__table__,
            GeolocationZone.__table__,
            UserGeolocationZone.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        now = datetime.now(UTC)
        with self.Session() as db:
            db.add_all(
                [
                    Profile(
                        code="remitente",
                        database_role="remitente",
                        display_name="Remitente",
                        description="Remitente",
                        is_active=True,
                        created_at=now,
                    ),
                    AccountType(id=1, name="Freemium", description="", created_at=now),
                    AccountType(id=2, name="Premium", description="", created_at=now),
                    Country(code="CO", name="Colombia", is_active=True, created_at=now),
                    City(
                        code="BOG",
                        country_code="CO",
                        name="Bogotá",
                        is_active=True,
                        created_at=now,
                    ),
                    City(
                        code="PNAL",
                        country_code="CO",
                        name="Puente Nacional",
                        is_active=True,
                        created_at=now,
                    ),
                ]
            )
            db.commit()
            self.zone, _ = service.create_geolocation_zone(
                db,
                geojson_payload(),
                filename="PuenteNacional.geojson",
                department="Santander",
                city="Puente Nacional",
            )
            db.commit()
            self.zone_id = self.zone.id
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db
        app.dependency_overrides.pop(get_current_user, None)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _register(
        self,
        email: str,
        latitude: float,
        longitude: float,
        *,
        address: str = "Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
        city_id: str = "BOG",
    ):
        phone_suffix = str(sum(ord(character) for character in email) % 10_000_000).zfill(7)
        payload = {
            "full_name": "Usuario Registro Zona",
            "email": email,
            "phone": f"300{phone_suffix}",
            "company": "",
            "address": address,
            "role": "remitente",
            "usage_type": "personal",
            "account_type": "freemium",
            "city_id": city_id,
            "password": "Clave123!",
            "terms_accepted": True,
            "registration_location": {
                "latitude": latitude,
                "longitude": longitude,
                "accuracy_m": 12.5,
            },
        }
        with (
            patch("app.auth.email_verification.send_email"),
            patch("app.auth.router.registration_address_has_zone", return_value=True),
        ):
            return self.client.post("/api/v1/auth/register", json=payload)

    def test_registration_assigns_existing_zones_by_registration_location(self) -> None:
        inside_response = self._register(
            "registro-dentro@example.com",
            5.8,
            -73.7,
            address="Calle 1 # 2-3, Puente Nacional, Santander",
            city_id="PNAL",
        )
        self.assertEqual(201, inside_response.status_code, inside_response.text)
        outside_response = self._register("registro-fuera@example.com", 4.711, -74.0721)
        self.assertEqual(201, outside_response.status_code, outside_response.text)
        inside_body = inside_response.json()
        outside_body = outside_response.json()
        self.assertTrue(inside_body["user"]["islocal"])
        self.assertEqual(
            service.TRUST_CIRCLE_INSIDE_MESSAGE,
            inside_body["circulo_confianza_message"],
        )
        self.assertFalse(outside_body["user"]["islocal"])
        self.assertEqual(
            service.TRUST_CIRCLE_OUTSIDE_MESSAGE,
            outside_body["circulo_confianza_message"],
        )
        with self.Session() as db:
            inside_user = db.scalar(
                select(AppUser).where(AppUser.email == "registro-dentro@example.com")
            )
            outside_user = db.scalar(
                select(AppUser).where(AppUser.email == "registro-fuera@example.com")
            )
            inside_assignments = db.scalars(
                select(UserGeolocationZone).where(
                    UserGeolocationZone.user_id == inside_user.id
                )
            ).all()
            outside_assignments = db.scalars(
                select(UserGeolocationZone).where(
                    UserGeolocationZone.user_id == outside_user.id
                )
            ).all()
            self.assertEqual([self.zone_id], [item.zone_id for item in inside_assignments])
            self.assertEqual([], list(outside_assignments))
            self.assertTrue(inside_user.islocal)
            self.assertFalse(outside_user.islocal)

    def test_registration_filters_zones_by_department_and_city_before_polygon(self) -> None:
        same_polygon_other_city = self._register(
            "registro-otra-ciudad@example.com",
            5.8,
            -73.7,
            address="Calle 1 # 2-3, Bogotá D.C., Cundinamarca",
            city_id="BOG",
        )
        self.assertEqual(201, same_polygon_other_city.status_code, same_polygon_other_city.text)
        body = same_polygon_other_city.json()
        self.assertFalse(body["user"]["islocal"])
        self.assertEqual(
            service.TRUST_CIRCLE_OUTSIDE_MESSAGE,
            body["circulo_confianza_message"],
        )
        with self.Session() as db:
            user = db.scalar(
                select(AppUser).where(AppUser.email == "registro-otra-ciudad@example.com")
            )
            assignments = db.scalars(
                select(UserGeolocationZone).where(UserGeolocationZone.user_id == user.id)
            ).all()
            self.assertEqual([], list(assignments))
            self.assertFalse(user.islocal)


if __name__ == "__main__":
    unittest.main()
