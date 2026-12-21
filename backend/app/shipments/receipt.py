from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from uuid import UUID
from xml.sax.saxutils import escape

from fastapi import HTTPException
from PIL import Image as PillowImage
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.commissions.service import list_shipment_settlements
from app.core.config import settings
from app.core.timezone import to_local
from app.ratings.models import ShipmentRatingRecord
from app.ratings.schemas import RatingRead
from app.shipments.attachments import ATTACHMENT_KIND_LABELS, ATTACHMENT_KINDS
from app.shipments.models import ShipmentAttachment, ShipmentContact, ShipmentRecord
from app.shipments.schemas import ReceiptActorOut, ShipmentAttachmentOut, ShipmentReceiptOut

PROJECT_ROOT = Path(__file__).resolve().parents[3]
NAVY = colors.HexColor("#0b2545")
ORANGE = colors.HexColor("#f97316")
LIGHT = colors.HexColor("#f3f6fb")
MUTED = colors.HexColor("#5f6b7a")
BORDER = colors.HexColor("#d9e1ec")

STATUS_LABELS = {
    "EN_PUJA": "En puja",
    "PENDIENTE_RECOGIDA": "Pendiente de recogida",
    "EN_TRANSITO": "En tránsito",
    "ENTREGADO": "Entregado",
    "DEVOLUCION": "Devolución",
    "DEVOLUCION_EN_TRANSITO": "Devolución en tránsito",
    "DEVOLUCION_RECIBIDA": "Devolución recibida",
}
PAYMENT_TIMING_LABELS = {
    "contra_entrega": "Contra entrega",
    "pago_recogida": "Pago en recogida",
}
PAYMENT_METHOD_LABELS = {
    "efectivo": "Efectivo",
    "transferencia": "Transferencia",
}
ROLE_LABELS = {
    "remitente": "Remitente",
    "transportista": "Transportista",
    "receptor": "Receptor",
}


def _money(value: Decimal | None, currency: str = "COP") -> str:
    if value is None:
        return "No registrado"
    amount = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{currency} {amount}"


def _number(value: Decimal | None, suffix: str) -> str:
    if value is None:
        return "No registrado"
    text = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{text} {suffix}"


def _date(value: datetime | None) -> str:
    if value is None:
        return "No registrada"
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def _short_date(value: datetime | None) -> str:
    if value is None:
        return "No registrada"
    return to_local(value).strftime("%d/%m/%Y")


def _text(value: str | None, fallback: str = "No registrado") -> str:
    normalized = (value or "").strip()
    return normalized if normalized else fallback


def _rating_out(db: Session, record: ShipmentRatingRecord) -> RatingRead:
    rated = db.get(AppUser, record.rated_user_id)
    return RatingRead(
        id=str(record.id),
        shipment_id=str(record.shipment_id),
        rater_id=str(record.rater_id),
        rated_user_id=str(record.rated_user_id),
        punctuality=int(record.punctuality),
        package_condition=int(record.package_condition),
        communication=int(record.communication),
        comment=record.comment or "",
        created_at=record.created_at,
        rating_avg=float(rated.rating_avg or 0) if rated else 0.0,
        rating_count=int(rated.rating_count or 0) if rated else 0,
    )


def _actor(
    db: Session,
    shipment_id: UUID,
    user_id: UUID | None,
    role: str,
    viewer_id: UUID,
    can_view_rating: bool,
) -> ReceiptActorOut | None:
    if user_id is None:
        return None
    user = db.get(AppUser, user_id)
    if user is None:
        return None
    my_rating = db.scalar(
        select(ShipmentRatingRecord)
        .where(
            ShipmentRatingRecord.shipment_id == shipment_id,
            ShipmentRatingRecord.rater_id == viewer_id,
            ShipmentRatingRecord.rated_user_id == user_id,
        )
        .order_by(ShipmentRatingRecord.created_at.desc(), ShipmentRatingRecord.id.desc())
        .limit(1)
    )
    return ReceiptActorOut(
        id=str(user.id),
        name=user.name,
        role=role,
        rating_avg=float(user.rating_avg or 0),
        rating_count=int(user.rating_count or 0),
        my_rating=_rating_out(db, my_rating) if my_rating else None,
        can_rate=can_view_rating and user_id != viewer_id and my_rating is None,
    )


