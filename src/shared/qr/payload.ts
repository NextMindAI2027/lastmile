/**
 * Utilidades compartidas por los flujos QR: construcción y lectura de los
 * payloads que viajan dentro del código, además del formato de la ubicación
 * de recogida. Sin dependencias de React para poder probarse de forma aislada.
 */

export type PickupLocation = {
  lat: number;
  lng: number;
  accuracy: number | null;
};

export type PickupQrPayload = {
  code: string;
  shipmentId: string;
  carrierId: string | null;
  token: string | null;
  location: PickupLocation | null;
};

export type GroupPickupQrPayload = {
  groupCode: string;
  routeId: string;
  recipientId: string;
  shipmentIds: string[];
  carrierId: string;
  token: string | null;
  location: PickupLocation | null;
};

export type DeliveryQrPayload = {
  shipmentId: string;
  code: string;
  carrierId?: string;
  carrierName?: string;
  recipientName?: string;
  deliveredAt?: string;
  raw?: string;
};

export type GroupDeliveryQrPayload = {
  groupDelivery: true;
  routeId: string;
  recipientId: string;
  shipmentIds: string[];
  code: string;
  carrierId?: string;
  carrierName?: string;
  recipientName?: string;
  deliveredAt?: string;
  raw?: string;
};

/** Datos mínimos de un envío necesarios para construir su QR de recogida. */
export type PickupShipmentLike = {
  id: string;
  code: string;
  carrier_id?: string | null;
  carrier_name?: string | null;
  pickup_latitude?: string | number | null;
  pickup_longitude?: string | number | null;
  pickup_accuracy_m?: string | number | null;
  pickup_evidence_at?: string | null;
  status?: string;
};

/**
 * Cada UUID viaja como 22 caracteres base64url para reducir la densidad del QR.
 * Devuelve null si el fragmento no representa un UUID de 16 bytes.
 */
