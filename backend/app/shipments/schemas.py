from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.commissions.schemas import CommissionSettlementOut
from app.ratings.schemas import RatingRead
from app.shipments.addresses import validate_address_data


class BidCreateCommand(BaseModel):
    shipment_id: UUID
    monto: Decimal = Field(gt=0, le=Decimal("99999999.99"))
    moneda: str = Field(default="COP", min_length=3, max_length=3)
    tiempo_entrega: str = Field(default="", max_length=80)
    nota: str = Field(default="", max_length=500)
    servicios: list[str] = Field(default_factory=list, max_length=10)


class BidOut(BaseModel):
    id: UUID
    shipment_id: UUID
    shipment_code: str | None = None
    monto: Decimal
    moneda: str
    estado: str
    tiempo_entrega: str
    servicios: list[str]
    nota: str
    created_at: datetime


class ShipmentBidOut(BaseModel):
    id: UUID
    transportista_id: UUID
    transportista_nombre: str
    monto: Decimal
    moneda: str
    estado: str
    tiempo_entrega: str
    servicios: list[str]
    nota: str
    created_at: datetime
    rating_avg: float = 0
    rating_count: int = 0


class ShipmentBidSummary(BaseModel):
    count: int = 0
    average: float = 0


class ShipmentListItem(BaseModel):
    id: str
    code: str
    status: str
    service_type: str = "ESTANDAR"
    origin: str
    destination: str
    sender_id: str
    recipient_id: str | None
    carrier_id: str | None
    carrier_name: str | None = None
    preferred_carrier_id: str | None = None
    sender_name: str
    sender_email: str | None = None
    recipient_name: str
    recipient_email: str | None = None
    recipient_not_registered: bool = False
    third_party_recipient_name: str | None = None
    third_party_recipient_document: str | None = None
    third_party_recipient_phone: str | None = None
    third_party_recipient_relationship: str | None = None
    description: str
    cargo_nature: str = "Paquetería"
    weight_kg: Decimal
    distancia_km: Decimal | None = None
    declared_value: Decimal | None = None
    declared_value_currency: str | None = None
    accepted_value: Decimal | None = None
    suggested_delivery_at: datetime | None = None
    estimated_delivery_at: datetime | None = None
    estimated_route_seconds: int | None = None
    actual_delivery_at: datetime | None = None
    pickup_delivery_seconds: int | None = None
    delivery_delay_seconds: int | None = None
    picked_up_at: datetime | None = None
    pickup_note: str | None = None
    pickup_latitude: Decimal | None = None
    pickup_longitude: Decimal | None = None
    pickup_accuracy_m: Decimal | None = None
    pickup_evidence_at: datetime | None = None
    pickup_validated_at: datetime | None = None
    payment_timing: str | None = None
    payment_method: str | None = None
    payment_provider: str | None = None
    my_rating: float | None = None
    created_at: datetime


class ShipmentStatusHistoryItem(BaseModel):
    id: str
    shipment_id: str
    from_status: str | None
    to_status: str
    actor_id: str | None
    observation: str | None = None
    occurred_at: datetime
    elapsed_seconds: int | None = None


class DeliveryValidationCommand(BaseModel):
    comment: str = Field(default="", max_length=1000)


class DeliveryValidationOut(BaseModel):
    shipment_id: str
    picked_up_at: datetime | None = None
    delivered_at: datetime
    elapsed_seconds: int | None = None
    estimated_seconds: int | None = None
    difference_seconds: int | None = None
    comment: str
    updated_at: datetime


class PickupObservationCommand(BaseModel):
    observacion: str = Field(min_length=1, max_length=1000)


