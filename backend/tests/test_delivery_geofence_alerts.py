from __future__ import annotations

import unittest
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import UUID, uuid4

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.alarms.models import SystemAlarm
from app.auth.models import AppUser
from app.chat.models import ChatMessageRecord
from app.core.config import settings
from app.shipments import geofence
from app.shipments.models import ShipmentRecord
from app.support.models import SupportSettings


class DeliveryGeofenceAlertTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        for table in (
            AppUser.__table__,
            ShipmentRecord.__table__,
            SystemAlarm.__table__,
            ChatMessageRecord.__table__,
            SupportSettings.__table__,
        ):
            table.create(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        now = datetime.now(timezone.utc)
        self.admin_id = uuid4()
        self.carrier_id = uuid4()
        self.recipient_id = uuid4()
        self.shipment_id = uuid4()
        with self.Session() as db:
            for user_id, email, role in (
                (self.admin_id, "admin@example.com", "administrador"),
                (self.carrier_id, "carrier@example.com", "transportista"),
                (self.recipient_id, "recipient@example.com", "destinatario"),
            ):
                db.add(
                    AppUser(
                        id=user_id,
                        email=email,
                        name=role.title(),
                        password_hash="x",
                        role=role,
                        company="",
                        phone="",
                        bc_node_id="",
                        public_key_b64="",
                        rating_avg=Decimal("0.00"),
                        rating_count=0,
                        is_active=True,
                        is_staff=False,
                        is_superuser=False,
                        is_verified=True,
                        usage_type="personal",
                        created_at=now,
                        updated_at=now,
                    )
                )
            db.add(
                ShipmentRecord(
                    id=self.shipment_id,
                    nombre_resp_remitente="Remitente",
                    empresa_remitente="",
                    dir_recogida="Calle 1 # 2-3",
                    hora_recogida=now,
                    prioridad="MISMO_DIA",
                    peso_kg=1,
                    alto_cm=1,
                    ancho_cm=1,
                    largo_cm=1,
                    descripcion_contenido="Caja",
                    nota_paquete="",
                    nombre_resp_destino="Receptor",
                    empresa_destino="",
                    hora_recibo_desde=now,
                    hora_recibo_hasta=now,
                    dir_entrega="KR 50C # 63 - 27, Medellín, Antioquia",
                    estado="EN_TRANSITO",
                    created_at=now,
                    updated_at=now,
                    remitente_id=self.admin_id,
                    destinatario_id=self.recipient_id,
                    transportador_id=self.carrier_id,
                    receptor_no_registrado=False,
                )
            )
            db.add(
                SupportSettings(
                    id=1,
                    support_email="soporte@example.com",
                )
            )
            db.commit()
        self.original_setting = settings.validate_delivery_location
        self.addCleanup(setattr, settings, "validate_delivery_location", self.original_setting)

    def test_mismatch_commits_chat_and_sends_alert_to_admin_and_support(self) -> None:
        settings.validate_delivery_location = True
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with (
                patch(
                    "app.shipments.geofence.geo_service.has_shipment_geofence",
                    return_value=True,
                ),
                patch(
                    "app.shipments.geofence.geo_service.point_in_shipment_geofence",
                    return_value=False,
                ),
                patch("app.shipments.geofence.send_email") as send_email,
            ):
                inside = geofence.validate_delivery_geofence(
                    db,
                    shipment,
                    latitude=4.65,
                    longitude=-74.05,
                    accuracy_m=12,
                    actor_id=self.recipient_id,
                    actor_name="Receptor",
                )
        self.assertFalse(inside)
        send_email.assert_called_once()
        recipients = send_email.call_args.kwargs["to"]
        self.assertIn("admin@example.com", recipients)
        self.assertIn("soporte@example.com", recipients)
        self.assertIn("Alerta de geocerca", send_email.call_args.kwargs["subject"])
        self.assertEqual(
            "La ubicación de entrega no coincide, valide.",
            send_email.call_args.kwargs["context"]["MENSAJE"],
        )
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            self.assertEqual("EN_TRANSITO", shipment.estado)
            messages = list(
                db.scalars(
                    select(ChatMessageRecord).where(
                        ChatMessageRecord.shipment_id == self.shipment_id
                    )
                )
            )
            self.assertEqual(1, len(messages))
            self.assertIn("La ubicación de entrega no coincide, valide.", messages[0].body)
            self.assertIn("4.650000", messages[0].body)
            alarms = list(db.scalars(select(SystemAlarm)))
            self.assertEqual(1, len(alarms))
            self.assertEqual("Urgente", alarms[0].priority)
            self.assertEqual("delivery_outside_geofence", alarms[0].alarm_type)
            self.assertEqual(self.shipment_id, alarms[0].shipment_id)

    def test_inside_geofence_does_not_alert_or_change_chat(self) -> None:
        settings.validate_delivery_location = True
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with (
                patch(
                    "app.shipments.geofence.geo_service.has_shipment_geofence",
                    return_value=True,
                ),
                patch(
                    "app.shipments.geofence.geo_service.point_in_shipment_geofence",
                    return_value=True,
                ),
                patch("app.shipments.geofence.send_email") as send_email,
            ):
                inside = geofence.validate_delivery_geofence(
                    db,
                    shipment,
                    latitude=6.2599757,
                    longitude=-75.5623003,
                    accuracy_m=8,
                    actor_id=self.recipient_id,
                    actor_name="Receptor",
                )
        self.assertTrue(inside)
        send_email.assert_not_called()
        with self.Session() as db:
            self.assertEqual(0, len(list(db.scalars(select(SystemAlarm)))))
            count = len(
                list(
                    db.scalars(
                        select(ChatMessageRecord).where(
                            ChatMessageRecord.shipment_id == self.shipment_id
                        )
                    )
                )
            )
        self.assertEqual(0, count)

    def test_validation_disabled_skips_geoeasy_and_alerts(self) -> None:
        settings.validate_delivery_location = False
        with self.Session() as db:
            shipment = db.get(ShipmentRecord, self.shipment_id)
            with (
                patch("app.shipments.geofence.geo_service.has_shipment_geofence") as has_geofence,
                patch("app.shipments.geofence.geo_service.point_in_shipment_geofence") as point,
                patch("app.shipments.geofence.send_email") as send_email,
            ):
                inside = geofence.validate_delivery_geofence(
                    db,
                    shipment,
                    latitude=4.65,
                    longitude=-74.05,
                    accuracy_m=None,
                    actor_id=self.recipient_id,
                    actor_name="Receptor",
                )
        self.assertTrue(inside)
        has_geofence.assert_not_called()
        point.assert_not_called()
        send_email.assert_not_called()


if __name__ == "__main__":
    unittest.main()