def build_shipment_receipt(
    db: Session,
    shipment: ShipmentRecord,
    viewer_id: UUID,
    is_admin: bool = False,
) -> ShipmentReceiptOut:
    participant = viewer_id in {
        shipment.remitente_id,
        shipment.destinatario_id,
        shipment.transportador_id,
    }
    if not participant and not is_admin:
        raise HTTPException(status_code=403, detail="No tienes acceso al recibo de este envío")

    contact = db.get(ShipmentContact, shipment.id)
    attachments = db.scalars(
        select(ShipmentAttachment)
        .where(ShipmentAttachment.shipment_id == shipment.id)
        .order_by(ShipmentAttachment.created_at.asc(), ShipmentAttachment.id.asc())
    ).all()
    delivered = shipment.estado == "ENTREGADO"
    can_rate = delivered and participant
    commission_settlements = [
        settlement
        for settlement in list_shipment_settlements(db, shipment.id)
        if settlement.user_id == str(viewer_id)
    ]

    sender = _actor(db, shipment.id, shipment.remitente_id, "remitente", viewer_id, can_rate)
    recipient = _actor(db, shipment.id, shipment.destinatario_id, "receptor", viewer_id, can_rate)
    carrier = _actor(db, shipment.id, shipment.transportador_id, "transportista", viewer_id, can_rate)
    if sender is None:
        sender = ReceiptActorOut(
            id=str(shipment.remitente_id),
            name=shipment.nombre_resp_remitente,
            role="remitente",
        )

    return ShipmentReceiptOut(
        id=str(shipment.id),
        code=str(shipment.id).split("-", 1)[0].upper(),
        status=shipment.estado,
        origin=shipment.dir_recogida,
        destination=shipment.dir_entrega,
        sender=sender,
        recipient=recipient,
        carrier=carrier,
        origin_contact=contact.origin_contact if contact else "",
        origin_phone=contact.origin_phone if contact else "",
        destination_contact=contact.destination_contact if contact else "",
        destination_phone=contact.destination_phone if contact else "",
        description=shipment.descripcion_contenido,
        weight_kg=shipment.peso_kg,
        distance_km=shipment.distancia_km,
        length_cm=shipment.largo_cm,
        width_cm=shipment.ancho_cm,
        height_cm=shipment.alto_cm,
        declared_value=contact.declared_value_amount if contact else None,
        declared_value_currency=contact.declared_value_currency if contact else None,
        accepted_value=shipment.precio_aceptado,
        currency=shipment.moneda or "COP",
        payment_timing=contact.payment_timing if contact else None,
        payment_method=contact.payment_method if contact else None,
        payment_provider=contact.payment_provider if contact else None,
        pickup_note=shipment.observacion_recogida or None,
        reception_observation=shipment.observacion_receptor or None,
        recipient_not_registered=bool(shipment.receptor_no_registrado),
        third_party_recipient_name=shipment.tercero_nombre or None,
        third_party_recipient_document=shipment.tercero_documento or None,
        third_party_recipient_phone=shipment.tercero_telefono or None,
        third_party_recipient_relationship=shipment.tercero_parentesco or None,
        delivery_latitude=shipment.entrega_latitud,
        delivery_longitude=shipment.entrega_longitud,
        delivery_accuracy_m=shipment.entrega_precision_m,
        delivery_address=shipment.entrega_direccion,
        created_at=shipment.created_at,
        pickup_at=shipment.hora_recogida_real,
        delivered_at=shipment.hora_entrega_real,
        suggested_delivery_at=shipment.hora_entrega_sugerida,
        attachments=[
            ShipmentAttachmentOut(
                id=record.id,
                shipment_id=record.shipment_id,
                kind=record.kind,
                original_name=record.original_name,
                stored_name=record.stored_name,
                file_path=record.file_path,
                content_type=record.content_type or "",
                document_number=record.document_number or "",
                physical_document=bool(record.physical_document),
                size_bytes=record.size_bytes,
                created_at=record.created_at,
            )
            for record in attachments
        ],
        commission_settlements=commission_settlements,
        blockchain_on=int(settings.blockchain_on),
    )