export function expandCompactUuid(compact: string | null | undefined): string | null {
  try {
    let base64 = String(compact || '').replace(/-/g, '+').replace(/_/g, '/');
    if (base64.length !== 22) return null;
    while (base64.length % 4) base64 += '=';
    const binary = atob(base64);
    if (binary.length !== 16) return null;
    const hex = Array.from(binary, char => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return null;
  }
}

/** Comprime un UUID canónico a su representación base64url de 22 caracteres. */
export function compactUuid(uuid: string | null | undefined): string {
  const hex = String(uuid || '').replace(/-/g, '');
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) return '';
  const bytes = hex.match(/../g) ?? [];
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(parseInt(byte, 16));
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseLocationQuery(query: string): PickupLocation | null {
  try {
    const params = new URLSearchParams(query);
    const latitude = Number(params.get('lat'));
    const longitude = Number(params.get('lng'));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    const accuracy = Number(params.get('acc'));
    return {
      lat: latitude,
      lng: longitude,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
    };
  } catch {
    return null;
  }
}

/** Formato: EC1.R.<code>.<shipment b64url>.<carrier b64url>?lat=..&lng=..&acc=.. */
export function parsePickupPayload(raw: string): PickupQrPayload | null {
  const [base, query = ''] = String(raw || '').trim().split('?');
  const parts = base.split('.');
  if (parts.length < 5 || parts[0] !== 'EC1' || parts[1] !== 'R') return null;
  const code = parts[2];
  const shipmentId = expandCompactUuid(parts[3]);
  if (!code || !shipmentId) return null;
  let token: string | null = null;
  try {
    token = new URLSearchParams(query).get('k');
  } catch {
    token = null;
  }
  return {
    code,
    shipmentId,
    carrierId: expandCompactUuid(parts[4]),
    token,
    location: parseLocationQuery(query),
  };
}

/** Formato: EC1.RG.<groupCode>.<carrier b64url>?r=..&t=..&lat=..&lng=..&acc=..&s=id1.id2 */
export function parseGroupPickupPayload(raw: string): GroupPickupQrPayload | null {
  const [base, query = ''] = String(raw || '').trim().split('?');
  const parts = base.split('.');
  if (parts.length < 4 || parts[0] !== 'EC1' || parts[1] !== 'RG') return null;

  const groupCode = parts[2];
  const carrierId = expandCompactUuid(parts[3]);
  if (!groupCode || !carrierId) return null;

  try {
    const params = new URLSearchParams(query);
    const routeId = expandCompactUuid(params.get('r'));
    const recipientId = expandCompactUuid(params.get('t'));
    const shipmentIds = String(params.get('s') || '')
      .split('.')
      .map(expandCompactUuid)
      .filter((value): value is string => Boolean(value));
    if (!routeId || !recipientId || shipmentIds.length === 0) return null;
    return {
      groupCode,
      routeId,
      recipientId,
      shipmentIds,
      carrierId,
      token: params.get('k'),
      location: parseLocationQuery(query),
    };
  } catch {
    return null;
  }
}

type DeliveryJson = {
  tipo?: string;
  envio?: { id?: unknown; codigo?: unknown };
  ruta?: { id?: unknown };
  parada?: { id?: unknown };
  envios?: Array<{ id?: unknown } | null>;
  transportador?: { id?: unknown; nombre?: unknown };
  receptor?: { nombre?: unknown };
  fecha_entrega?: unknown;
};

function parseDeliveryJson(raw: string): DeliveryJson | null {
  try {
    return JSON.parse(String(raw || '').trim()) as DeliveryJson;
  } catch {
    return null;
  }
}

/** Formato: JSON { tipo: 'EC1_ENTREGA', envio: { id, codigo }, ... }. */
export function parseDeliveryPayload(raw: string): DeliveryQrPayload | null {
  const data = parseDeliveryJson(raw);
  if (!data || data.tipo !== 'EC1_ENTREGA') return null;
  const shipmentId = data.envio?.id ? String(data.envio.id) : '';
  const code = data.envio?.codigo ? String(data.envio.codigo) : '';
  if (!shipmentId || !code) return null;
  return {
    shipmentId,
    code,
    carrierId: data.transportador?.id ? String(data.transportador.id) : undefined,
    carrierName: data.transportador?.nombre ? String(data.transportador.nombre) : '',
    recipientName: data.receptor?.nombre ? String(data.receptor.nombre) : '',
    deliveredAt: data.fecha_entrega ? String(data.fecha_entrega) : '',
    raw: String(raw).trim(),
  };
}

/** Formato: JSON { tipo: 'EC1_ENTREGA_GRUPAL', ruta, parada, envios: [...], ... }. */
export function parseGroupDeliveryPayload(raw: string): GroupDeliveryQrPayload | null {
  const data = parseDeliveryJson(raw);
  if (!data || data.tipo !== 'EC1_ENTREGA_GRUPAL') return null;
  const routeId = data.ruta?.id ? String(data.ruta.id) : '';
  const recipientId = data.parada?.id ? String(data.parada.id) : '';
  const envios = Array.isArray(data.envios) ? data.envios : [];
  const shipmentIds = envios
    .map(item => (item?.id ? String(item.id) : ''))
    .filter(Boolean);
  if (!routeId || !recipientId || shipmentIds.length === 0) return null;
  return {
    groupDelivery: true,
    routeId,
    recipientId,
    shipmentIds,
    code: `${shipmentIds.length} paquete(s)`,
    carrierId: data.transportador?.id ? String(data.transportador.id) : undefined,
    carrierName: data.transportador?.nombre ? String(data.transportador.nombre) : '',
    recipientName: data.receptor?.nombre ? String(data.receptor.nombre) : '',
    deliveredAt: data.fecha_entrega ? String(data.fecha_entrega) : '',
    raw: String(raw).trim(),
  };
}

export type ReturnQrPayload = {
  shipmentId: string;
  code: string;
  generatedAt: string;
  token: string | null;
  location: PickupLocation | null;
  recipientName?: string;
  raw?: string;
};

type ReturnJson = {
  tipo?: string;
  envio?: { id?: unknown; codigo?: unknown };
  fecha?: unknown;
  token?: unknown;
  ubicacion?: { lat?: unknown; lng?: unknown; precision?: unknown };
  receptor?: { nombre?: unknown };
};

/** Formato: JSON { tipo: 'EC1_DEVOLUCION', envio: { id, codigo }, fecha, ubicacion }. */
export function parseReturnPayload(raw: string): ReturnQrPayload | null {
  let data: ReturnJson | null = null;
  try {
    data = JSON.parse(String(raw || '').trim()) as ReturnJson;
  } catch {
    return null;
  }
  if (!data || data.tipo !== 'EC1_DEVOLUCION') return null;
  const shipmentId = data.envio?.id ? String(data.envio.id) : '';
  const code = data.envio?.codigo ? String(data.envio.codigo) : '';
  if (!shipmentId || !code) return null;

  const latitude = Number(data.ubicacion?.lat);
  const longitude = Number(data.ubicacion?.lng);
  const accuracyValue = data.ubicacion?.precision;
  const accuracy = accuracyValue == null ? Number.NaN : Number(accuracyValue);
  const location = Number.isFinite(latitude) && Number.isFinite(longitude)
    ? {
        lat: latitude,
        lng: longitude,
        accuracy: Number.isFinite(accuracy) ? accuracy : null,
      }
    : null;

  return {
    shipmentId,
    code,
    generatedAt: data.fecha ? String(data.fecha) : '',
    token: data.token ? String(data.token) : null,
    location,
    recipientName: data.receptor?.nombre ? String(data.receptor.nombre) : '',
    raw: String(raw).trim(),
  };
}

export type ReturnDeliveryPayload = {
  shipmentId: string;
  code: string;
  generatedAt: string;
  token: string | null;
  location: PickupLocation | null;
  carrierName?: string;
  raw?: string;
};

type ReturnGroupJson = {
  tipo?: string;
  ruta?: { id?: unknown; codigo?: unknown };
  parada?: { id?: unknown; nombre?: unknown };
  envios?: Array<{ id?: unknown; codigo?: unknown } | null>;
  fecha?: unknown;
  token?: unknown;
  ubicacion?: { lat?: unknown; lng?: unknown; precision?: unknown };
  receptor?: { nombre?: unknown };
  transportador?: { id?: unknown; nombre?: unknown };
};

export type GroupReturnPayload = {
  groupReturn: true;
  routeId: string;
  routeCode: string;
  recipientId: string;
  recipientName: string;
  shipmentIds: string[];
  generatedAt: string;
  token: string | null;
  location: PickupLocation | null;
  raw?: string;
};

export type GroupReturnDeliveryPayload = GroupReturnPayload & {
  groupReturnDelivery: true;
  carrierId?: string;
  carrierName?: string;
};

function parseReturnGroupJson(raw: string): ReturnGroupJson | null {
  try {
    return JSON.parse(String(raw || '').trim()) as ReturnGroupJson;
  } catch {
    return null;
  }
}

function returnGroupLocation(data: ReturnGroupJson): PickupLocation | null {
  const latitude = Number(data.ubicacion?.lat);
  const longitude = Number(data.ubicacion?.lng);
  const accuracyValue = data.ubicacion?.precision;
  const accuracy = accuracyValue == null ? Number.NaN : Number(accuracyValue);
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? {
        lat: latitude,
        lng: longitude,
        accuracy: Number.isFinite(accuracy) ? accuracy : null,
      }
    : null;
}

function baseGroupReturnPayload(
  data: ReturnGroupJson,
  raw: string,
): Omit<GroupReturnPayload, 'groupReturn'> | null {
  const routeId = data.ruta?.id ? String(data.ruta.id) : '';
  const recipientId = data.parada?.id ? String(data.parada.id) : '';
  const shipmentIds = (Array.isArray(data.envios) ? data.envios : [])
    .map(item => (item?.id ? String(item.id) : ''))
    .filter(Boolean);
  if (!routeId || !recipientId || shipmentIds.length === 0) return null;
  return {
    routeId,
    routeCode: data.ruta?.codigo ? String(data.ruta.codigo) : '',
    recipientId,
    recipientName: data.parada?.nombre ? String(data.parada.nombre) : '',
    shipmentIds,
    generatedAt: data.fecha ? String(data.fecha) : '',
    token: data.token ? String(data.token) : null,
    location: returnGroupLocation(data),
    raw: String(raw).trim(),
  };
}

/** Formato: JSON { tipo: 'EC1_DEVOLUCION_GRUPAL', ruta, parada, envios, fecha, ubicacion }. */
export function parseGroupReturnPayload(raw: string): GroupReturnPayload | null {
  const data = parseReturnGroupJson(raw);
  if (!data || data.tipo !== 'EC1_DEVOLUCION_GRUPAL') return null;
  const base = baseGroupReturnPayload(data, raw);
  return base ? { groupReturn: true, ...base } : null;
}

/** Formato: JSON { tipo: 'EC1_DEVOLUCION_ENTREGA_GRUPAL', ruta, parada, envios, fecha, ubicacion, transportador }. */
export function parseGroupReturnDeliveryPayload(raw: string): GroupReturnDeliveryPayload | null {
  const data = parseReturnGroupJson(raw);
  if (!data || data.tipo !== 'EC1_DEVOLUCION_ENTREGA_GRUPAL') return null;
  const base = baseGroupReturnPayload(data, raw);
  if (!base) return null;
  return {
    groupReturn: true,
    groupReturnDelivery: true,
    ...base,
    carrierId: data.transportador?.id ? String(data.transportador.id) : undefined,
    carrierName: data.transportador?.nombre ? String(data.transportador.nombre) : '',
  };
}

type ReturnDeliveryJson = ReturnJson & {
  transportador?: { id?: unknown; nombre?: unknown };
};

/** Formato: JSON { tipo: 'EC1_DEVOLUCION_ENTREGA', envio, fecha, ubicacion, transportador }. */
export function parseReturnDeliveryPayload(raw: string): ReturnDeliveryPayload | null {
  let data: ReturnDeliveryJson | null = null;
  try {
    data = JSON.parse(String(raw || '').trim()) as ReturnDeliveryJson;
  } catch {
    return null;
  }
  if (!data || data.tipo !== 'EC1_DEVOLUCION_ENTREGA') return null;
  const shipmentId = data.envio?.id ? String(data.envio.id) : '';
  const code = data.envio?.codigo ? String(data.envio.codigo) : '';
  if (!shipmentId || !code) return null;

  const latitude = Number(data.ubicacion?.lat);
  const longitude = Number(data.ubicacion?.lng);
  const accuracyValue = data.ubicacion?.precision;
  const accuracy = accuracyValue == null ? Number.NaN : Number(accuracyValue);
  const location = Number.isFinite(latitude) && Number.isFinite(longitude)
    ? {
        lat: latitude,
        lng: longitude,
        accuracy: Number.isFinite(accuracy) ? accuracy : null,
      }
    : null;

  return {
    shipmentId,
    code,
    generatedAt: data.fecha ? String(data.fecha) : '',
    token: data.token ? String(data.token) : null,
    location,
    carrierName: data.transportador?.nombre ? String(data.transportador.nombre) : '',
    raw: String(raw).trim(),
  };
}

export function formatPickupLocation(location: PickupLocation | null | undefined): string {
  if (!location) return '';
  const latitude = Number(location.lat);
  const longitude = Number(location.lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
  const accuracy = Number(location.accuracy);
  const accuracyText = Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)} m)` : '';
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}${accuracyText}`;
}

export function locationFromShipment(shipment: PickupShipmentLike | null | undefined): PickupLocation | null {
  const latitude = Number(shipment?.pickup_latitude);
  const longitude = Number(shipment?.pickup_longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const accuracy = Number(shipment?.pickup_accuracy_m);
  return {
    lat: latitude,
    lng: longitude,
    accuracy: Number.isFinite(accuracy) ? accuracy : null,
  };
}

export function buildPickupPayload(
  shipment: PickupShipmentLike | null | undefined,
  location: PickupLocation | null,
  token?: string | null,
): string | null {
  if (!shipment) return null;
  const carrier = shipment.carrier_id || '';
  const base = `EC1.R.${shipment.code}.${compactUuid(shipment.id)}.${compactUuid(carrier)}`;
  const params = new URLSearchParams();
  if (token) params.set('k', token);
  if (location) {
    params.set('lat', String(Number(location.lat).toFixed(7)));
    params.set('lng', String(Number(location.lng).toFixed(7)));
    if (Number.isFinite(Number(location.accuracy))) {
      params.set('acc', String(Math.round(Number(location.accuracy))));
    }
  }
  if (!params.toString()) return base;
  return `${base}?${params.toString()}`;
}

export function formatClockTime(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
