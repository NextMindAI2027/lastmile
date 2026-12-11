from enum import StrEnum


class AggregateType(StrEnum):
    USER = "user"
    SHIPMENT = "shipment"
    FREIGHT_BID = "freight_bid"
    MESSAGE = "message"
    ATTACHMENT = "attachment"
    NOTIFICATION = "notification"
    QR_CODE = "qr_code"
    TRANSACTION = "transaction"
    WALLET = "wallet"
    BLOCKCHAIN_ANCHOR = "blockchain_anchor"


class EventType(StrEnum):
    # Cuenta y sesión
    USER_REGISTERED = "UserRegistered"
    USER_PROFILE_UPDATED = "UserProfileUpdated"
    USER_AUTHENTICATED = "UserAuthenticated"
    PASSWORD_CHANGED = "PasswordChanged"
    USER_SIGNED_OUT = "UserSignedOut"
    # Solicitudes, pujas y logística
    SHIPMENT_REQUESTED = "ShipmentRequested"
    SHIPMENT_UPDATED = "ShipmentUpdated"
    SHIPMENT_CANCELLED = "ShipmentCancelled"
    FREIGHT_BID_SUBMITTED = "FreightBidSubmitted"
    FREIGHT_BID_WITHDRAWN = "FreightBidWithdrawn"
    FREIGHT_BID_ACCEPTED = "FreightBidAccepted"
    CARRIER_ASSIGNED = "CarrierAssigned"
    PICKUP_CONFIRMED = "PickupConfirmed"
    SHIPMENT_STATUS_CHANGED = "ShipmentStatusChanged"
    DELIVERY_RECEIVED = "DeliveryReceived"
    DELIVERY_RATED = "DeliveryRated"
    # Comunicación y archivos
    MESSAGE_SENT = "MessageSent"
    MESSAGE_READ = "MessageRead"
    ATTACHMENT_UPLOADED = "AttachmentUploaded"
    PHOTO_CAPTURED = "PhotoCaptured"
    NOTIFICATION_CREATED = "NotificationCreated"
    NOTIFICATION_READ = "NotificationRead"
    # QR, pagos y trazabilidad
    QR_CODE_CREATED = "QrCodeCreated"
    QR_CODE_SCANNED = "QrCodeScanned"
    TRANSACTION_INITIATED = "TransactionInitiated"
    TRANSACTION_CONFIRMED = "TransactionConfirmed"
    TRANSACTION_REJECTED = "TransactionRejected"
    WALLET_TRANSACTION_RECORDED = "WalletTransactionRecorded"
    BLOCKCHAIN_ANCHOR_REQUESTED = "BlockchainAnchorRequested"
    BLOCKCHAIN_ANCHOR_CONFIRMED = "BlockchainAnchorConfirmed"
    BLOCKCHAIN_ANCHOR_FAILED = "BlockchainAnchorFailed"


EVENT_TYPES = {event.value for event in EventType}
AGGREGATE_TYPES = {aggregate.value for aggregate in AggregateType}
