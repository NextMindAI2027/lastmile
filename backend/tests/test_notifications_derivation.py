from datetime import datetime, timezone
from decimal import Decimal

import unittest

from app.notifications.derivation import (
    bid_description,
    build_bid_item,
    build_created_item,
    build_status_item,
    created_description,
    created_title,
    format_amount,
    incident_title,
    shipment_code,
    status_description,
    status_notification_type,
    status_title,
)


class NotificationDerivationTests(unittest.TestCase):
    def test_shipment_code_uses_first_uuid_segment(self) -> None:
        self.assertEqual(
            shipment_code("6dbd206a-1f3e-4c55-9b45-3b0e1f7a9a10"), "6DBD206A"
        )

    def test_delivery_is_grouped_as_signature(self) -> None:
        self.assertEqual(status_notification_type("ENTREGADO"), "signature")
        self.assertEqual(status_notification_type("EN_TRANSITO"), "package")
        self.assertEqual(status_notification_type("INCIDENTE"), "package")

    def test_status_titles_include_the_code(self) -> None:
        self.assertIn("#ABCD1234", status_title("EN_TRANSITO", "ABCD1234"))
        self.assertIn("#ABCD1234", status_title("ENTREGADO", "ABCD1234"))
        self.assertIn("INVENTADO", status_title("ESTADO_INVENTADO", "ABCD1234").upper())

    def test_status_description_mentions_the_actor(self) -> None:
        self.assertIn("Carlos", status_description("EN_TRANSITO", "Carlos"))
        self.assertNotIn("Carlos", status_description("ENTREGADO", "Carlos"))

    def test_return_notification_includes_the_reason(self) -> None:
        title = status_title("DEVOLUCION", "ABCD1234")
        self.assertIn("#ABCD1234", title)
        self.assertIn("devolución", title.lower())

        description = status_description("DEVOLUCION", "Ana", "Empaque roto")
        self.assertIn("devolución", description.lower())
        self.assertIn("Empaque roto", description)
        self.assertIn("Ana", description)

    def test_return_in_transit_notification(self) -> None:
        title = status_title("DEVOLUCION_EN_TRANSITO", "ABCD1234")
        self.assertIn("#ABCD1234", title)
        self.assertIn("regreso", title.lower())
        description = status_description("DEVOLUCION_EN_TRANSITO", "Carlos")
        self.assertIn("devolución", description.lower())
        self.assertIn("Carlos", description)

    def test_return_received_notification(self) -> None:
        title = status_title("DEVOLUCION_RECIBIDA", "ABCD1234")
        self.assertIn("#ABCD1234", title)
        self.assertIn("recibió", title.lower())
        self.assertIn("recepción de la devolución", status_description("DEVOLUCION_RECIBIDA").lower())

    def test_format_amount_uses_colombian_separators(self) -> None:
        self.assertEqual(format_amount(Decimal("42000"), "COP"), "$ 42.000")
        self.assertEqual(format_amount(None), "—")
        self.assertEqual(format_amount(Decimal("10"), "USD"), "US$ 10")

    def test_bid_description(self) -> None:
        text = bid_description("Logística Express", Decimal("42000"), "COP", "Medellín")
        self.assertIn("Logística Express", text)
        self.assertIn("$ 42.000", text)
        self.assertIn("Medellín", text)
        self.assertIn("Un transportista", bid_description(None, 10, "COP", None))

    def test_incident_title(self) -> None:
        self.assertIn("#ABCD1234", incident_title("ABCD1234", "Alta"))
        self.assertIn("alta", incident_title("ABCD1234", "Alta").lower())

    def test_build_status_item(self) -> None:
        created = datetime(2026, 11, 24, 10, 0, tzinfo=timezone.utc)
        item = build_status_item(
            notification_id="status:1",
            status="EN_TRANSITO",
            shipment_id="6dbd206a-1f3e-4c55-9b45-3b0e1f7a9a10",
            created_at=created,
            actor_name="Carlos",
        )
        self.assertEqual(item.id, "status:1")
        self.assertEqual(item.type, "package")
        self.assertEqual(item.shipment_code, "6DBD206A")
        self.assertEqual(item.action, "timeline")
        self.assertFalse(item.read)

    def test_build_return_status_item_includes_reason(self) -> None:
        created = datetime(2026, 11, 24, 10, 0, tzinfo=timezone.utc)
        item = build_status_item(
            notification_id="status:return",
            status="DEVOLUCION",
            shipment_id="6dbd206a-1f3e-4c55-9b45-3b0e1f7a9a10",
            created_at=created,
            detail="Los sellos estaban rotos",
        )
        self.assertEqual(item.type, "package")
        self.assertIn("devolución", item.title.lower())
        self.assertIn("Los sellos estaban rotos", item.description)

    def test_build_bid_item(self) -> None:
        created = datetime(2026, 11, 24, 10, 0, tzinfo=timezone.utc)
        item = build_bid_item(
            notification_id="bid:1",
            shipment_id="6dbd206a-1f3e-4c55-9b45-3b0e1f7a9a10",
            created_at=created,
            carrier_name="Logística Express",
            amount=Decimal("42000"),
            currency="COP",
            destination="Medellín",
        )
        self.assertEqual(item.type, "bid")
        self.assertEqual(item.action, "bids")
        self.assertIn("Logística Express", item.description)

    def test_created_title_includes_the_code(self) -> None:
        self.assertIn("#ABCD1234", created_title("ABCD1234"))
        self.assertIn("nuevo envío", created_title("ABCD1234").lower())

    def test_created_description_mentions_sender_and_destination(self) -> None:
        text = created_description("Carlos", "Medellín")
        self.assertIn("Carlos", text)
        self.assertIn("Medellín", text)
        self.assertIn("Un remitente", created_description(None, None))

    def test_build_created_item_targets_the_recipient(self) -> None:
        created = datetime(2026, 11, 24, 10, 0, tzinfo=timezone.utc)
        item = build_created_item(
            notification_id="created:1",
            shipment_id="6dbd206a-1f3e-4c55-9b45-3b0e1f7a9a10",
            created_at=created,
            sender_name="Carlos",
            destination="Medellín",
        )
        self.assertEqual(item.id, "created:1")
        self.assertEqual(item.type, "package")
        self.assertEqual(item.shipment_code, "6DBD206A")
        self.assertEqual(item.action, "timeline")
        self.assertFalse(item.read)
        self.assertEqual(item.created_at, created)


if __name__ == "__main__":
    unittest.main()