class PickupEvidenceCommand(BaseModel):
    photo_data_url: str | None = Field(default=None, min_length=1, max_length=8_000_000)
    photo_data_urls: list[str] = Field(default_factory=list, max_length=5)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)

    @model_validator(mode="after")
    def require_photos(self) -> "PickupEvidenceCommand":
        if not self.resolved_photo_urls():
            raise ValueError("Debe registrar al menos una fotografía de recogida")
        if len(self.resolved_photo_urls()) > 5:
            raise ValueError("Solo se permiten hasta 5 fotografías de recogida")
        return self

    def resolved_photo_urls(self) -> list[str]:
        urls: list[str] = []
        if self.photo_data_url and self.photo_data_url.strip():
            urls.append(self.photo_data_url.strip())
        for value in self.photo_data_urls:
            if value and value.strip():
                urls.append(value.strip())
        return urls


class PickupQrScanCommand(BaseModel):
    code: str = Field(min_length=1, max_length=16)
    token: str = Field(min_length=20, max_length=128)
    carrier_id: UUID


class AutonomousPickupCommand(BaseModel):
    photo_data_urls: list[str] = Field(min_length=1, max_length=5)
    signature_data_url: str = Field(min_length=1, max_length=8_000_000)
    handover_person_name: str = Field(min_length=2, max_length=160)
    handover_person_document: str = Field(min_length=3, max_length=40)
    handover_person_phone: str = Field(default="", max_length=40)
    handover_relationship: str = Field(default="", max_length=80)
    handover_party_type: Literal["tercero"] = "tercero"
    observation: str = Field(default="", max_length=1000)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)

    @field_validator("handover_person_name", "handover_person_document")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 2:
            raise ValueError("El dato de quien entrega es obligatorio")
        return normalized

    @field_validator("photo_data_urls", "signature_data_url")
    @classmethod
    def strip_evidence(cls, value):
        if isinstance(value, list):
            cleaned = [item.strip() for item in value if isinstance(item, str) and item.strip()]
            if not cleaned:
                raise ValueError("Debe registrar al menos una fotografía del paquete")
            return cleaned
        normalized = value.strip()
        if not normalized:
            raise ValueError("Debe registrar la firma de quien entrega")
        return normalized


class PickupHandoverOut(BaseModel):
    shipment_id: str
    party_type: str = "tercero"
    name: str
    document: str
    phone: str = ""
    relationship: str = ""
    observation: str = ""
    recorded_by_id: str | None = None
    recorded_at: datetime


class GroupPickupCommand(BaseModel):
    route_id: UUID
    recipient_id: UUID
    shipment_ids: list[UUID] = Field(min_length=1, max_length=100)
    carrier_id: UUID
    group_code: str = Field(default="", max_length=80)
    token: str = Field(min_length=20, max_length=128)


class ReceptionChecklistCommand(BaseModel):
    packaging_intact: bool
    declared_weight_matches: bool
    security_seals_intact: bool = True
    contents_match_request: bool

    @model_validator(mode="after")
    def require_all_checks(self) -> "ReceptionChecklistCommand":
        checks = (
            self.packaging_intact,
            self.declared_weight_matches,
            self.contents_match_request,
        )
        if not all(checks):
            raise ValueError("Todos los puntos del checklist de recepción deben confirmarse")
        return self


class GroupReceptionCommand(BaseModel):
    route_id: UUID
    recipient_id: UUID
    shipment_ids: list[UUID] = Field(min_length=1, max_length=100)
    observacion: str = Field(default="", max_length=1000)
    checklist: ReceptionChecklistCommand
    signature_data_url: str = Field(min_length=1, max_length=8_000_000)
    photo_data_urls: list[str] = Field(default_factory=list, max_length=5)
    delivery_qr_generated_at: datetime | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)

    @model_validator(mode="after")
    def validate_location(self) -> "GroupReceptionCommand":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("La latitud y la longitud deben enviarse juntas")
        return self


class ReceptionObservationCommand(BaseModel):
    observacion: str = Field(default="", max_length=1000)
    checklist: ReceptionChecklistCommand
    signature_data_url: str = Field(min_length=1, max_length=8_000_000)
    photo_data_urls: list[str] = Field(default_factory=list, max_length=5)
    delivery_qr_generated_at: datetime | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)

    @model_validator(mode="after")
    def validate_location(self) -> "ReceptionObservationCommand":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("La latitud y la longitud deben enviarse juntas")
        return self


