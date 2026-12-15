from datetime import datetime
from io import BytesIO
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.timezone import to_local
from app.shipments.receipt import _image_flowable, _image_grid
from app.shipping_routes.schemas import RouteReceiptOut

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def _format_date(value) -> str:
    if value is None:
        return "---"
    if isinstance(value, datetime):
        return to_local(value).strftime("%d/%m/%Y %H:%M")
    return value.strftime("%d/%m/%Y %H:%M")


def build_route_receipt_pdf(receipt: RouteReceiptOut) -> bytes:
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title=f"Recibo ruta {receipt.route_code}",
        author="Envío Fácil",
    )
    base = getSampleStyleSheet()
    styles = {
        "title": ParagraphStyle(
            "RouteReceiptTitle",
            parent=base["Title"],
            fontSize=20,
            leading=24,
            textColor=colors.HexColor("#111827"),
            alignment=0,
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "RouteReceiptSubtitle",
            parent=base["Normal"],
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#475569"),
        ),
        "section": ParagraphStyle(
            "RouteReceiptSection",
            parent=base["Heading2"],
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#1E293B"),
            spaceBefore=10,
            spaceAfter=6,
        ),
        "normal": ParagraphStyle(
            "RouteReceiptNormal",
            parent=base["Normal"],
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#334155"),
        ),
        "small": ParagraphStyle(
            "RouteReceiptSmall",
            parent=base["Normal"],
            fontSize=8,
            leading=11,
            textColor=colors.HexColor("#475569"),
        ),
        "caption": ParagraphStyle(
            "RouteReceiptCaption",
            parent=base["Normal"],
            fontSize=7,
            leading=9,
            alignment=1,
            textColor=colors.HexColor("#475569"),
        ),
    }

    story = [
        Paragraph("RECIBO DE ENTREGA", styles["title"]),
        Paragraph(
            f"Ruta <b>{receipt.route_code}</b> · Parada de {receipt.recipient_name}",
            styles["subtitle"],
        ),
        Spacer(1, 10),
    ]

    info_rows = [
        ["Remitente", receipt.sender_name or "---"],
        ["Transportador", receipt.carrier_name or "---"],
        ["Destinatario", receipt.recipient_name],
        ["Documento / correo", receipt.recipient_email or "---"],
        ["Teléfono", receipt.recipient_phone or "---"],
        ["Dirección de entrega", receipt.address],
        ["Estado de la parada", receipt.status.replace("_", " ")],
        ["Fecha de entrega", _format_date(receipt.delivered_at)],
        ["Total de paquetes", str(receipt.total_packages)],
        ["Peso total", f"{receipt.total_weight_kg} kg"],
    ]
    info_table = Table(
        [[Paragraph(f"<b>{label}</b>", styles["small"]), Paragraph(str(value), styles["small"])] for label, value in info_rows],
        colWidths=[45 * mm, 125 * mm],
    )
    info_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.extend([info_table, Spacer(1, 12), Paragraph("PAQUETES RECIBIDOS", styles["section"])])

    package_rows = [[
        Paragraph("<b>Código</b>", styles["small"]),
        Paragraph("<b>Descripción</b>", styles["small"]),
        Paragraph("<b>Peso</b>", styles["small"]),
        Paragraph("<b>Estado</b>", styles["small"]),
        Paragraph("<b>Entrega</b>", styles["small"]),
    ]]
    for package in receipt.packages:
        package_rows.append([
            Paragraph(package.code, styles["small"]),
            Paragraph(package.description or "---", styles["small"]),
            Paragraph(f"{package.weight_kg} kg", styles["small"]),
            Paragraph(package.status.replace("_", " "), styles["small"]),
            Paragraph(_format_date(package.delivered_at), styles["small"]),
        ])

    package_table = Table(package_rows, colWidths=[24 * mm, 74 * mm, 18 * mm, 30 * mm, 28 * mm], repeatRows=1)
    package_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E2E8F0")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.extend([
        package_table,
    ])

    code_by_shipment = {package.id: package.code for package in receipt.packages}
    evidence_cells = []
    for attachment in receipt.attachments:
        if attachment.kind not in {"firma", "foto"}:
            continue
        absolute_path = PROJECT_ROOT / attachment.file_path
        if not absolute_path.is_file():
            continue
        image = _image_flowable(absolute_path, 78 * mm, 62 * mm)
        if image is None:
            continue
        label = "Firma del receptor" if attachment.kind == "firma" else "Foto de entrega"
        code = code_by_shipment.get(str(attachment.shipment_id), "")
        evidence_cells.append((image, f"{label} · {code}".strip(" ·")))

    if evidence_cells:
        story.extend([
            Paragraph("EVIDENCIA DE ENTREGA", styles["section"]),
            *_image_grid(evidence_cells, styles),
        ])

    story.extend([
        Spacer(1, 16),
        Paragraph(
            "Este recibo certifica la entrega de los paquetes listados en la parada indicada. "
            "La confirmación fue registrada por el receptor mediante firma digital.",
            styles["normal"],
        ),
    ])

    document.build(story)
    return buffer.getvalue()
