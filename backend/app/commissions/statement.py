"""PDF generation for commission account statements (cuentas de cobro)."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.auth.models import AppUser
from app.commissions.schemas import (
    AdminChargeShipmentDetailOut,
    AdminCommissionSettlementOut,
    UserAccountStatementLineOut,
)
from app.core.timezone import to_local

NAVY = colors.HexColor("#0b2545")
BLUE = colors.HexColor("#1d4ed8")
LIGHT = colors.HexColor("#f3f6fb")
MUTED = colors.HexColor("#5f6b7a")
BORDER = colors.HexColor("#d9e1ec")

ROLE_LABELS = {
    "remitente": "Remitente",
    "transportista": "Transportista",
    "receptor": "Receptor",
    "destinatario": "Receptor",
    "administrador": "Administrador",
    "admin": "Administrador",
}
CHARGE_KIND_LABELS = {"freight": "Comisión de flete", "vas": "Servicio VAS"}
VAS_SERVICE_LABELS = {
    "tracking": "Tracking del envío",
    "documents": "Gestión de documentos adjuntos",
    "evidence": "Evidencia de envío",
}
EVENT_LABELS = {"pickup": "Recogida", "delivery": "Entrega", "vas": "Uso VAS"}
PAYMENT_TIMING_LABELS = {
    "pago_recogida": "Pago en recogida",
    "contra_entrega": "Contra entrega",
    "por_demanda": "Por demanda",
}
ACCOUNT_STATUS_LABELS = {"active": "Activa", "suspended": "Suspendida", "closed": "Cerrada"}


def _money(value: Decimal | None, currency: str = "COP") -> str:
    if value is None:
        return "No registrado"
    amount = f"{Decimal(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{currency} {amount}"


def _text(value: str | None, fallback: str = "No registrado") -> str:
    normalized = (value or "").strip()
    return normalized or fallback


def _date(value: datetime | None) -> str:
    if value is None:
        return "No registrada"
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def _detail_label(settlement: AdminCommissionSettlementOut) -> str:
    if settlement.charge_kind == "vas":
        service = VAS_SERVICE_LABELS.get(settlement.vas_service or "", "Servicio adicional")
        return f"Servicio VAS · {service}"
    event = EVENT_LABELS.get(settlement.event, settlement.event)
    return f"Comisión de flete · {event}"


def _info_table(rows: list[tuple[str, str]], styles) -> Table:
    data = [
        [Paragraph(f"<b>{escape(label)}</b>", styles["cell"]), Paragraph(escape(value), styles["cell"])]
        for label, value in rows
    ]
    table = Table(data, colWidths=[42 * mm, 117 * mm], hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BACKGROUND", (0, 0), (0, -1), LIGHT),
                ("TEXTCOLOR", (0, 0), (0, -1), NAVY),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return table


def _detail_table(settlement: AdminCommissionSettlementOut) -> Table:
    concept = _detail_label(settlement)
    payment_label = PAYMENT_TIMING_LABELS.get(settlement.payment_timing, settlement.payment_timing)
    rows = [["Concepto", "Tarifa aplicada", "Tipo", "Valor tarifa", "Monto aplicado"]]
    items = settlement.items or []
    if not items:
        rows.append([f"{concept} · {payment_label}", "-", "-", "-", _money(settlement.total_amount, settlement.currency)])
    else:
        for item in items:
            if item.tariff_type == "porcentaje":
                value_label = f"{item.tariff_value}%"
                type_label = "Porcentaje"
            else:
                value_label = _money(item.tariff_value, "USD")
                type_label = "Fijo" if item.tariff_type == "fijo" else "Por envío"
            rows.append(
                [
                    f"{concept} · {payment_label}",
                    item.tariff_name,
                    type_label,
                    value_label,
                    _money(item.applied_amount, item.currency),
                ]
            )
    table = Table(rows, colWidths=[43 * mm, 45 * mm, 18 * mm, 25 * mm, 28 * mm], hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.6),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return table


def build_account_statement_pdf(
    *,
    statement_number: str,
    generated_at: datetime,
    settlement: AdminCommissionSettlementOut,
    shipment: AdminChargeShipmentDetailOut,
    actor: AppUser | None = None,
) -> bytes:
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=24 * mm,
        title=f"Cuenta de cobro {statement_number}",
        author="Envío Fácil",
    )

    base_styles = getSampleStyleSheet()
    styles = {
        "title": ParagraphStyle(
            "StatementTitle",
            parent=base_styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=22,
            leading=26,
            textColor=NAVY,
            alignment=TA_LEFT,
            spaceAfter=2,
        ),
        "brand": ParagraphStyle(
            "StatementBrand",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=17,
            textColor=BLUE,
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "StatementSubtitle",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=13,
            textColor=MUTED,
        ),
        "section": ParagraphStyle(
            "StatementSection",
            parent=base_styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=NAVY,
            spaceBefore=12,
            spaceAfter=6,
        ),
        "cell": ParagraphStyle(
            "StatementCell",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=8.8,
            leading=12,
            textColor=colors.HexColor("#1f2937"),
        ),
        "note": ParagraphStyle(
            "StatementNote",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=8,
            leading=12,
            textColor=MUTED,
            spaceBefore=8,
        ),
        "total": ParagraphStyle(
            "StatementTotal",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=17,
            textColor=NAVY,
        ),
    }

    def footer(canvas, doc) -> None:
        canvas.saveState()
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(doc.leftMargin, 16 * mm, A4[0] - doc.rightMargin, 16 * mm)
        canvas.setFillColor(MUTED)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(
            doc.leftMargin,
            11 * mm,
            "Envío Fácil · Cuenta de cobro generada automáticamente",
        )
        canvas.drawRightString(
            A4[0] - doc.rightMargin,
            11 * mm,
            f"Página {canvas.getPageNumber()}",
        )
        canvas.restoreState()

    role_label = ROLE_LABELS.get(settlement.user_role, settlement.user_role or "Usuario")
    account_status = ACCOUNT_STATUS_LABELS.get(settlement.account_status, settlement.account_status)
    story = [
        Paragraph("Envío Fácil", styles["brand"]),
        Paragraph("CUENTA DE COBRO", styles["title"]),
        Paragraph(
            f"Número: <b>{escape(statement_number)}</b> · Fecha de generación: "
            f"{escape(_date(generated_at))}",
            styles["subtitle"],
        ),
        Spacer(1, 8),
        Paragraph("Actor responsable del cobro", styles["section"]),
        _info_table(
            [
                ("Nombre", _text(settlement.user_name)),
                ("Rol", _text(role_label)),
                ("Correo electrónico", _text(settlement.user_email)),
                ("Empresa", _text(actor.company if actor else None)),
                ("Teléfono", _text(actor.phone if actor else None)),
                ("Ciudad", _text(actor.city if actor else None)),
                ("Estado de la cuenta", _text(account_status)),
            ],
            styles,
        ),
        Paragraph("Información del envío", styles["section"]),
        _info_table(
            [
                ("Código de envío", _text(shipment.code)),
                ("Estado", _text(shipment.status)),
                ("Origen", _text(shipment.origin)),
                ("Destino", _text(shipment.destination)),
                ("Descripción", _text(shipment.description)),
                ("Remitente", _text(shipment.sender_name)),
                ("Transportador", _text(shipment.carrier_name)),
                ("Receptor", _text(shipment.recipient_name)),
                ("Valor del flete", _money(shipment.freight_amount, shipment.freight_currency)),
                ("Fecha de liquidación", _date(settlement.settled_at)),
            ],
            styles,
        ),
        Paragraph("Detalle del cobro", styles["section"]),
        _detail_table(settlement),
        Spacer(1, 12),
        Table(
            [
                [
                    Paragraph("Total a pagar", styles["total"]),
                    Paragraph(
                        f"<para alignment='right'>{escape(_money(settlement.total_amount, settlement.currency))}</para>",
                        styles["total"],
                    ),
                ]
            ],
            colWidths=[100 * mm, 59 * mm],
            hAlign="LEFT",
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                    ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 9),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
                ]
            ),
        ),
        Paragraph(
            "Este documento liquida los conceptos registrados en la cuenta del actor para el envío indicado. "
            "El detalle completo de tarifas y el estado de la cuenta están disponibles en la plataforma Envío Fácil.",
            styles["note"],
        ),
    ]

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def _user_line_concept(line: UserAccountStatementLineOut) -> str:
    if line.charge_kind == "vas":
        service = VAS_SERVICE_LABELS.get(line.vas_service or "", "Servicio adicional")
        return f"Servicio VAS · {service}"
    event = EVENT_LABELS.get(line.event, line.event)
    return f"Comisión de flete · {event}"


def _user_line_items_label(line: UserAccountStatementLineOut) -> str:
    if not line.items:
        return "Sin detalle de tarifa"
    parts: list[str] = []
    for item in line.items:
        if item.tariff_type == "porcentaje":
            value_label = f"{item.tariff_value}%"
            type_label = "Porcentaje"
        else:
            value_label = _money(item.tariff_value, "USD")
            type_label = "Fijo" if item.tariff_type == "fijo" else "Por envío"
        parts.append(
            f"{escape(item.tariff_name)} ({escape(type_label)} {escape(value_label)})"
            f" → {escape(_money(item.applied_amount, item.currency))}"
        )
    return "<br/>".join(parts)


def build_user_account_statement_pdf(
    *,
    statement_number: str,
    generated_at: datetime,
    actor: AppUser,
    account_status: str,
    currency: str,
    billed_total: Decimal,
    collected_total: Decimal,
    outstanding_total: Decimal,
    lines: list[UserAccountStatementLineOut],
) -> bytes:
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=24 * mm,
        title=f"Cuenta de cobro {statement_number}",
        author="Envío Fácil",
    )

    base_styles = getSampleStyleSheet()
    styles = {
        "title": ParagraphStyle(
            "UserStatementTitle",
            parent=base_styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=22,
            leading=26,
            textColor=NAVY,
            alignment=TA_LEFT,
            spaceAfter=2,
        ),
        "brand": ParagraphStyle(
            "UserStatementBrand",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=17,
            textColor=BLUE,
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "UserStatementSubtitle",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=13,
            textColor=MUTED,
        ),
        "section": ParagraphStyle(
            "UserStatementSection",
            parent=base_styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=NAVY,
            spaceBefore=12,
            spaceAfter=6,
        ),
        "cell": ParagraphStyle(
            "UserStatementCell",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=8.8,
            leading=12,
            textColor=colors.HexColor("#1f2937"),
        ),
        "small": ParagraphStyle(
            "UserStatementSmall",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=7.4,
            leading=10,
            textColor=colors.HexColor("#1f2937"),
        ),
        "header": ParagraphStyle(
            "UserStatementHeader",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=7.4,
            leading=10,
            textColor=colors.white,
        ),
        "note": ParagraphStyle(
            "UserStatementNote",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=8,
            leading=12,
            textColor=MUTED,
            spaceBefore=8,
        ),
        "total": ParagraphStyle(
            "UserStatementTotal",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=16,
            textColor=NAVY,
        ),
    }

    def footer(canvas, doc) -> None:
        canvas.saveState()
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(doc.leftMargin, 16 * mm, A4[0] - doc.rightMargin, 16 * mm)
        canvas.setFillColor(MUTED)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(
            doc.leftMargin,
            11 * mm,
            "Envío Fácil · Cuenta de cobro por usuario generada automáticamente",
        )
        canvas.drawRightString(
            A4[0] - doc.rightMargin,
            11 * mm,
            f"Página {canvas.getPageNumber()}",
        )
        canvas.restoreState()

    role_label = ROLE_LABELS.get(actor.role, actor.role or "Usuario")
    account_status_label = ACCOUNT_STATUS_LABELS.get(account_status, account_status)

    detail_rows = [
        [
            Paragraph("Fecha", styles["header"]),
            Paragraph("Envío", styles["header"]),
            Paragraph("Concepto", styles["header"]),
            Paragraph("Tarifas aplicadas", styles["header"]),
            Paragraph("Monto", styles["header"]),
        ]
    ]
    for line in lines:
        detail_rows.append(
            [
                Paragraph(escape(_date(line.settled_at)), styles["small"]),
                Paragraph(escape(line.shipment_code), styles["small"]),
                Paragraph(escape(_user_line_concept(line)), styles["small"]),
                Paragraph(_user_line_items_label(line), styles["small"]),
                Paragraph(escape(_money(line.total_amount, line.currency)), styles["small"]),
            ]
        )
    detail_table = Table(
        detail_rows,
        colWidths=[22 * mm, 21 * mm, 35 * mm, 58 * mm, 30 * mm],
        hAlign="LEFT",
        repeatRows=1,
    )
    detail_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )

    story = [
        Paragraph("Envío Fácil", styles["brand"]),
        Paragraph("CUENTA DE COBRO", styles["title"]),
        Paragraph(
            f"Número: <b>{escape(statement_number)}</b> · Fecha de generación: "
            f"{escape(_date(generated_at))}",
            styles["subtitle"],
        ),
        Spacer(1, 8),
        Paragraph("Actor responsable del cobro", styles["section"]),
        _info_table(
            [
                ("Nombre", _text(actor.name)),
                ("Rol", _text(role_label)),
                ("Correo electrónico", _text(actor.email)),
                ("Empresa", _text(actor.company)),
                ("Teléfono", _text(actor.phone)),
                ("Ciudad", _text(actor.city)),
                ("Estado de la cuenta", _text(account_status_label)),
                ("Moneda", _text(currency)),
            ],
            styles,
        ),
        Paragraph("Resumen de la cuenta", styles["section"]),
        Table(
            [
                [
                    Paragraph("Total liquidado", styles["small"]),
                    Paragraph("Total recaudado", styles["small"]),
                    Paragraph("Cartera pendiente", styles["small"]),
                ],
                [
                    Paragraph(f"<b>{escape(_money(billed_total, currency))}</b>", styles["total"]),
                    Paragraph(f"<b>{escape(_money(collected_total, currency))}</b>", styles["total"]),
                    Paragraph(f"<b>{escape(_money(outstanding_total, currency))}</b>", styles["total"]),
                ],
            ],
            colWidths=[55.3 * mm, 55.3 * mm, 55.3 * mm],
            hAlign="LEFT",
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                    ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ]
            ),
        ),
        Paragraph(f"Detalle de cobros ({len(lines)})", styles["section"]),
        detail_table,
        Spacer(1, 10),
        Table(
            [
                [
                    Paragraph("Total a pagar (cartera pendiente)", styles["total"]),
                    Paragraph(
                        f"<para alignment='right'>{escape(_money(outstanding_total, currency))}</para>",
                        styles["total"],
                    ),
                ]
            ],
            colWidths=[110 * mm, 56 * mm],
            hAlign="LEFT",
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT),
                    ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 9),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
                ]
            ),
        ),
        Paragraph(
            "Este documento resume los cobros liquidados a la cuenta del actor y el estado de su cartera. "
            "Los pagos registrados se descuentan del total pendiente; el detalle completo está disponible "
            "en la plataforma Envío Fácil.",
            styles["note"],
        ),
    ]

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