ReturnCheckKey = Literal[
    "packagingIntact",
    "declaredWeightMatches",
    "securitySealsIntact",
    "contentsMatchRequest",
]


class ShipmentReturnCommand(BaseModel):
    comment: str = Field(min_length=1, max_length=1000)
    unchecked_checks: list[ReturnCheckKey] = Field(default_factory=list, max_length=4)

    @field_validator("comment")
    @classmethod
    def validate_comment(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("El comentario de devolución es obligatorio")
        return normalized


class GroupShipmentReturnCommand(ShipmentReturnCommand):
    route_id: UUID
    recipient_id: UUID
    shipment_ids: list[UUID] = Field(min_length=1, max_length=100)


class ReturnQrCommand(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)


class ReturnQrTokenCommand(BaseModel):
    token: str = Field(min_length=20, max_length=128)


class ReturnQrOut(BaseModel):
    shipment_id: str
    code: str
    status: str
    generated_at: datetime
    latitude: float
    longitude: float
    accuracy_m: float | None = None
    payload: str
    token: str


class PickupQrTokenOut(BaseModel):
    token: str
    issued_at: datetime
    expires_at: datetime
    shipment_id: str | None = None
    route_id: str | None = None
    recipient_id: str | None = None


class ThirdPartyDeliveryCommand(BaseModel):
    recipient_name: str = Field(min_length=2, max_length=160)
    recipient_document: str = Field(min_length=3, max_length=40)
    recipient_phone: str = Field(default="", max_length=40)
    recipient_relationship: str = Field(default="", max_length=80)
    observacion: str = Field(default="", max_length=1000)
    signature_data_url: str = Field(min_length=1, max_length=8_000_000)
    photo_data_urls: list[str] = Field(default_factory=list, max_length=5)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)
    address: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def validate_location(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("La latitud y la longitud deben enviarse juntas")
        return self


class RecipientLookupOut(BaseModel):
    email: str
    registered: bool
    name: str | None = None
    phone: str | None = None
    address: str | None = None


class CarrierOptionOut(BaseModel):
    id: UUID
    name: str
    company: str
    city: str
    rating_avg: float = 0
    rating_count: int = 0


class BidListItem(BaseModel):
    id: str
    shipment_id: str
    shipment_code: str
    service_type: str = "ESTANDAR"
    origin: str
    destination: str
    sender_name: str
    sender_email: str | None = None
    amount: Decimal
    currency: str
    status: str
    shipment_status: str
    tiempo_entrega: str = ""
    shipment_suggested_delivery_at: datetime | None = None
    note: str
    created_at: datetime
    shipment_created_at: datetime


class ShipmentAddressCommand(BaseModel):
    country_code: str = Field(default="CO", min_length=2, max_length=2)
    department: str = Field(min_length=1, max_length=100)
    city: str = Field(min_length=2, max_length=120)
    address_line: str = Field(min_length=1, max_length=300)

    @model_validator(mode="after")
    def validate_address(self):
        address = validate_address_data(
            department=self.department,
            city=self.city,
            address_line=self.address_line,
            country_code=self.country_code,
        )
        self.country_code = address.country_code
        self.department = address.department
        self.city = address.city
        self.address_line = address.address_line
        return self


class ShipmentCreateCommand(BaseModel):
    service_type: Literal["ESTANDAR", "LOGISTICA_INVERSA"] = "ESTANDAR"
    description: str = Field(min_length=1, max_length=2000)
    cargo_nature: Literal["Paquetería", "Carga Pesada"] = "Paquetería"
    weight_kg: Decimal = Field(gt=0, le=999999)
    distancia_km: Decimal | None = Field(default=None, ge=0, le=99999)
    declared_value: Decimal | None = Field(
        default=None,
        ge=0,
        le=Decimal("999999999999.99"),
    )
    declared_value_currency: str = Field(default="COP", max_length=3)
    origin_address: str = Field(min_length=1, max_length=500)
    origin_address_data: ShipmentAddressCommand
    origin_contact: str = Field(default="", max_length=160)
    origin_phone: str = Field(default="", max_length=40)
    destination_address: str = Field(min_length=1, max_length=500)
    destination_address_data: ShipmentAddressCommand
    destination_contact: str = Field(default="", max_length=160)
    destination_phone: str = Field(default="", max_length=40)
    destination_email: str = Field(default="", max_length=254)
    destination_latitude: float | None = Field(default=None, ge=-90, le=90)
    destination_longitude: float | None = Field(default=None, ge=-180, le=180)
    destination_accuracy_m: float | None = Field(default=None, ge=0, le=100_000)
    dimension_length_cm: Decimal | None = Field(default=None, ge=0, le=999999)
    dimension_width_cm: Decimal | None = Field(default=None, ge=0, le=999999)
    dimension_height_cm: Decimal | None = Field(default=None, ge=0, le=999999)
    delivery_date: date | None = None
    delivery_datetime: datetime | None = None
    payment_timing: Literal["contra_entrega", "pago_recogida"] = "contra_entrega"
    payment_method: Literal["efectivo", "transferencia"] = "efectivo"
    payment_provider: Literal["nequi", "daviplata", "otros"] | None = None
    payment_observation: str = Field(default="", max_length=1000)
    preferred_carrier_id: UUID | None = None
    confirm_outside_trust_circle: bool = False

    @model_validator(mode="after")
    def validate_payment_provider(self):
        if self.payment_method == "transferencia" and self.payment_provider is None:
            raise ValueError("Selecciona la plataforma de transferencia")
        if self.payment_method == "efectivo":
            self.payment_provider = None
        return self

    @model_validator(mode="after")
    def validate_destination_coordinates(self):
        if (self.destination_latitude is None) != (self.destination_longitude is None):
            raise ValueError("La latitud y la longitud de entrega deben enviarse juntas")
        return self


class ShipmentAttachmentOut(BaseModel):
    id: UUID
    shipment_id: UUID
    kind: str
    original_name: str
    stored_name: str
    file_path: str
    content_type: str
    document_number: str
    physical_document: bool
    size_bytes: int
    created_at: datetime


class ReceiptActorOut(BaseModel):
    id: str
    name: str
    role: Literal["remitente", "transportista", "receptor"]
    rating_avg: float = 0.0
    rating_count: int = 0
    my_rating: RatingRead | None = None
    can_rate: bool = False


class ShipmentReceiptOut(BaseModel):
    id: str
    code: str
    status: str
    origin: str
    destination: str
    sender: ReceiptActorOut
    recipient: ReceiptActorOut | None = None
    carrier: ReceiptActorOut | None = None
    origin_contact: str = ""
    origin_phone: str = ""
    destination_contact: str = ""
    destination_phone: str = ""
    description: str = ""
    weight_kg: Decimal
    distance_km: Decimal | None = None
    length_cm: Decimal
    width_cm: Decimal
    height_cm: Decimal
    declared_value: Decimal | None = None
    declared_value_currency: str | None = None
    accepted_value: Decimal | None = None
    currency: str = "COP"
    payment_timing: str | None = None
    payment_method: str | None = None
    payment_provider: str | None = None
    pickup_note: str | None = None
    reception_observation: str | None = None
    recipient_not_registered: bool = False
    third_party_recipient_name: str | None = None
    third_party_recipient_document: str | None = None
    third_party_recipient_phone: str | None = None
    third_party_recipient_relationship: str | None = None
    delivery_latitude: Decimal | None = None
    delivery_longitude: Decimal | None = None
    delivery_accuracy_m: Decimal | None = None
    delivery_address: str | None = None
    created_at: datetime
    pickup_at: datetime | None = None
    delivered_at: datetime | None = None
    suggested_delivery_at: datetime | None = None
    attachments: list[ShipmentAttachmentOut] = Field(default_factory=list)
    commission_settlements: list[CommissionSettlementOut] = Field(default_factory=list)
    blockchain_on: int = 0
