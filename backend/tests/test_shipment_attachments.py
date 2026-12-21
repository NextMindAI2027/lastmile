from __future__ import annotations

import unittest
from datetime import datetime, timezone
from uuid import UUID

from app.shipments.attachments import (
    ATTACHMENT_KINDS,
    ATTACHMENT_SUFFIXES,
    MAX_DOCUMENTS_PER_SHIPMENT,
    assigned_document_name,
    can_download_attachment,
    normalize_document_number,
    valid_attachment_kind,
)


class ShipmentAttachmentHelperTests(unittest.TestCase):
    def test_normalizes_document_number(self) -> None:
        self.assertEqual(normalize_document_number("  FAC  2026-001  "), "FAC 2026-001")

    def test_accepts_all_document_types(self) -> None:
        self.assertEqual(set(ATTACHMENT_KINDS), {"remision", "factura", "nota_credito", "otro"})
        for kind in ATTACHMENT_KINDS:
            self.assertEqual(valid_attachment_kind(f" {kind.upper()} "), kind)

    def test_rejects_unknown_document_type(self) -> None:
        self.assertIsNone(valid_attachment_kind("firma"))

    def test_builds_standard_assigned_name(self) -> None:
        shipment_id = UUID("a1b2c3d4-0000-0000-0000-000000000000")
        name = assigned_document_name(
            shipment_id,
            "factura",
            " FAC/2026 001 ",
            ".PDF",
            datetime(2026, 11, 17, 12, tzinfo=timezone.utc),
        )

        self.assertEqual(name, "A1B2C3D4_FAC_FAC_2026_001_17-11-2026.pdf")

    def test_uses_fallback_when_number_is_missing(self) -> None:
        shipment_id = UUID("a1b2c3d4-0000-0000-0000-000000000000")
        name = assigned_document_name(
            shipment_id,
            "otro",
            "",
            ".docx",
            datetime(2026, 11, 17, 12, tzinfo=timezone.utc),
        )

        self.assertEqual(name, "A1B2C3D4_OTR_SIN_NUMERO_17-11-2026.docx")

    def test_document_limits_and_suffixes(self) -> None:
        self.assertEqual(MAX_DOCUMENTS_PER_SHIPMENT, 50)
        self.assertTrue({".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx", ".xls", ".xlsx"} <= ATTACHMENT_SUFFIXES)

    def test_sender_recipient_or_admin_can_download_documents(self) -> None:
        for kind in ATTACHMENT_KINDS:
            self.assertFalse(
                can_download_attachment(kind, is_sender=False, is_recipient=False)
            )
            self.assertTrue(
                can_download_attachment(kind, is_sender=True, is_recipient=False)
            )
            self.assertTrue(
                can_download_attachment(kind, is_sender=False, is_recipient=True)
            )
            self.assertTrue(
                can_download_attachment(
                    kind,
                    is_sender=False,
                    is_recipient=False,
                    is_admin=True,
                )
            )

    def test_evidence_attachments_remain_available_to_participants(self) -> None:
        self.assertTrue(
            can_download_attachment("firma", is_sender=False, is_recipient=False)
        )
        self.assertTrue(
            can_download_attachment("foto", is_sender=False, is_recipient=False)
        )


if __name__ == "__main__":
    unittest.main()
