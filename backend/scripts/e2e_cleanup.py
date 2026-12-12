"""Elimina usuarios y datos generados por las pruebas E2E.

Se ejecuta al final de la suite de Playwright. Solo toca correos de prueba
(``e2e-%`` y ``theme-%``) y sus rutas, envíos y registros dependientes.
"""

from __future__ import annotations

import sys
from pathlib import Path
from uuid import UUID

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select, text  # noqa: E402

from app.auth.models import AppUser  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.shipments.models import ShipmentAttachment  # noqa: E402


def cleanup() -> None:
    with SessionLocal() as db:
        users = db.scalars(
            select(AppUser).where(
                AppUser.email.like("e2e-%@example.com")
                | AppUser.email.like("theme-%@example.com")
                | AppUser.email.like("e2e-%@enviofacil.co")
            )
        ).all()
        user_ids = [str(user.id) for user in users]
        if not user_ids:
            print("E2E_CLEANUP: sin usuarios de prueba")
            return

        placeholders = ",".join(f":u{index}" for index in range(len(user_ids)))
        params = {f"u{index}": value for index, value in enumerate(user_ids)}

        shipment_ids = [
            str(row[0])
            for row in db.execute(
                text(
                    f"""
                    SELECT id FROM shipments
                    WHERE remitente_id IN ({placeholders})
                       OR destinatario_id IN ({placeholders})
                       OR transportador_id IN ({placeholders})
                    """
                ),
                params,
            ).all()
        ]
        route_ids = [
            str(row[0])
            for row in db.execute(
                text(
                    f"""
                    SELECT id FROM shipping_routes
                    WHERE sender_id IN ({placeholders}) OR carrier_id IN ({placeholders})
                    """
                ),
                params,
            ).all()
        ]

        if shipment_ids:
            s_placeholders = ",".join(f":s{index}" for index in range(len(shipment_ids)))
            s_params = {
                **params,
                **{f"s{index}": value for index, value in enumerate(shipment_ids)},
            }
            attachments = db.scalars(
                select(ShipmentAttachment).where(
                    ShipmentAttachment.shipment_id.in_([UUID(value) for value in shipment_ids])
                )
            ).all()
            for attachment in attachments:
                try:
                    Path("..", attachment.file_path).resolve().unlink(missing_ok=True)
                except OSError:
                    pass
            for table in (
                "shipment_chat_messages",
                "shipment_chat_reads",
                "driver_incident_notifications",
                "incident_support_plans",
                "shipment_incidents",
                "shipment_ratings",
                "shipment_returns",
                "carrier_delivery_delays",
                "delivery_validations",
                "bids",
                "shipment_attachments",
                "shipment_status_history",
                "shipment_contact",
                "shipment_addresses",
            ):
                db.execute(
                    text(f"DELETE FROM {table} WHERE shipment_id IN ({s_placeholders})"),
                    s_params,
                )
            db.execute(
                text(f"DELETE FROM shipment_projection WHERE shipment_id IN ({s_placeholders})"),
                s_params,
            )
            db.execute(
                text(f"DELETE FROM event_store WHERE aggregate_id IN ({s_placeholders})"),
                s_params,
            )

        if route_ids:
            r_placeholders = ",".join(f":r{index}" for index in range(len(route_ids)))
            r_params = {
                **params,
                **{f"r{index}": value for index, value in enumerate(route_ids)},
            }
            db.execute(
                text(
                    f"DELETE FROM shipping_route_bid_trips WHERE bid_id IN "
                    f"(SELECT id FROM shipping_route_bids WHERE route_id IN ({r_placeholders}))"
                ),
                r_params,
            )
            db.execute(
                text(
                    f"DELETE FROM shipping_route_bid_deliveries WHERE bid_id IN "
                    f"(SELECT id FROM shipping_route_bids WHERE route_id IN ({r_placeholders}))"
                ),
                r_params,
            )
            db.execute(
                text(f"DELETE FROM shipping_route_bids WHERE route_id IN ({r_placeholders})"),
                r_params,
            )
            db.execute(
                text(f"DELETE FROM shipping_route_packages WHERE route_id IN ({r_placeholders})"),
                r_params,
            )
            db.execute(
                text(f"DELETE FROM shipping_route_recipients WHERE route_id IN ({r_placeholders})"),
                r_params,
            )
            db.execute(
                text(f"DELETE FROM shipping_routes WHERE id IN ({r_placeholders})"),
                r_params,
            )

        if shipment_ids:
            db.execute(
                text(f"DELETE FROM shipments WHERE id IN ({s_placeholders})"),
                s_params,
            )

        db.execute(
            text(f"DELETE FROM event_store WHERE actor_id IN ({placeholders})"),
            params,
        )
        db.execute(
            text(f"DELETE FROM notification_reads WHERE user_id IN ({placeholders})"),
            params,
        )
        db.execute(
            text(f'DELETE FROM "userRegistrationLocation" WHERE user_id IN ({placeholders})'),
            params,
        )
        db.execute(
            text(f"DELETE FROM carrier_vehicles WHERE carrier_id IN ({placeholders})"),
            params,
        )
        db.execute(
            text(
                f"DELETE FROM user_referrals WHERE referrer_id IN ({placeholders}) "
                f"OR referred_id IN ({placeholders})"
            ),
            params,
        )
        db.execute(
            text(
                "DELETE FROM addresses "
                "WHERE id NOT IN (SELECT address_id FROM shipment_addresses)"
            ),
            {},
        )
        db.execute(
            text(f"DELETE FROM users WHERE id IN ({placeholders})"),
            params,
        )
        db.commit()
        print(
            "E2E_CLEANUP:",
            f"usuarios={len(user_ids)}",
            f"envios={len(shipment_ids)}",
            f"rutas={len(route_ids)}",
        )


if __name__ == "__main__":
    cleanup()
