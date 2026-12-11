from __future__ import annotations

import html
import mimetypes
import re
import smtplib
import ssl
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, formatdate, getaddresses, make_msgid
from typing import Any

from jinja2 import Environment, StrictUndefined, TemplateError

from app.email.config import EmailSettings, email_settings

AddressInput = str | Iterable[str] | None

_SCRIPT_STYLE_PATTERN = re.compile(r"(?is)<(script|style)\b[^>]*>.*?</\1>")
_BREAK_PATTERN = re.compile(r"(?i)<br\s*/?>")
_BLOCK_END_PATTERN = re.compile(
    r"(?i)</(?:p|div|h[1-6]|li|tr|table|section|article|header|footer|blockquote)\s*>"
)
_TAG_PATTERN = re.compile(r"<[^>]+>")
_SPACE_PATTERN = re.compile(r"[ \t]+")
_BLANK_LINES_PATTERN = re.compile(r"\n{3,}")
_RESERVED_HEADERS = {
    "bcc",
    "cc",
    "content-type",
    "date",
    "from",
    "message-id",
    "mime-version",
    "reply-to",
    "subject",
    "to",
}


class EmailError(Exception):
    pass


class EmailConfigurationError(EmailError):
    pass


class EmailDeliveryError(EmailError):
    pass


@dataclass(frozen=True, slots=True)
class EmailAttachment:
    filename: str
    content: bytes
    mime_type: str | None = None


@dataclass(frozen=True, slots=True)
class EmailSendResult:
    message_id: str
    recipients: tuple[str, ...]


def _single_line(value: str, field: str) -> str:
    cleaned = value.strip()
    if "\r" in cleaned or "\n" in cleaned:
        raise EmailConfigurationError(f"{field} no puede contener saltos de línea")
    return cleaned


def _normalize_addresses(value: AddressInput, field: str) -> tuple[list[str], list[str]]:
    if value is None:
        return [], []

    raw_addresses = [value] if isinstance(value, str) else list(value)
    parsed = getaddresses([address for address in raw_addresses if address.strip()])
    header_addresses: list[str] = []
    envelope_addresses: list[str] = []
    seen: set[str] = set()

    for name, address in parsed:
        clean_address = _single_line(address, field)
        if not clean_address:
            continue
        if (
            clean_address.count("@") != 1
            or clean_address.startswith("@")
            or clean_address.endswith("@")
        ):
            raise EmailConfigurationError(
                f"{field} contiene una dirección inválida: {clean_address}"
            )
        normalized = clean_address.lower()
        if normalized in seen:
            continue
        seen.add(normalized)
        clean_name = _single_line(name, field) if name else ""
        formatted = formataddr((clean_name, clean_address)) if clean_name else clean_address
        header_addresses.append(formatted)
        envelope_addresses.append(clean_address)

    if raw_addresses and not envelope_addresses:
        raise EmailConfigurationError(f"{field} no contiene direcciones válidas")
    return header_addresses, envelope_addresses


def _html_to_text(value: str) -> str:
    text = _SCRIPT_STYLE_PATTERN.sub(" ", value)
    text = _BREAK_PATTERN.sub("\n", text)
    text = _BLOCK_END_PATTERN.sub("\n\n", text)
    text = _TAG_PATTERN.sub(" ", text)
    text = html.unescape(text)
    text = _SPACE_PATTERN.sub(" ", text)
    text = "\n".join(line.strip() for line in text.splitlines())
    return _BLANK_LINES_PATTERN.sub("\n\n", text).strip()


