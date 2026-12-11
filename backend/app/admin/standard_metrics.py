from collections import defaultdict
from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.incidents.models import ShipmentIncidentRecord
from app.shipments.models import ShipmentRecord, ShipmentStatusHistory
from app.shipments.visibility import exclude_route_packages


def _percent(numerator: int, denominator: int) -> float | None:
    if denominator == 0:
        return None
    return round(numerator * 100 / denominator, 2)


def _metric(key: str, label: str, value: float | None, unit: str, formula: str, note: str = "") -> dict:
    return {"key": key, "label": label, "value": value, "unit": unit, "formula": formula, "note": note}


def build_standard_metrics(db: Session) -> dict:
    end_day = date.today()
    start_day = end_day - timedelta(days=29)
    start_at = datetime.combine(start_day, time.min).astimezone()
    end_at = datetime.combine(end_day + timedelta(days=1), time.min).astimezone()

    shipments = db.scalars(
        exclude_route_packages(
            select(ShipmentRecord).where(
                ShipmentRecord.created_at >= start_at,
                ShipmentRecord.created_at < end_at,
                ShipmentRecord.deleted_at.is_(None),
            )
        )
    ).all()
    shipment_ids = [shipment.id for shipment in shipments]
    history = db.scalars(
        select(ShipmentStatusHistory).where(ShipmentStatusHistory.shipment_id.in_(shipment_ids))
    ).all() if shipment_ids else []
    by_shipment: dict[str, list[ShipmentStatusHistory]] = defaultdict(list)
    for item in history:
        by_shipment[str(item.shipment_id)].append(item)

    delivered = [shipment for shipment in shipments if shipment.estado in {"ENTREGADO", "CERRADO"}]
    first_attempt_deliveries = sum(
        1 for shipment in delivered if sum(1 for item in by_shipment[str(shipment.id)] if item.to_status == "ENTREGADO") == 1
    )
    timed_deliveries = [
        shipment for shipment in delivered
        if shipment.hora_entrega_real is not None and shipment.hora_entrega_sugerida is not None
    ]
    on_time = sum(1 for shipment in timed_deliveries if shipment.hora_entrega_real <= shipment.hora_entrega_sugerida)
    eta_errors = [
        abs((shipment.hora_entrega_real - shipment.hora_entrega_sugerida).total_seconds()) / 60
        for shipment in timed_deliveries
    ]
    pickup_candidates = [shipment for shipment in shipments if by_shipment[str(shipment.id)]]
    first_pickups = sum(
        1 for shipment in pickup_candidates
        if sum(1 for item in by_shipment[str(shipment.id)] if item.to_status in {"EN_TRANSITO", "PENDIENTE_RECOGIDA"}) == 1
    )
    retry_shipments = sum(
        1 for shipment in shipments
        if sum(1 for item in by_shipment[str(shipment.id)] if item.to_status in {"PENDIENTE_RECOGIDA", "EN_TRANSITO"}) > 1
    )
    incident_count = db.scalars(
        select(ShipmentIncidentRecord).where(
            ShipmentIncidentRecord.occurred_at >= start_at,
            ShipmentIncidentRecord.occurred_at < end_at,
        )
    ).all()
    carriers = db.scalars(
        select(AppUser).where(AppUser.role == "transportista", AppUser.is_active.is_(True), AppUser.rating_count > 0)
    ).all()
    reputation = (
        round(sum(float(carrier.rating_avg or 0) for carrier in carriers) / len(carriers), 2)
        if carriers else None
    )

    return {
        "period": {"start": start_day.isoformat(), "end": end_day.isoformat(), "days": 30},
        "metrics": [
            _metric("fadr", "Tasa de éxito en el primer intento", _percent(first_attempt_deliveries, len(delivered)), "%", "Entregas con una sola transición a ENTREGADO / entregas"),
            _metric("otd", "Tasa de entrega a tiempo", _percent(on_time, len(timed_deliveries)), "%", "Entregas a tiempo / entregas con promesa", note="Solo usa envíos con hora prometida y hora real."),
            _metric("cost_per_delivery", "Coste por entrega exitosa", None, "COP", "Coste operativo total / entregas exitosas", "Requiere persistencia de costes operativos."),
            _metric("stops_per_hour", "Paradas por hora", None, "paradas/h", "Paradas completadas / horas en ruta", "Requiere eventos de ruta y horas en ruta."),
            _metric("retry_rate", "Tasa de reintento / reentrega", _percent(retry_shipments, len(shipments)), "%", "EnvÃ­os con mÃ¡s de un evento de recogida o trÃ¡nsito / envÃ­os"),
            _metric("carrier_reputation", "Reputación media del transportador", reputation, "/ 5", "Promedio de rating_avg de transportadores activos con calificación"),
            _metric("incident_rate", "Tasa de incidentes", _percent(len(incident_count), len(shipments)), "%", "Incidentes / envíos del periodo"),
            _metric("pickup_first_attempt", "Recogida en primer intento", _percent(first_pickups, len(pickup_candidates)), "%", "Envíos con un solo evento de recogida o tránsito / envíos con timeline"),
            _metric("eta_accuracy", "Error medio de ETA", round(sum(eta_errors) / len(eta_errors), 2) if eta_errors else None, "min", "Promedio del error absoluto entre hora prometida y real", "Solo usa entregas con ambas horas."),
            _metric("exception_resolution", "Tiempo de resolución de excepciones", None, "h", "Resolución - detección del incidente", "Requiere evento explícito de resolución."),
            _metric("delivery_contacts", "Contactos relacionados con entrega", None, "%", "Contactos por incidencias / envíos", "Requiere persistencia de contactos o conversaciones clasificadas."),
            _metric("retention_post_failure", "Retención post-fallo", None, "%", "Destinatarios que repiten tras un fallo / destinatarios con fallo", "Requiere análisis histórico por destinatario."),
        ],
    }
