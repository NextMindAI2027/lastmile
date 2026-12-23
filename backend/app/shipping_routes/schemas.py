from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.shipments.schemas import ShipmentAddressCommand, ShipmentAttachmentOut


class RoutePackageCommand(BaseModel):
    description: str = Field(min_length=1, max_length=2000)
    cargo_nature: Literal["Paquetería", "Carga Pesada"] = "Paquetería"
    delivery_datetime: datetime | None = None
    delivery_datetime_end: datetime | None = None
    weight_kg: Decimal = Field(gt=0, le=999999)
    distancia_km: Decimal | None = Field(default=None, ge=0, le=99999)
    declared_value: Decimal | None = Field(
        default=None,
        ge=0,
        le=Decimal("999999999999.99"),
    )
    declared_value_currency: str = Field(default="COP", max_length=3)
    dimension_length_cm: Decimal | None = Field(default=None, ge=0, le=999999)
    dimension_width_cm: Decimal | None = Field(default=None, ge=0, le=999999)
    dimension_height_cm: Decimal | None = Field(default=None, ge=0, le=999999)


class RouteRecipientCommand(BaseModel):
    recipient_name: str = Field(min_length=2, max_length=160)
    recipient_email: str = Field(min_length=3, max_length=254)
    recipient_phone: str = Field(default="", max_length=40)
    address: ShipmentAddressCommand
    packages: list[RoutePackageCommand] = Field(min_length=1, max_length=50)


class ShippingRouteCreateCommand(BaseModel):
    origin_contact: str = Field(default="", max_length=160)
    origin_phone: str = Field(default="", max_length=40)
    origin_address: ShipmentAddressCommand
    payment_timing: Literal["contra_entrega", "pago_recogida"] = "contra_entrega"
    payment_method: Literal["efectivo", "transferencia"] = "efectivo"
    payment_provider: Literal["nequi", "daviplata", "otros"] | None = None
    recipients: list[RouteRecipientCommand] = Field(min_length=1, max_length=50)
    publish: bool = True


class RoutePackageOut(BaseModel):
    id: str
    shipment_id: str
    shipment_code: str
    description: str
    cargo_nature: str = "Paquetería"
    weight_kg: Decimal
    status: str
    actual_delivery_at: datetime | None = None


class RouteRecipientOut(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    address: str
    status: str
    packages: list[RoutePackageOut]


class ShippingRouteOut(BaseModel):
    id: str
    code: str
    status: str
    total_recipients: int
    total_packages: int
    bid_count: int = 0
    carrier_id: str | None = None
    created_at: datetime
    recipients: list[RouteRecipientOut]

class RouteBidDeliveryCommand(BaseModel):
    recipient_id: UUID
    amount: Decimal = Field(gt=0, le=99999999)


class RouteBidTripCommand(BaseModel):
    package_id: UUID
    amount: Decimal = Field(gt=0, le=99999999)


class RouteBidCreateCommand(BaseModel):
    deliveries: list[RouteBidDeliveryCommand] | None = None
    trips: list[RouteBidTripCommand] | None = None
    note: str = Field(default="", max_length=500)
    currency: str = Field(default="COP", max_length=3)

    @model_validator(mode="after")
    def validate_delivery_mode(self):
        if bool(self.deliveries) == bool(self.trips):
            raise ValueError("Envía la puja por viajes o por destinatarios, no ambas.")
        return self


class RoutePackageActionCommand(BaseModel):
    action: Literal["RECOGER", "ENTREGAR", "INCIDENTE"]
    package_ids: list[UUID] = Field(min_length=1, max_length=100)


class RoutePickupQrCommand(BaseModel):
    shipment_ids: list[UUID] | None = Field(default=None, min_length=1, max_length=100)


class RouteBidDeliveryOut(BaseModel):
    recipient_id: str
    recipient_name: str
    amount: Decimal


class RouteBidTripOut(BaseModel):
    package_id: str
    package_code: str
    shipment_id: str
    description: str
    recipient_name: str
    amount: Decimal


class RouteBidOut(BaseModel):
    id: str
    route_id: str
    carrier_id: str
    carrier_name: str = ""
    total_amount: Decimal
    currency: str
    status: str
    note: str
    created_at: datetime
    deliveries: list[RouteBidDeliveryOut] = []
    trips: list[RouteBidTripOut] = []


class AvailableShippingRouteOut(ShippingRouteOut):
    my_bid: RouteBidOut | None = None


class RouteReceiptPackageOut(BaseModel):
    id: str
    code: str
    description: str
    weight_kg: Decimal
    status: str
    delivered_at: datetime | None = None


class RouteReceiptOut(BaseModel):
    route_id: str
    route_code: str
    recipient_id: str
    recipient_name: str
    recipient_email: str
    recipient_phone: str
    address: str
    status: str
    sender_name: str
    carrier_name: str
    delivered_at: datetime | None = None
    total_packages: int
    total_weight_kg: Decimal
    packages: list[RouteReceiptPackageOut]
    attachments: list[ShipmentAttachmentOut] = Field(default_factory=list)


class RouteCancelCommand(BaseModel):
    reason: str = Field(default="", max_length=500)


class RouteReturnQrCommand(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)
    shipment_ids: list[UUID] | None = Field(default=None, max_length=100)


class RouteReturnQrOut(BaseModel):
    route_id: str
    route_code: str
    recipient_id: str
    recipient_name: str
    shipment_ids: list[str]
    status: str
    generated_at: datetime
    latitude: float
    longitude: float
    accuracy_m: float | None = None
    payload: str
    token: str


class RouteReturnActionCommand(BaseModel):
    shipment_ids: list[UUID] | None = Field(default=None, max_length=100)
    token: str | None = Field(default=None, min_length=20, max_length=128)
