"""Backfill missing versions 1.13.1 to 1.23.0 in version_history.

Revision ID: 20261228_0053
Revises: 20261225_0052
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0053"
down_revision = "20261225_0052"
branch_labels = None
depends_on = None


MISSING_VERSIONS = [
    {
        "version": "2026.12.25_1.13.1",
        "semantic_version": "1.13.1",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Soporte PWA, iconos de acceso directo y catálogo de artefactos",
        "changes": [
            "Se agregó soporte PWA con manifest.webmanifest, service worker e iconos "
            "para instalar la aplicación en el móvil.",
            "Se documentó el catálogo de artefactos de software y los ajustes de "
            "despliegue para servir el manifest y el service worker.",
        ],
    },
    {
        "version": "2026.12.25_1.13.2",
        "semantic_version": "1.13.2",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Tipo MIME del manifest PWA en Nginx",
        "changes": [
            "Se documentó en la guía de despliegue la configuración de Nginx para servir "
            "manifest.webmanifest con su tipo MIME correcto.",
        ],
    },
    {
        "version": "2026.12.25_1.13.3",
        "semantic_version": "1.13.3",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Ajuste del logo en los iconos PWA",
        "changes": [
            "Se redujo en un 10 % el tamaño del logo en los iconos PWA "
            "(apple-touch-icon, 192, 512 y maskable).",
        ],
    },
    {
        "version": "2026.12.25_1.16.1",
        "semantic_version": "1.16.1",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Recogida de paquete en el sheet con stepper",
        "changes": [
            "Se incorporó la opción Recogida de paquete en el sheet de creación para "
            "actores receptores.",
            "La solicitud de recogida de paquete usa un stepper de tres pasos: datos del "
            "paquete, lugar de recogida y lugar de entrega.",
            "Se renombraron en el backend los mensajes de logística inversa a recogida "
            "de paquete.",
        ],
    },
    {
        "version": "2026.12.25_1.16.3",
        "semantic_version": "1.16.3",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Floating labels en el stepper de recogida de paquete",
        "changes": [
            "Se aplicaron floating labels a todos los campos del stepper de recogida de "
            "paquete para unificar su apariencia.",
        ],
    },
    {
        "version": "2026.12.25_1.16.5",
        "semantic_version": "1.16.5",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Orden de recogida de paquete y fila de medidas",
        "changes": [
            "Se ajustó el orden de la opción Recogida de paquete en el sheet de creación.",
            "Se reubicó el valor declarado y se agrupó la fila de medidas "
            "(peso, largo, ancho y alto) del formulario.",
        ],
    },
    {
        "version": "2026.12.25_1.18.1",
        "semantic_version": "1.18.1",
        "build_date": "2026.12.25",
        "change_type": "MINOR",
        "title": "Validación de zona de recogida y paso de entrega",
        "changes": [
            "Se agregó el endpoint /api/v1/geo/validate-zone para validar direcciones "
            "contra las zonas de geolocalización.",
            "La solicitud de recogida de paquete valida la zona de la dirección de "
            "recogida y advierte si está fuera de la zona de operación.",
            "Se agregó el paso ENTREGA y la solicitud solo puede entregarse al receptor "
            "que la crea; se admite la ubicación GPS capturada como respaldo de la "
            "geocerca.",
        ],
    },
    {
        "version": "2026.12.25_1.19.0",
        "semantic_version": "1.19.0",
        "build_date": "2026.12.25",
        "change_type": "MINOR",
        "title": "Diagnóstico de geocerca en alarmas",
        "changes": [
            "Se agregó el diagnóstico de geocerca en las alarmas de entrega fuera de "
            "geocerca: zona, ubicación y distancias.",
            "El Panel Admin permite consultar el diagnóstico de la alarma desde "
            "Alarmas del sistema.",
        ],
    },
    {
        "version": "2026.12.25_1.19.1",
        "semantic_version": "1.19.1",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Centrado del modal de diagnóstico de geocerca",
        "changes": [
            "Se centró en pantalla el modal de diagnóstico de geocerca y se ajustaron "
            "sus estilos.",
        ],
    },
    {
        "version": "2026.12.25_1.19.2",
        "semantic_version": "1.19.2",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Vista de cuadrícula en Alarmas del sistema",
        "changes": [
            "Se agregó un interruptor Lista/Cuadrícula en Alarmas del sistema del "
            "Panel Admin.",
            "En pantallas móviles la vista de cuadrícula se activa por defecto.",
        ],
    },
    {
        "version": "2026.12.25_1.19.3",
        "semantic_version": "1.19.3",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Campos obligatorios en el paso ENTREGA de recogida",
        "changes": [
            "El paso ENTREGA de la solicitud de recogida exige fecha y hora de entrega, "
            "momento de pago y método de pago.",
        ],
    },
    {
        "version": "2026.12.25_1.20.0",
        "semantic_version": "1.20.0",
        "build_date": "2026.12.25",
        "change_type": "MINOR",
        "title": "Modo invitado y validación de zona en el registro",
        "changes": [
            "Se agregó la configuración is_guest y el endpoint "
            "/api/v1/auth/registration-policy para restringir el registro a "
            "invitaciones válidas.",
            "Al registrarse sin invitación, la dirección se valida contra las zonas "
            "locales y se solicita confirmación si está fuera de zona.",
            "El Panel Admin incorpora la opción isGuest para activar el registro solo "
            "por invitación.",
        ],
    },
    {
        "version": "2026.12.25_1.20.1",
        "semantic_version": "1.20.1",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Vista de cuadrícula en el maestro de envíos con cobros",
        "changes": [
            "Se agregó un interruptor Lista/Cuadrícula en la vista de Cobros del "
            "Panel Admin.",
            "La cuadrícula agrupa los cobros por usuario y muestra el detalle de cada "
            "envío en línea.",
        ],
    },
    {
        "version": "2026.12.25_1.20.2",
        "semantic_version": "1.20.2",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Alineación de la cuadrícula de cobros agrupados por usuario",
        "changes": [
            "Se alineó la cuadrícula de cobros agrupados por usuario en el Panel Admin.",
        ],
    },
    {
        "version": "2026.12.25_1.20.3",
        "semantic_version": "1.20.3",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Tabla de detalle de cobros pivotada en cuadrícula",
        "changes": [
            "Se pivotó la tabla de detalle de cobros en la vista de cuadrícula.",
        ],
    },
    {
        "version": "2026.12.25_1.20.4",
        "semantic_version": "1.20.4",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Información del shipment card pivotada en la cuadrícula de cobros",
        "changes": [
            "Se pivotó la información de la tarjeta de envío (shipment card) en la "
            "cuadrícula de cobros.",
        ],
    },
    {
        "version": "2026.12.25_1.20.6",
        "semantic_version": "1.20.6",
        "build_date": "2026.12.25",
        "change_type": "PATCH",
        "title": "Tabla de detalle de cobros pivotada en móvil",
        "changes": [
            "Se ajustó en resoluciones móviles la tabla de detalle de cobros en la "
            "vista de cuadrícula.",
        ],
    },
    {
        "version": "2026.12.27_1.21.0",
        "semantic_version": "1.21.0",
        "build_date": "2026.12.27",
        "change_type": "MINOR",
        "title": "Chatbot contextual y administración de preguntas y respuestas",
        "changes": [
            "Se agregó el chatbot contextual en la aplicación con respuestas por "
            "contexto y preguntas relacionadas.",
            "Se creó la tabla chatbot_qa_entries y los endpoints para administrar "
            "preguntas y respuestas.",
            "Se incorporó la vista de administración de preguntas y respuestas del "
            "chatbot en el Panel Admin.",
        ],
    },
    {
        "version": "2026.12.27_1.21.2",
        "semantic_version": "1.21.2",
        "build_date": "2026.12.27",
        "change_type": "PATCH",
        "title": "Ajuste de la interfaz del chatbot contextual",
        "changes": [
            "Se ajustó la interfaz y los estilos del chatbot contextual.",
        ],
    },
    {
        "version": "2026.12.27_1.21.4",
        "semantic_version": "1.21.4",
        "build_date": "2026.12.27",
        "change_type": "PATCH",
        "title": "Limpieza del chatbot al cambiar de contexto",
        "changes": [
            "El chatbot vacía sus mensajes al cambiar de contexto para mostrar solo la "
            "conversación del contexto activo.",
        ],
    },
    {
        "version": "2026.12.27_1.22.0",
        "semantic_version": "1.22.0",
        "build_date": "2026.12.27",
        "change_type": "MINOR",
        "title": "Ayuda contextual por control en la creación de envíos",
        "changes": [
            "Se agregó el catálogo de controles de creación de envíos y la ayuda "
            "contextual por control.",
            "El chatbot muestra la información del control seleccionado: etiqueta, tipo "
            "de dato, obligatoriedad, paso y utilidad.",
        ],
    },
    {
        "version": "2026.12.27_1.22.2",
        "semantic_version": "1.22.2",
        "build_date": "2026.12.27",
        "change_type": "PATCH",
        "title": "Centrado y tamaño del chatbot en resoluciones pequeñas",
        "changes": [
            "Se centró y redujo la ventana del chatbot en resoluciones pequeñas.",
        ],
    },
    {
        "version": "2026.12.27_1.23.0",
        "semantic_version": "1.23.0",
        "build_date": "2026.12.27",
        "change_type": "MINOR",
        "title": "Componente Tenderos y validación de geocerca",
        "changes": [
            "Se agregó la página Tenderos con flujos de administración, tenderos y "
            "mayoristas (productos, inventario, recomendaciones y ofertas).",
            "Se incorporó el aviso de validación de ubicación en la creación de "
            "solicitudes de entrega cuando falla la validación de geocerca o la "
            "geocodificación.",
        ],
    },
]


def upgrade() -> None:
    history_table = sa.table(
        "version_history",
        sa.column("version", sa.String),
        sa.column("semantic_version", sa.String),
        sa.column("build_date", sa.String),
        sa.column("change_type", sa.String),
        sa.column("title", sa.String),
        sa.column("changes", sa.JSON),
    )
    op.bulk_insert(history_table, MISSING_VERSIONS)


def downgrade() -> None:
    versions = ", ".join(f"'{item['version']}'" for item in MISSING_VERSIONS)
    op.execute(f"DELETE FROM version_history WHERE version IN ({versions})")
