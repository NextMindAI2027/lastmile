from __future__ import annotations

import smtplib
import ssl
import unittest

from pydantic import ValidationError

from app.email import (
    EmailAttachment,
    EmailConfigurationError,
    EmailDeliveryError,
    EmailService,
    EmailSettings,
)


class FakeSMTP:
    instances: list[FakeSMTP] = []

    def __init__(
        self,
        host: str,
        port: int,
        *,
        timeout: float,
        context: ssl.SSLContext | None = None,
    ) -> None:
        self.host = host
        self.port = port
        self.timeout = timeout
        self.context = context
        self.calls: list[str | tuple[str, object]] = []
        self.message = None
        self.from_addr = None
        self.to_addrs: list[str] = []
        self.instances.append(self)

    def __enter__(self) -> FakeSMTP:
        self.calls.append("enter")
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        self.calls.append("exit")

    def ehlo(self) -> None:
        self.calls.append("ehlo")

    def starttls(self, *, context: ssl.SSLContext | None = None) -> None:
        self.calls.append(("starttls", context))

    def login(self, username: str, password: str) -> None:
        self.calls.append(("login", username, password))

    def send_message(self, message, *, from_addr: str, to_addrs: list[str]) -> dict:
        self.calls.append("send_message")
        self.message = message
        self.from_addr = from_addr
        self.to_addrs = to_addrs
        return {}


class FailingSMTP(FakeSMTP):
    def send_message(self, message, *, from_addr: str, to_addrs: list[str]) -> dict:
        raise smtplib.SMTPServerDisconnected("conexión interrumpida")


def build_settings(**overrides) -> EmailSettings:
    values = {
        "enabled": True,
        "smtp_host": "smtp.test.local",
        "smtp_port": 587,
        "smtp_username": "usuario",
        "smtp_password": "secreto",
        "smtp_use_starttls": True,
        "smtp_use_ssl": False,
        "smtp_timeout_seconds": 10,
        "from_address": "no-reply@test.local",
        "from_name": "Equipo",
    }
    values.update(overrides)
    return EmailSettings(**values)


class EmailServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        FakeSMTP.instances.clear()

    def test_send_renders_html_and_keeps_bcc_private(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        result = service.send_email(
            to=["Ana <ana@example.com>", "ana@example.com"],
            subject="Hola",
            template="<p>Hola {{ name }}</p>",
            context={"name": "<Ana>"},
            cc="copia@example.com",
            bcc=["oculto@example.com", "ana@example.com"],
            reply_to="soporte@example.com",
            headers={"X-Campaign": "bienvenida"},
        )

        client = FakeSMTP.instances[0]
        message = client.message
        self.assertIsNotNone(message)
        self.assertEqual(message["To"], "Ana <ana@example.com>")
        self.assertEqual(message["Cc"], "copia@example.com")
        self.assertEqual(message["Reply-To"], "soporte@example.com")
        self.assertIsNone(message["Bcc"])
        self.assertEqual(message["X-Campaign"], "bienvenida")
        self.assertEqual(client.from_addr, "no-reply@test.local")
        self.assertEqual(
            client.to_addrs,
            ["ana@example.com", "copia@example.com", "oculto@example.com"],
        )
        self.assertEqual(result.recipients, tuple(client.to_addrs))
        self.assertTrue(result.message_id.startswith("<"))
        starttls_calls = [
            call for call in client.calls if isinstance(call, tuple) and call[0] == "starttls"
        ]
        self.assertEqual(len(starttls_calls), 1)
        self.assertIsInstance(starttls_calls[0][1], ssl.SSLContext)
        self.assertIn(("login", "usuario", "secreto"), client.calls)

        html_body = message.get_body(preferencelist=("html",)).get_content()
        text_body = message.get_body(preferencelist=("plain",)).get_content()
        self.assertIn("Hola &lt;Ana&gt;", html_body)
        self.assertIn("Hola <Ana>", text_body)

    def test_attachments_are_added(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        service.send_email(
            to="ana@example.com",
            subject="Adjunto",
            template="<p>Comprobante</p>",
            attachments=[EmailAttachment("comprobante.txt", b"contenido")],
        )

        message = FakeSMTP.instances[0].message
        attachments = list(message.iter_attachments())
        self.assertEqual(len(attachments), 1)
        self.assertEqual(attachments[0].get_filename(), "comprobante.txt")
        self.assertEqual(attachments[0].get_payload(decode=True), b"contenido")

    def test_content_override_is_used_as_plain_text(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        service.send_email(
            to="ana@example.com",
            subject="Texto",
            template="<p>HTML {{ valor }}</p>",
            content="Texto explícito",
            context={"valor": "oculto"},
        )

        message = FakeSMTP.instances[0].message
        text_body = message.get_body(preferencelist=("plain",)).get_content()
        self.assertIn("Texto explícito", text_body)

    def test_disabled_service_does_not_connect(self) -> None:
        service = EmailService(
            build_settings(enabled=False, smtp_username="", smtp_password=""),
            smtp_factory=FakeSMTP,
        )

        with self.assertRaises(EmailConfigurationError):
            service.send_email(to="ana@example.com", subject="Hola", template="<p>Hola</p>")

        self.assertEqual(FakeSMTP.instances, [])

    def test_ssl_configuration_uses_ssl_transport(self) -> None:
        service = EmailService(
            build_settings(
                smtp_port=465,
                smtp_use_starttls=False,
                smtp_use_ssl=True,
                smtp_username="",
                smtp_password="",
            ),
            smtp_ssl_factory=FakeSMTP,
        )

        service.send_email(to="ana@example.com", subject="Hola", template="<p>Hola</p>")

        client = FakeSMTP.instances[0]
        self.assertIsInstance(client.context, ssl.SSLContext)
        tuple_calls = [call for call in client.calls if isinstance(call, tuple)]
        self.assertNotIn("starttls", [call[0] for call in tuple_calls])
        self.assertEqual(client.port, 465)

    def test_ssl_and_starttls_are_mutually_exclusive(self) -> None:
        with self.assertRaises(ValidationError):
            build_settings(smtp_use_ssl=True, smtp_use_starttls=True)

    def test_enabled_service_requires_host(self) -> None:
        with self.assertRaises(ValidationError):
            build_settings(smtp_host="")

    def test_header_injection_is_rejected(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        with self.assertRaises(EmailConfigurationError):
            service.send_email(
                to="ana@example.com",
                subject="Hola\r\nBcc: atacante@example.com",
                template="<p>Hola</p>",
            )

        self.assertEqual(FakeSMTP.instances, [])

    def test_reserved_headers_are_rejected(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        with self.assertRaises(EmailConfigurationError):
            service.send_email(
                to="ana@example.com",
                subject="Hola",
                template="<p>Hola</p>",
                headers={"Bcc": "atacante@example.com"},
            )

        self.assertEqual(FakeSMTP.instances, [])

    def test_missing_template_variable_raises_delivery_error(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FakeSMTP)

        with self.assertRaises(EmailDeliveryError):
            service.send_email(
                to="ana@example.com",
                subject="Hola",
                template="<p>Hola {{ nombre }}</p>",
            )

        self.assertEqual(FakeSMTP.instances, [])

    def test_smtp_failures_are_wrapped(self) -> None:
        service = EmailService(build_settings(), smtp_factory=FailingSMTP)

        with self.assertRaises(EmailDeliveryError):
            service.send_email(to="ana@example.com", subject="Hola", template="<p>Hola</p>")


if __name__ == "__main__":
    unittest.main()
