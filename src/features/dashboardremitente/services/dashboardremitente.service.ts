import {
  getVisibleShipments,
  type AuthSession,
  type VisibleShipment,
} from '../../../services/auth';
import {
  SENDER_STATUS_UI,
  SENDER_STATUS_UI_DEFAULT,
  type DashBoardRemitenteViewModel,
  type SenderPackageViewModel,
  type SenderShipmentSummary,
  type SenderStatusPresentation,
} from '../models/dashboardremitente.model';

function uiForEstado(estado: string | null | undefined): SenderStatusPresentation {
  const key = String(estado || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return SENDER_STATUS_UI[key] || SENDER_STATUS_UI_DEFAULT;
}

/** Convierte un VisibleShipment de la API al formato que consume el dashboard. */
export function mapSenderPackage(raw: VisibleShipment): SenderPackageViewModel {
  const ui = uiForEstado(raw.status);
  const isHeavyCargo = String(raw.cargo_nature || '').trim().toLowerCase() === 'carga pesada';
  const amount = raw.declared_value != null ? Number(raw.declared_value) : NaN;
  // Columna PUJA: valor de la puja aceptada (no el declarado).
  const bidAmount = raw.accepted_value != null ? Number(raw.accepted_value) : NaN;

  return {
    id: raw.code,
    shipmentId: raw.id,
    origin: raw.origin,
    carrierId: raw.carrier_id || null,
    carrierName: raw.carrier_name || 'Sin asignar',
    senderName: raw.sender_name || '',
    senderEmail: raw.sender_email || '',
    recipientName: raw.recipient_name || '---',
    recipientNotRegistered: Boolean(raw.recipient_not_registered),
    destination: raw.destination,
    description: raw.description || 'Sin descripción',
    status: ui.status,
    statusLabel: ui.statusLabel,
    serviceType: isHeavyCargo ? 'cargo' : 'package',
    serviceLabel: isHeavyCargo ? 'Carga un viaje' : 'Paquetería',
    price: Number.isFinite(amount)
      ? `${raw.declared_value_currency || 'COP'} ${amount.toLocaleString('es-CO')}`
      : '---',
    bidPrice: Number.isFinite(bidAmount)
      ? `${raw.declared_value_currency || 'COP'} ${bidAmount.toLocaleString('es-CO')}`
      : '---',
    action: ui.action,
    actionType: ui.actionType,
    statusCode: raw.status,
    weight: raw.weight_kg ?? null,
    // Fecha de entrega: la real si ya fue entregado, si no la sugerida.
    deliveryAt: raw.actual_delivery_at || raw.suggested_delivery_at || null,
    suggestedDeliveryAt: raw.suggested_delivery_at || null,
    actualDeliveryAt: raw.actual_delivery_at || null,
    createdAt: raw.created_at,
  };
}

/** Carga los envíos visibles para la sesión autenticada. */
export async function loadSenderPackages(session: AuthSession): Promise<SenderPackageViewModel[]> {
  const rows = await getVisibleShipments(session);
  return Array.isArray(rows) ? rows.map(mapSenderPackage) : [];
}

/** Huella usada para evitar re-renderizar cuando el polling no trae cambios. */
export function senderStatusSnapshot(packages: SenderPackageViewModel[]): string {
  return JSON.stringify(
    packages.map(pkg => `${pkg.shipmentId}:${pkg.status}`).sort(),
  );
}

/** Conteos por estado que alimentan el NAV BAR y los badges de los filtros. */
export function buildSenderShipmentSummary(packages: SenderPackageViewModel[]): SenderShipmentSummary {
  const count = (status: string) => packages.filter(pkg => pkg.status === status).length;
  return {
    all: packages.length,
    en_puja: count('en_puja'),
    recogida: count('recogida'),
    asignado: count('asignado'),
    preferente: count('preferente'),
    en_transito: count('en_transito') + count('devolucion') + count('devolucion_en_transito'),
    entregado: count('entregado') + count('devolucion_recibida'),
    incidente: count('incidente'),
    'no-entregado': count('no-entregado'),
    devolucion: count('devolucion'),
    cancelada: count('cancelada'),
    alerta: count('incidente') + count('no-entregado') + count('devolucion') + count('cancelada'),
  };
}

export const dashboardremitenteService = {
  getPage(): Pick<DashBoardRemitenteViewModel, 'page'> {
    return { page: 'dashboardremitente' };
  },
};
