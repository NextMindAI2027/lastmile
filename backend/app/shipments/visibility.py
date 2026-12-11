"""Filtros compartidos para separar envíos individuales de paquetes de ruta."""

from sqlalchemy import exists

from app.shipments.models import ShipmentRecord
from app.shipping_routes.models import ShippingRoutePackage


def route_package_exists():
    """Condición SQL que indica si el envío pertenece a una ruta."""
    return exists().where(ShippingRoutePackage.shipment_id == ShipmentRecord.id)


def exclude_route_packages(statement):
    """Excluye de una consulta los envíos creados como paquetes de una ruta."""
    return statement.where(~route_package_exists())