class EmailService:
    def __init__(
        self,
        settings: EmailSettings | None = None,
        *,
        smtp_factory: Callable[..., Any] | None = None,
        smtp_ssl_factory: Callable[..., Any] | None = None,
    ) -> None:
        self._settings = settings or email_settings
        self._smtp_factory = smtp_factory or smtplib.SMTP
        self._smtp_ssl_factory = smtp_ssl_factory or smtplib.SMTP_SSL
        self._environment = Environment(autoescape=True, undefined=StrictUndefined)

    def send_email(
        self,
        *,
        to: AddressInput,
        subject: str,
        template: str,
        context: Mapping[str, Any] | None = None,
        content: str | None = None,
        from_email: str | None = None,
        from_name: str | None = None,
        cc: AddressInput = None,
        bcc: AddressInput = None,
        reply_to: AddressInput = None,
        attachments: Iterable[EmailAttachment] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> EmailSendResult:
        settings = self._settings
        if not settings.enabled:
            raise EmailConfigurationError("El servicio de email está deshabilitado")

        sender_address = _single_line(
            settings.from_address if from_email is None else from_email,
            "from_email",
        )
        sender_name = _single_line(
            from_name if from_name is not None else settings.from_name,
            "from_name",
        )
        parsed_sender = getaddresses([sender_address])
        if (
            len(parsed_sender) != 1
            or parsed_sender[0][0]
            or sender_address.count("@") != 1
        ):
            raise EmailConfigurationError(
                "from_email debe contener solo una dirección válida"
            )
        sender_address = parsed_sender[0][1]
        if not subject.strip():
            raise EmailConfigurationError("subject es obligatorio")

        to_headers, to_envelopes = _normalize_addresses(to, "to")
        if not to_envelopes:
            raise EmailConfigurationError("to debe incluir al menos un destinatario")
        cc_headers, cc_envelopes = _normalize_addresses(cc, "cc")
        _, bcc_envelopes = _normalize_addresses(bcc, "bcc")
        reply_headers, _ = _normalize_addresses(reply_to, "reply_to")

        try:
            rendered_html = self._environment.from_string(template).render(dict(context or {}))
        except (TemplateError, TypeError, ValueError) as exc:
            raise EmailDeliveryError(f"No se pudo renderizar la plantilla HTML: {exc}") from exc

        rendered_text = content if content is not None else _html_to_text(rendered_html)
        if not rendered_text.strip():
            rendered_text = "Este correo requiere un cliente compatible con HTML."

        message = EmailMessage()
        message["Subject"] = _single_line(subject, "subject")
        message["From"] = (
            formataddr((sender_name, sender_address)) if sender_name else sender_address
        )
        message["To"] = ", ".join(to_headers)
        if cc_headers:
            message["Cc"] = ", ".join(cc_headers)
        if reply_headers:
            message["Reply-To"] = ", ".join(reply_headers)
        message["Date"] = formatdate(localtime=True)
        domain = sender_address.rsplit("@", 1)[-1]
        message_id = make_msgid(domain=domain)
        message["Message-ID"] = message_id

        for name, value in (headers or {}).items():
            clean_name = _single_line(str(name), "headers")
            clean_value = _single_line(str(value), f"headers[{clean_name}]")
            if clean_name.lower() in _RESERVED_HEADERS:
                raise EmailConfigurationError(f"El header {clean_name} está reservado")
            message[clean_name] = clean_value

        message.set_content(rendered_text)
        message.add_alternative(rendered_html, subtype="html")

        for attachment in attachments or ():
            attachment_name = _single_line(attachment.filename, "attachment.filename")
            if not attachment_name:
                raise EmailConfigurationError("El nombre del adjunto es obligatorio")
            if not isinstance(attachment.content, bytes):
                raise EmailConfigurationError("El contenido del adjunto debe ser bytes")
            resolved_type = attachment.mime_type or mimetypes.guess_type(attachment_name)[0]
            maintype, _, subtype = (resolved_type or "application/octet-stream").partition("/")
            if not maintype or not subtype:
                raise EmailConfigurationError(
                    f"Tipo MIME inválido para el adjunto {attachment_name}"
                )
            message.add_attachment(
                attachment.content,
                maintype=maintype,
                subtype=subtype,
                filename=attachment_name,
            )

        envelope = list(dict.fromkeys([*to_envelopes, *cc_envelopes, *bcc_envelopes]))

        try:
            if settings.smtp_use_ssl:
                context = ssl.create_default_context()
                client = self._smtp_ssl_factory(
                    settings.smtp_host,
                    settings.smtp_port,
                    timeout=settings.smtp_timeout_seconds,
                    context=context,
                )
            else:
                client = self._smtp_factory(
                    settings.smtp_host,
                    settings.smtp_port,
                    timeout=settings.smtp_timeout_seconds,
                )

            with client as smtp:
                smtp.ehlo()
                if settings.smtp_use_starttls and not settings.smtp_use_ssl:
                    smtp.starttls(context=ssl.create_default_context())
                    smtp.ehlo()
                if settings.smtp_username:
                    smtp.login(
                        settings.smtp_username,
                        settings.smtp_password.get_secret_value(),
                    )
                smtp.send_message(message, from_addr=sender_address, to_addrs=envelope)
        except (OSError, smtplib.SMTPException) as exc:
            raise EmailDeliveryError(f"No se pudo enviar el correo: {exc}") from exc

        return EmailSendResult(message_id=message_id, recipients=tuple(envelope))

    sendEmail = send_email


def sendEmail(
    *,
    to: AddressInput,
    subject: str,
    template: str,
    context: Mapping[str, Any] | None = None,
    content: str | None = None,
    from_email: str | None = None,
    from_name: str | None = None,
    cc: AddressInput = None,
    bcc: AddressInput = None,
    reply_to: AddressInput = None,
    attachments: Iterable[EmailAttachment] | None = None,
    headers: Mapping[str, str] | None = None,
) -> EmailSendResult:
    return email_service.send_email(
        to=to,
        subject=subject,
        template=template,
        context=context,
        content=content,
        from_email=from_email,
        from_name=from_name,
        cc=cc,
        bcc=bcc,
        reply_to=reply_to,
        attachments=attachments,
        headers=headers,
    )


send_email = sendEmail
email_service = EmailService()