def _footer(canvas, document) -> None:
    canvas.saveState()
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(document.leftMargin, 16 * mm, A4[0] - document.rightMargin, 16 * mm)
    canvas.setFillColor(MUTED)
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(document.leftMargin, 11 * mm, "Envío Fácil · Recibo generado automáticamente")
    canvas.drawRightString(A4[0] - document.rightMargin, 11 * mm, f"Página {canvas.getPageNumber()}")
    canvas.restoreState()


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


def _image_flowable(absolute_path: Path, max_width: float, max_height: float) -> Image | None:
    try:
        with PillowImage.open(absolute_path) as image:
            width, height = image.size
        if width <= 0 or height <= 0:
            return None
        scale = min(max_width / width, max_height / height, 1.0)
        if width * scale < 8 and height * scale < 8:
            scale = 32 / max(width, height)
        return Image(str(absolute_path), width=width * scale, height=height * scale)
    except Exception:
        return None


def _image_grid(items: list[tuple[Image, str]], styles) -> list:
    cells = []
    for image, caption in items:
        cell = Table(
            [[image], [Paragraph(escape(caption), styles["caption"])]],
            colWidths=[78 * mm],
            hAlign="CENTER",
        )
        cell.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 2),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                    ("TOPPADDING", (0, 0), (0, 0), 2),
                    ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                    ("TOPPADDING", (0, 1), (0, 1), 0),
                ]
            )
        )
        cells.append(cell)

    story = []
    for start in range(0, len(cells), 2):
        row = cells[start : start + 2]
        if len(row) == 1:
            row.append("")
        grid = Table([row], colWidths=[80 * mm, 80 * mm], hAlign="LEFT")
        grid.setStyle(
            TableStyle(
                [
                    ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.extend([grid, Spacer(1, 4)])
    return story


def build_receipt_pdf(receipt: ShipmentReceiptOut, db: Session) -> bytes:
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title=f"Recibo {receipt.code}",
        author="Envío Fácil",
    )
    base = getSampleStyleSheet()
    styles = {
        "title": ParagraphStyle(
            "ReceiptTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=24,
            textColor=NAVY,
            alignment=TA_LEFT,
            spaceAfter=2,
        ),
        "subtitle": ParagraphStyle(
            "ReceiptSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9,
            textColor=MUTED,
            spaceAfter=10,
        ),
        "section": ParagraphStyle(
            "ReceiptSection",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11,
            leading=14,
            textColor=NAVY,
            spaceBefore=10,
            spaceAfter=5,
        ),
        "cell": ParagraphStyle(
            "ReceiptCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#1f2937"),
        ),
        "note": ParagraphStyle(
            "ReceiptNote",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor("#1f2937"),
            backColor=LIGHT,
            borderColor=BORDER,
            borderWidth=0.4,
            borderPadding=6,
        ),
        "caption": ParagraphStyle(
            "ReceiptCaption",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=NAVY,
            alignment=TA_CENTER,
        ),
        "hero": ParagraphStyle(
            "ReceiptHero",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=16,
            textColor=colors.white,
            alignment=TA_CENTER,
        ),
        "heroSmall": ParagraphStyle(
            "ReceiptHeroSmall",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#dbe7f7"),
            alignment=TA_CENTER,
        ),
    }

    story = [
        Paragraph("RECIBO DE ENTREGA", styles["title"]),
        Paragraph(
            f"Envío {receipt.code} · Documento generado el {_date(datetime.now(timezone.utc))}",
            styles["subtitle"],
        ),
    ]

    hero_data = [
        [
            Paragraph(escape(receipt.code), styles["hero"]),
            Paragraph(escape(STATUS_LABELS.get(receipt.status, receipt.status)), styles["hero"]),
            Paragraph(escape(_short_date(receipt.delivered_at or receipt.created_at)), styles["hero"]),
        ],
        [
            Paragraph("CÓDIGO DE ENVÍO", styles["heroSmall"]),
            Paragraph("ESTADO", styles["heroSmall"]),
            Paragraph("FECHA DE ENTREGA" if receipt.delivered_at else "FECHA DE CREACIÓN", styles["heroSmall"]),
        ],
    ]
    hero = Table(hero_data, colWidths=[53 * mm, 53 * mm, 53 * mm], hAlign="LEFT")
    hero.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, 0), 10),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
                ("TOPPADDING", (0, 1), (-1, 1), 1),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 1),
                ("LINEAFTER", (0, 0), (1, -1), 0.5, colors.HexColor("#31527c")),
                ("LINEBELOW", (0, -1), (-1, -1), 2, ORANGE),
            ]
        )
    )
    story.extend([hero, Spacer(1, 8)])

    story.append(Paragraph("Ruta del envío", styles["section"]))
    story.append(
        _info_table(
            [
                ("Origen", _text(receipt.origin)),
                ("Destino", _text(receipt.destination)),
                ("Contacto de recogida", _text(receipt.origin_contact)),
                ("Teléfono de recogida", _text(receipt.origin_phone)),
                ("Contacto de entrega", _text(receipt.destination_contact)),
                ("Teléfono de entrega", _text(receipt.destination_phone)),
                (
                    "Receptor",
                    "No registrado"
                    if receipt.recipient_not_registered
                    else (_text(receipt.recipient.name) if receipt.recipient else "Sin asignar"),
                ),
                (
                    "Entrega a tercero",
                    _text(receipt.third_party_recipient_name)
                    if receipt.third_party_recipient_name
                    else "No aplica",
                ),
                ("Documento del tercero", _text(receipt.third_party_recipient_document)),
                ("Teléfono del tercero", _text(receipt.third_party_recipient_phone)),
                ("Parentesco", _text(receipt.third_party_recipient_relationship)),
                ("Recogida real", _date(receipt.pickup_at)),
                ("Entrega sugerida", _date(receipt.suggested_delivery_at)),
                ("Entrega real", _date(receipt.delivered_at)),
                (
                    "Ubicación de entrega",
                    _text(receipt.delivery_address)
                    if receipt.delivery_address
                    else (
                        f"{receipt.delivery_latitude:.6f}, {receipt.delivery_longitude:.6f}"
                        if receipt.delivery_latitude is not None and receipt.delivery_longitude is not None
                        else "No registrada"
                    ),
                ),
                (
                    "Precisión GPS",
                    _number(receipt.delivery_accuracy_m, "m")
                    if receipt.delivery_accuracy_m is not None
                    else "No registrada",
                ),
            ],
            styles,
        )
    )

    story.append(Paragraph("Detalle del paquete", styles["section"]))
    story.append(
        _info_table(
            [
                ("Descripción", _text(receipt.description)),
                ("Peso", _number(receipt.weight_kg, "kg")),
                (
                    "Dimensiones",
                    f"{_number(receipt.length_cm, 'cm')} × {_number(receipt.width_cm, 'cm')} × {_number(receipt.height_cm, 'cm')}",
                ),
                ("Distancia", _number(receipt.distance_km, "km")),
                ("Valor declarado", _money(receipt.declared_value, receipt.declared_value_currency or "COP")),
                ("Valor aceptado", _money(receipt.accepted_value, receipt.currency)),
                (
                    "Momento de pago",
                    PAYMENT_TIMING_LABELS.get(receipt.payment_timing or "", _text(receipt.payment_timing)),
                ),
                (
                    "Método de pago",
                    PAYMENT_METHOD_LABELS.get(receipt.payment_method or "", _text(receipt.payment_method)),
                ),
                ("Plataforma", _text(receipt.payment_provider)),
            ],
            styles,
        )
    )

    actors = [receipt.sender, receipt.carrier, receipt.recipient]
    actor_rows = [["ROL", "NOMBRE", "CALIFICACIÓN"]]
    for actor in actors:
        if actor is None:
            continue
        actor_rows.append(
            [
                ROLE_LABELS.get(actor.role, actor.role),
                actor.name,
                f"{actor.rating_avg:.1f} / 5.0 ({actor.rating_count} calificaciones)",
            ]
        )
    actor_table = Table(actor_rows, colWidths=[35 * mm, 72 * mm, 52 * mm], hAlign="LEFT")
    actor_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(Paragraph("Participantes", styles["section"]))
    story.append(actor_table)

    observations = []
    if receipt.pickup_note:
        observations.append(f"Observación de recogida: {receipt.pickup_note}")
    if receipt.reception_observation:
        observations.append(f"Observación de recepción: {receipt.reception_observation}")
    if observations:
        story.append(Paragraph("Observaciones", styles["section"]))
        story.append(Paragraph("<br/>".join(escape(item) for item in observations), styles["note"]))

    if receipt.commission_settlements:
        commission_rows = [["USUARIO", "EVENTO", "FLETE", "TARIFA APLICADA", "COMISIÓN", "CUENTA"]]
        event_labels = {"pickup": "Recogida", "delivery": "Entrega", "vas": "Uso VAS"}
        vas_service_labels = {
            "tracking": "Tracking adicional",
            "documents": "Documentos adjuntos",
            "evidence": "Evidencia fotográfica",
        }
        account_status_labels = {"active": "Activa", "suspended": "Suspendida", "closed": "Cerrada"}
        for settlement in receipt.commission_settlements:
            applied_items = settlement.items or []
            user_label = f"{settlement.user_name} ({ROLE_LABELS.get(settlement.user_role, settlement.user_role or 'Usuario')})"
            is_vas = settlement.charge_kind == "vas"
            event_label = (
                f"VAS: {vas_service_labels.get(settlement.vas_service or '', 'Servicio adicional')}"
                if is_vas
                else event_labels.get(settlement.event, settlement.event)
            )
            freight_label = (
                "Por demanda"
                if is_vas
                else _money(settlement.freight_amount, settlement.freight_currency)
            )
            if not applied_items:
                commission_rows.append(
                    [
                        user_label,
                        event_label,
                        freight_label,
                        "Sin detalle",
                        _money(settlement.total_amount, settlement.currency),
                        account_status_labels.get(settlement.account_status, settlement.account_status),
                    ]
                )
                continue
            for item in applied_items:
                tariff_value = f"{item.tariff_value}"
                if item.tariff_type == "porcentaje":
                    tariff_value = f"{item.tariff_value}%"
                elif item.tariff_type in {"fijo", "por_envio"}:
                    tariff_value = _money(item.tariff_value, "USD")
                commission_rows.append(
                    [
                        user_label,
                        event_label,
                        freight_label,
                        f"{item.tariff_name} ({tariff_value})",
                        _money(item.applied_amount, item.currency),
                        account_status_labels.get(settlement.account_status, settlement.account_status),
                    ]
                )
        commission_table = Table(
            commission_rows,
            colWidths=[30 * mm, 26 * mm, 22 * mm, 35 * mm, 26 * mm, 20 * mm],
            hAlign="LEFT",
        )
        commission_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.2),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(Paragraph("Liquidación de comisiones", styles["section"]))
        story.append(commission_table)
        story.append(
            Paragraph(
                "Las comisiones de flete se liquidan al confirmar la recogida o la entrega según el momento de pago; "
                "los excedentes VAS se liquidan por demanda cuando superan el tope libre de cada tarifa.",
                styles["note"],
            )
        )

    document_attachments = [
        attachment for attachment in receipt.attachments if attachment.kind in ATTACHMENT_KINDS
    ]
    if document_attachments:
        document_rows = [["TIPO", "ARCHIVO", "TAMAÑO"]]
        for attachment in document_attachments:
            document_rows.append(
                [
                    ATTACHMENT_KIND_LABELS.get(attachment.kind, "Documento"),
                    attachment.original_name,
                    f"{attachment.size_bytes / 1024:.0f} KB",
                ]
            )
        document_table = Table(document_rows, colWidths=[30 * mm, 100 * mm, 29 * mm], hAlign="LEFT")
        document_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), LIGHT),
                    ("TEXTCOLOR", (0, 0), (-1, 0), NAVY),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(Paragraph("Documentos anexados", styles["section"]))
        story.append(document_table)

        document_images = [
            attachment
            for attachment in document_attachments
            if attachment.content_type.startswith("image/")
            and (PROJECT_ROOT / attachment.file_path).is_file()
        ]
        document_image_for = {
            attachment.id: _image_flowable(PROJECT_ROOT / attachment.file_path, 78 * mm, 95 * mm)
            for attachment in document_images
        }
        document_image_items = [
            (attachment, document_image_for[attachment.id])
            for attachment in document_images
            if document_image_for.get(attachment.id)
        ]
        if document_image_items:
            story.append(Spacer(1, 5))
            document_cells = []
            for attachment, image in document_image_items:
                label = ATTACHMENT_KIND_LABELS.get(attachment.kind, "Documento")
                document_cells.append((image, f"{label}: {attachment.original_name}"))
            story.extend(_image_grid(document_cells, styles))

    evidence = [attachment for attachment in receipt.attachments if attachment.kind in {"firma", "foto"}]
    image_for = {
        attachment.id: _image_flowable(PROJECT_ROOT / attachment.file_path, 78 * mm, 62 * mm)
        for attachment in evidence
        if (PROJECT_ROOT / attachment.file_path).is_file()
    }
    image_items = [(attachment, image_for[attachment.id]) for attachment in evidence if image_for.get(attachment.id)]
    if image_items:
        story.append(Paragraph("Evidencias de entrega", styles["section"]))
        evidence_cells = []
        for attachment, image in image_items:
            caption = "Firma del receptor" if attachment.kind == "firma" else attachment.original_name
            evidence_cells.append((image, caption))
        story.extend(_image_grid(evidence_cells, styles))

    if receipt.blockchain_on == 1:
        story.append(Paragraph("Registro blockchain", styles["section"]))
        story.append(
            Paragraph(
                "Este recibo cuenta con respaldo en la red blockchain de Envío Fácil. "
                f"El identificador del envío es {escape(receipt.id)}.",
                styles["note"],
            )
        )

    document.build(story, onFirstPage=_footer, onLaterPages=_footer)
    base_pdf = buffer.getvalue()

    pdf_documents = [
        attachment
        for attachment in receipt.attachments
        if attachment.kind in ATTACHMENT_KINDS
        and attachment.content_type == "application/pdf"
        and (PROJECT_ROOT / attachment.file_path).is_file()
    ]
    if not pdf_documents:
        return base_pdf

    writer = PdfWriter()
    writer.append(PdfReader(BytesIO(base_pdf)))
    for attachment in pdf_documents:
        try:
            reader = PdfReader(str(PROJECT_ROOT / attachment.file_path))
            for page in reader.pages:
                writer.add_page(page)
        except Exception:
            continue
    output = BytesIO()
    writer.write(output)
    return output.getvalue()
