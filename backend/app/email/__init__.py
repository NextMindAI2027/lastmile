from app.email.config import EmailSettings, email_settings
from app.email.service import (
    EmailAttachment,
    EmailConfigurationError,
    EmailDeliveryError,
    EmailError,
    EmailSendResult,
    EmailService,
    email_service,
    sendEmail,
    send_email,
)

__all__ = [
    "EmailAttachment",
    "EmailConfigurationError",
    "EmailDeliveryError",
    "EmailError",
    "EmailSendResult",
    "EmailService",
    "EmailSettings",
    "email_service",
    "email_settings",
    "sendEmail",
    "send_email",
]
