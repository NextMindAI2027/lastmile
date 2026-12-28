import { DASHBOARD_CHATBOT_CONTEXTS, type DashboardChatbotRole } from './context';

const DASHBOARD_HELP: Record<DashboardChatbotRole, string> = {
  remitente: [
    'En la lista "Mis Paquetes Activos" tienes estas opciones:',
    '',
    '• Pestañas de estado: "Todos", "En Puja", "Recogida", "Asignado", "Preferentes", "En Tránsito", "Entregados" y "Alertas".',
    '• Filtro "Filtrar Destinatario" y selector "Ordenar por": Fecha de Creación, ID, Ruta, Destinatario, Estado, Fecha de Entrega o Puja. También puedes ordenar haciendo clic en los encabezados de la tabla.',
    '• Vista lista y vista cuadrícula.',
    '• Botones de acción según el estado del envío: "Ver Pujas" (consulta las pujas recibidas del envío), "Recogida" (abre el QR de recogida), "Ver QR" (envío asignado), "Recibir Devolución" (escanea el QR para recibir la devolución), "Cerrar Envío" (abre el historial para cerrar el envío), "Ver Recibo" (abre el recibo del envío) y "Detalles" (incidentes, no entregado, cancelada o devolución).',
    '• Haciendo clic en el Número de envío, puedes consultar el historial del envío.',
    '• Haciendo clic en la ruta, puedes consultar el seguimiento del envío.',
    '• El icono de chat abre el chat de la entrega.',
    '• Puedes usar la búsqueda superior y los filtros del menú: Todos, En Puja, Recogida, En Tránsito, Entregados y Alertas.',
  ].join('\n'),
  transportista: [
    'En el dashboard del transportista tienes estas opciones:',
    '',
    '• Con el botón "PUJAS" puedes consultar los envíos a los que ya ofertaste. Puedes filtrar por estado (ofrecidas, aceptadas, rechazadas o por estado del envío), ordenar por Envío, Creación, Ruta, Monto, Estado, Fecha puja o Entrega deseada, y cambiar entre vista lista y cuadrícula.',
    '• Con el botón "ENVÍOS DISPONIBLES" puedes ver la lista de envíos disponibles para ofertar (puja). Puedes filtrar por estado, destinatario y tamaño (livianos hasta 5 kg, medianos de 5 a 20 kg y pesados más de 20 kg), ordenar por ID, Creación, Ruta, Distancia, Peso, Valor o Fecha de Entrega, y cambiar entre vista lista y cuadrícula.',
    '• Botón "Pujar": abre el formulario para ofertar por un envío que está en puja.',
    '• En "PUJAS", según el estado del envío, puedes usar "Recoger", "Aceptar devolución", "Entregar" o "Entregar a tercero", "Entregar devolución", el chat del envío y "Reportar incidente".',
    '• Haciendo clic en el Número de envío, puedes consultar el historial del envío.',
    '• Haciendo clic en la ruta, puedes consultar el seguimiento del envío.',
    '• Puedes usar la búsqueda superior y los filtros del menú: Todos, En Tránsito, Pendientes, Pujas, Entregados y Alertas.',
  ].join('\n'),
  receptor: [
    'En la lista "ENVIOS PENDIENTES POR RECIBIR" tienes estas opciones:',
    '',
    '• Filtros del menú: "Todos", "Esperados", "En Tránsito", "Por Firmar" y "Recibidos".',
    '• Filtro por transportador y selector "Ordenar por": Creado, ID, Remitente, Ruta, Transportador, Valor flete, Forma pago, Llegada estimada o Proceso del envío. También puedes ordenar haciendo clic en los encabezados de la tabla.',
    '• Botones de acción según el estado del envío: "Ver pujas" (si creaste una recogida de paquete en puja), "Recibir" (abre el escaneo del QR de entrega), "Devolver" (abre el QR de devolución), "Detalles" (incidente o no entregado), "Ver recibo" (envío entregado) y "⭐ Calificar" (califica al transportador; si ya calificaste muestra "⭐ Calificado").',
    '• Haciendo clic en el Número de envío, puedes consultar el historial del envío.',
    '• Haciendo clic en la ruta, puedes consultar el seguimiento del envío.',
    '• El icono de chat abre el chat del envío.',
    '• Puedes usar la búsqueda superior para filtrar la lista.',
  ].join('\n'),
};

const DASHBOARD_HELP_BY_KEY: Record<string, string> = {
  [DASHBOARD_CHATBOT_CONTEXTS.remitente.key]: DASHBOARD_HELP.remitente,
  [DASHBOARD_CHATBOT_CONTEXTS.transportista.key]: DASHBOARD_HELP.transportista,
  [DASHBOARD_CHATBOT_CONTEXTS.receptor.key]: DASHBOARD_HELP.receptor,
};

export function getDashboardHelpText(contextKey: string | null | undefined): string | null {
  if (!contextKey) return null;
  return DASHBOARD_HELP_BY_KEY[contextKey] ?? null;
}
