import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.events.models import ShipmentProjection, StoredEvent
from app.main import app


def make_user(user_id: str, role: str, is_admin: bool = False) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=user_id,
        email=f"{user_id}@example.com",
        name=user_id,
        role=role,
        is_admin=is_admin,
    )


USER_ONE = make_user("user-1", "remitente")
USER_TWO = make_user("user-2", "receptor")
USER_THREE = make_user("user-3", "transportista")
USER_FOUR = make_user("user-4", "transportista")
ADMIN = make_user("admin-1", "administrador", is_admin=True)


class ReadAuthorizationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        ShipmentProjection.__table__.create(self.engine)
        StoredEvent.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            db.add_all(
                [
                    ShipmentProjection(
                        shipment_id="shipment-1",
                        status="creado",
                        sender_id="user-1",
                        recipient_id="user-2",
                        carrier_id="user-3",
                        state={},
                        version=1,
                        created_at=now,
                        updated_at=now,
                    ),
                    ShipmentProjection(
                        shipment_id="shipment-2",
                        status="creado",
                        sender_id="user-2",
                        recipient_id=None,
                        carrier_id=None,
                        state={},
                        version=1,
                        created_at=now,
                        updated_at=now,
                    ),
                    StoredEvent(
                        id="event-1",
                        aggregate_type="shipment",
                        aggregate_id="shipment-1",
                        event_type="ShipmentRequested",
                        version=1,
                        actor_id="user-1",
                        occurred_at=now,
                        payload={},
                        metadata_json={},
                    ),
                    StoredEvent(
                        id="event-2",
                        aggregate_type="user",
                        aggregate_id="user-1",
                        event_type="UserAuthenticated",
                        version=1,
                        actor_id="user-1",
                        occurred_at=now,
                        payload={},
                        metadata_json={},
                    ),
                ]
            )
            db.commit()

        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(app.dependency_overrides.clear)
        app.dependency_overrides[get_db] = self._override_db

        for target in (
            "app.events.middleware.audit_event",
            "app.events.router.audit_event",
        ):
            patcher = patch(target)
            patcher.start()
            self.addCleanup(patcher.stop)

    def _override_db(self):
        with self.Session() as db:
            yield db

    def _as(self, user: AuthenticatedUser) -> None:
        app.dependency_overrides[get_current_user] = lambda: user

    def test_list_only_returns_shipments_where_user_participates(self) -> None:
        self._as(USER_ONE)

        response = self.client.get("/api/v1/shipments")

        self.assertEqual(200, response.status_code)
        self.assertEqual(["shipment-1"], [item["shipment_id"] for item in response.json()])

    def test_recipient_and_carrier_can_read_the_shipment(self) -> None:
        for user in (USER_TWO, USER_THREE):
            with self.subTest(user=user.id):
                self._as(user)
                response = self.client.get("/api/v1/shipments/shipment-1")
                self.assertEqual(200, response.status_code)

    def test_non_participant_cannot_read_the_shipment(self) -> None:
        self._as(USER_FOUR)

        response = self.client.get("/api/v1/shipments/shipment-1")

        self.assertEqual(403, response.status_code)

    def test_admin_can_read_all_shipments(self) -> None:
        self._as(ADMIN)

        listing = self.client.get("/api/v1/shipments")
        detail = self.client.get("/api/v1/shipments/shipment-2")

        self.assertEqual(200, listing.status_code)
        self.assertEqual(200, detail.status_code)
        self.assertEqual(2, len(listing.json()))

    def test_shipment_event_stream_requires_participation(self) -> None:
        self._as(USER_ONE)
        own_stream = self.client.get("/api/v1/events/shipment/shipment-1")
        self.assertEqual(200, own_stream.status_code)
        self.assertEqual(1, len(own_stream.json()))

        self._as(USER_FOUR)
        forbidden = self.client.get("/api/v1/events/shipment/shipment-1")
        self.assertEqual(403, forbidden.status_code)

    def test_user_can_only_read_own_user_stream(self) -> None:
        self._as(USER_ONE)
        own_stream = self.client.get("/api/v1/events/user/user-1")
        self.assertEqual(200, own_stream.status_code)
        self.assertEqual(1, len(own_stream.json()))

        self._as(USER_TWO)
        forbidden = self.client.get("/api/v1/events/user/user-1")
        self.assertEqual(403, forbidden.status_code)

    def test_unknown_shipment_stream_returns_404(self) -> None:
        self._as(USER_ONE)

        response = self.client.get("/api/v1/events/shipment/does-not-exist")

        self.assertEqual(404, response.status_code)

    def test_admin_can_read_any_event_stream(self) -> None:
        self._as(ADMIN)

        response = self.client.get("/api/v1/events/shipment/shipment-1")

        self.assertEqual(200, response.status_code)


if __name__ == "__main__":
    unittest.main()
