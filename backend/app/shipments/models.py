from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class ShipmentRecord(Base):
    __tablename__ = "shipments"
    __table_args__ = (
        Index("uq_shipments_sender_fingerprint", "remitente_id", "creation_fingerprint", unique=True),
        Index("ix_shipments_service_type", "service_type"),
        CheckConstraint("dias_entrega >= 0", name="shipments_dias_entrega_check"),
        CheckConstraint(
            "service_type IN ('ESTANDAR', 'LOGISTICA_INVERSA')",
            name="ck_shipments_service_type",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    nombre_resp_remitente: Mapped[str] = mapped_column(String(160))
    empresa_remitente: Mapped[str] = mapped_column(String(160))
    dir_recogida: Mapped[str] = mapped_column(Text())
    hora_recogida: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    prioridad: Mapped[str] = mapped_column(String(20))
    hora_entrega_sugerida: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    dias_entrega: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    peso_kg: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    distancia_km: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    alto_cm: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    ancho_cm: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    largo_cm: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    descripcion_contenido: Mapped[str] = mapped_column(Text())
    naturaleza_carga: Mapped[str] = mapped_column(String(40), default="Paquetería")
    nota_paquete: Mapped[str] = mapped_column(Text())
    nombre_resp_destino: Mapped[str] = mapped_column(String(160))
    empresa_destino: Mapped[str] = mapped_column(String(160))
    hora_recibo_desde: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    hora_recibo_hasta: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    dir_entrega: Mapped[str] = mapped_column(Text())
    precio_aceptado: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    moneda: Mapped[str] = mapped_column(String(3), default="COP")
    estado: Mapped[str] = mapped_column(String(32), default="EN_PUJA")
    service_type: Mapped[str] = mapped_column(String(32), default="ESTANDAR", server_default="ESTANDAR")
    transportador_preferente_expira_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    hora_recogida_real: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recogida_latitud: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    recogida_longitud: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    recogida_precision_m: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    recogida_evidencia_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_qr_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    pickup_qr_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_qr_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_validated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    tiempo_estimado_recorrido_segundos: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hora_entrega_estimada: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    observacion_recogida: Mapped[str] = mapped_column(Text(), default="")
    hora_entrega_real: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_delivery_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    estado_paquete_entrega: Mapped[str] = mapped_column(String(32), default="")
    observacion_receptor: Mapped[str] = mapped_column(Text(), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    destinatario_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="shipments_destinatario_id_21330c28_fk_users_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
        nullable=True,
    )
    receptor_no_registrado: Mapped[bool] = mapped_column(Boolean, default=False)
    tercero_nombre: Mapped[str] = mapped_column(String(160), default="")
    tercero_documento: Mapped[str] = mapped_column(String(40), default="")
    tercero_telefono: Mapped[str] = mapped_column(String(40), default="")
    tercero_parentesco: Mapped[str] = mapped_column(String(80), default="")
    entrega_latitud: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    entrega_longitud: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    entrega_precision_m: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    entrega_direccion: Mapped[str | None] = mapped_column(Text(), nullable=True)
    remitente_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="shipments_remitente_id_ff6da3b6_fk_users_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
    )
    creation_fingerprint: Mapped[str | None] = mapped_column(String(64), nullable=True)
    transportador_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="shipments_transportador_id_bb2a3806_fk_users_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
        nullable=True,
    )
    transportador_preferente_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="shipments_transportador_preferente_id_8815abd1_fk_users_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
        nullable=True,
    )
    addresses: Mapped[list["ShipmentAddress"]] = relationship(
        back_populates="shipment", cascade="all, delete-orphan"
    )


class ShipmentStatusHistory(Base):
    """Historial inmutable de cada transición de estado del envío."""

    __tablename__ = "shipment_status_history"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_shipment_status_history_idempotency_key"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32))
    actor_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    observation: Mapped[str] = mapped_column(Text(), default="")
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    elapsed_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    operation: Mapped[str | None] = mapped_column(String(64), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(180), nullable=True)


class ShipmentContact(Base):
    __tablename__ = "shipment_contact"

    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), primary_key=True
    )
    declared_value_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2), nullable=True)
    declared_value_currency: Mapped[str] = mapped_column(String(3), default="COP")
    origin_contact: Mapped[str] = mapped_column(String(160), default="")
    origin_phone: Mapped[str] = mapped_column(String(40), default="")
    destination_contact: Mapped[str] = mapped_column(String(160), default="")
    destination_phone: Mapped[str] = mapped_column(String(40), default="")
    destination_email: Mapped[str] = mapped_column(String(254), default="")
    payment_timing: Mapped[str] = mapped_column(String(32), default="contra_entrega")
    payment_method: Mapped[str] = mapped_column(String(32), default="efectivo")
    payment_provider: Mapped[str] = mapped_column(String(32), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class BidRecord(Base):
    __tablename__ = "bids"
    __table_args__ = (
        UniqueConstraint(
            "shipment_id",
            "transportista_id",
            name="uniq_bid_per_carrier_shipment",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    monto: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    moneda: Mapped[str] = mapped_column(String(3), default="COP")
    estado: Mapped[str] = mapped_column(String(12), default="OFRECIDA")
    nota: Mapped[str] = mapped_column(Text(), default="")
    servicios: Mapped[str] = mapped_column(Text(), default="[]")
    tiempo_entrega: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "shipments.id",
            name="bids_shipment_id_6b45c932_fk_shipments_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
    )
    transportista_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="bids_transportista_id_6a22c7b3_fk_users_id",
            ondelete="NO ACTION",
            deferrable=True,
            initially="DEFERRED",
        ),
    )

class ShipmentAttachment(Base):
    __tablename__ = "shipment_attachments"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))
    original_name: Mapped[str] = mapped_column(String(255))
    stored_name: Mapped[str] = mapped_column(String(255), unique=True)
    file_path: Mapped[str] = mapped_column(Text())
    content_type: Mapped[str] = mapped_column(String(120), default="")
    document_number: Mapped[str] = mapped_column(String(100), default="")
    physical_document: Mapped[bool] = mapped_column(Boolean, default=False)
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AddressRecord(Base):
    __tablename__ = "addresses"
    __table_args__ = (
        UniqueConstraint(
            "country_code",
            "department",
            "city",
            "address_line",
            "validation_status",
            name="uq_addresses_normalized",
        ),
        CheckConstraint(
            "validation_status IN ('VALIDATED', 'LEGACY')",
            name="ck_addresses_validation_status",
        ),
        Index("ix_addresses_department_city", "department", "city"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    country_code: Mapped[str] = mapped_column(
        String(2), ForeignKey("countries.code", ondelete="RESTRICT"), default="CO"
    )
    department: Mapped[str] = mapped_column(String(100), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    address_line: Mapped[str] = mapped_column(Text())
    formatted_address: Mapped[str] = mapped_column(Text())
    validation_status: Mapped[str] = mapped_column(String(20), default="VALIDATED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ShipmentAddress(Base):
    __tablename__ = "shipment_addresses"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('ORIGIN', 'DESTINATION')",
            name="ck_shipment_addresses_kind",
        ),
        Index("ix_shipment_addresses_address_id", "address_id"),
    )

    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), primary_key=True
    )
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    address_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("addresses.id", ondelete="RESTRICT")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    shipment: Mapped[ShipmentRecord] = relationship(back_populates="addresses")
    address: Mapped[AddressRecord] = relationship()


class CarrierDeliveryDelay(Base):
    """Registro de entregas realizadas después de la fecha deseada."""

    __tablename__ = "carrier_delivery_delays"
    __table_args__ = (
        UniqueConstraint("shipment_id", name="uq_carrier_delivery_delays_shipment"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    carrier_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    desired_delivery_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    actual_delivery_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    delay_seconds: Mapped[int] = mapped_column(Integer)
    delay_days: Mapped[int] = mapped_column(Integer, default=0)
    delay_hours: Mapped[int] = mapped_column(Integer, default=0)
    delay_minutes: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class DeliveryValidation(Base):
    """Validación de entrega del transportador con tiempos y comentario."""

    __tablename__ = "delivery_validations"
    __table_args__ = (
        UniqueConstraint("shipment_id", name="uq_delivery_validations_shipment"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    carrier_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    picked_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    elapsed_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    estimated_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    difference_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    comment: Mapped[str] = mapped_column(Text(), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ShipmentPickupHandover(Base):
    """Datos de quien entrega el paquete al transportista en la recogida autónoma."""

    __tablename__ = "shipment_pickup_handovers"
    __table_args__ = (
        UniqueConstraint("shipment_id", name="uq_shipment_pickup_handovers_shipment"),
        CheckConstraint(
            "party_type IN ('tercero')",
            name="ck_shipment_pickup_handovers_party_type",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    party_type: Mapped[str] = mapped_column(String(20), default="tercero", server_default="tercero")
    name: Mapped[str] = mapped_column(String(160))
    document: Mapped[str] = mapped_column(String(40))
    phone: Mapped[str] = mapped_column(String(40), default="")
    relationship: Mapped[str] = mapped_column(String(80), default="")
    observation: Mapped[str] = mapped_column(Text(), default="")
    recorded_by_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ShipmentReturn(Base):
    """Registro de una devolución: rechazo del paquete por parte del receptor."""

    __tablename__ = "shipment_returns"
    __table_args__ = (
        UniqueConstraint("shipment_id", name="uq_shipment_returns_shipment"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    recipient_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    comment: Mapped[str] = mapped_column(Text(), default="")
    unchecked_checks: Mapped[str] = mapped_column(Text(), default="[]")
    qr_generated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    return_qr_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    return_qr_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    return_qr_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    qr_latitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    qr_longitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 7), nullable=True)
    qr_accuracy_m: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    carrier_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="fk_shipment_returns_carrier_id_users",
            ondelete="SET NULL",
        ),
        nullable=True,
        index=True,
    )
    delivery_qr_generated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    return_delivery_qr_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    return_delivery_qr_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    return_delivery_qr_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivery_qr_latitude: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 7), nullable=True
    )
    delivery_qr_longitude: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 7), nullable=True
    )
    delivery_qr_accuracy_m: Mapped[Decimal | None] = mapped_column(
        Numeric(8, 2), nullable=True
    )
    received_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    received_by: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="fk_shipment_returns_received_by_users",
            ondelete="SET NULL",
        ),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
