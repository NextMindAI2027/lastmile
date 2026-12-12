import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession, ShipmentAttachment } from './index';

/* ===================== Rutas de envío (shippingRoute) ===================== */

export interface ShippingRouteAddressInput {
  country_code: 'CO';
  department: string;
  city: string;
  address_line: string;
}

export interface ShippingRoutePackageInput {
  description: string;
  cargo_nature?: 'Paquetería' | 'Carga Pesada';
  delivery_datetime?: string;
  delivery_datetime_end?: string;
  weight_kg: number;
  distancia_km?: number;
  declared_value?: number;
  declared_value_currency?: string;
  dimension_length_cm?: number;
  dimension_width_cm?: number;
  dimension_height_cm?: number;
}

export interface ShippingRouteRecipientInput {
  recipient_name: string;
  recipient_email: string;
  recipient_phone: string;
  address: ShippingRouteAddressInput;
  packages: ShippingRoutePackageInput[];
}

export interface ShippingRouteCreateInput {
  origin_contact: string;
  origin_phone: string;
  origin_address: ShippingRouteAddressInput;
  payment_timing: 'contra_entrega' | 'pago_recogida';
  payment_method: 'efectivo' | 'transferencia';
  payment_provider?: 'nequi' | 'daviplata' | 'otros' | null;
  recipients: ShippingRouteRecipientInput[];
  publish?: boolean;
}

export interface ShippingRoutePackageDto {
  id: string;
  shipment_id: string;
  shipment_code: string;
  description: string;
  cargo_nature?: 'Paquetería' | 'Carga Pesada';
  weight_kg: number | string;
  status: string;
  actual_delivery_at?: string | null;
}

export interface ShippingRouteRecipientDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  status: string;
  packages: ShippingRoutePackageDto[];
}

export interface ShippingRouteDto {
  id: string;
  code: string;
  status: string;
  total_recipients: number;
  total_packages: number;
  bid_count?: number;
  carrier_id?: string | null;
  created_at: string;
  recipients: ShippingRouteRecipientDto[];
}

export async function createShippingRoute(
  session: AuthSession,
  data: ShippingRouteCreateInput,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(`${API_BASE_URL}/shipping-routes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function appendShippingRouteRecipient(
  session: AuthSession,
  routeId: string,
  recipient: ShippingRouteRecipientInput,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(recipient),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function getShippingRoutes(session: AuthSession): Promise<ShippingRouteDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipping-routes`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto[];
}

/* ===================== Pujas por rutas ===================== */

export interface RouteBidDeliveryDto {
  recipient_id: string;
  recipient_name: string;
  amount: number | string;
}

export interface RouteBidTripDto {
  package_id: string;
  package_code: string;
  shipment_id: string;
  description: string;
  recipient_name: string;
  amount: number | string;
}

export interface RouteBidDto {
  id: string;
  route_id: string;
  carrier_id: string;
  carrier_name?: string;
  total_amount: number | string;
  currency: string;
  status: string;
  note: string;
  created_at: string;
  deliveries: RouteBidDeliveryDto[];
  trips: RouteBidTripDto[];
}

export interface AvailableShippingRouteDto extends ShippingRouteDto {
  my_bid?: RouteBidDto | null;
}

export async function getAvailableShippingRoutes(
  session: AuthSession,
): Promise<AvailableShippingRouteDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipping-routes/available`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AvailableShippingRouteDto[];
}

export async function submitShippingRouteBid(
  session: AuthSession,
  routeId: string,
  trips: Array<{ package_id: string; amount: number }>,
  note: string,
): Promise<RouteBidDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/bids`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ trips, note, currency: 'COP' }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RouteBidDto;
}

export async function getAssignedShippingRoutes(
  session: AuthSession,
): Promise<AvailableShippingRouteDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipping-routes/assigned`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AvailableShippingRouteDto[];
}

export async function getReceiverShippingRoutes(
  session: AuthSession,
): Promise<ShippingRouteDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipping-routes/receiver`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto[];
}

export interface RouteReceiptPackageDto {
  id: string;
  code: string;
  description: string;
  weight_kg: number | string;
  status: string;
  delivered_at: string | null;
}

export interface RouteReceiptDto {
  route_id: string;
  route_code: string;
  recipient_id: string;
  recipient_name: string;
  recipient_email: string;
  recipient_phone: string;
  address: string;
  status: string;
  sender_name: string;
  carrier_name: string;
  delivered_at: string | null;
  total_packages: number;
  total_weight_kg: number | string;
  packages: RouteReceiptPackageDto[];
  attachments: ShipmentAttachment[];
}

export async function getRouteReceipt(
  session: AuthSession,
  routeId: string,
  recipientId: string,
): Promise<RouteReceiptDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/receipt`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RouteReceiptDto;
}

export async function getRouteReceiptPdf(
  session: AuthSession,
  routeId: string,
  recipientId: string,
): Promise<Blob> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/receipt.pdf`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return await response.blob();
}

export async function getShippingRouteBids(
  session: AuthSession,
  routeId: string,
): Promise<RouteBidDto[]> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/bids`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RouteBidDto[];
}

export async function acceptShippingRouteBid(
  session: AuthSession,
  routeId: string,
  bidId: string,
): Promise<RouteBidDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/bids/${encodeURIComponent(bidId)}/accept`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RouteBidDto;
}

export type ShippingRoutePackageAction = 'RECOGER' | 'ENTREGAR' | 'INCIDENTE';

export async function applyShippingRoutePackageAction(
  session: AuthSession,
  routeId: string,
  action: ShippingRoutePackageAction,
  packageIds: string[],
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/packages/action`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ action, package_ids: packageIds }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function publishShippingRoute(
  session: AuthSession,
  routeId: string,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/publish`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function cancelShippingRoute(
  session: AuthSession,
  routeId: string,
  reason = '',
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/cancel`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ reason }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function releaseShippingRoute(
  session: AuthSession,
  routeId: string,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/release`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export async function closeShippingRouteRecipient(
  session: AuthSession,
  routeId: string,
  recipientId: string,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/close`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}

export interface RouteReturnQrResult {
  route_id: string;
  route_code: string;
  recipient_id: string;
  recipient_name: string;
  shipment_ids: string[];
  status: string;
  generated_at: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  payload: string;
  token: string;
}

export interface RouteReturnLocationInput {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
}

export interface RouteReturnActionInput {
  shipmentIds?: string[];
}

type RouteReturnVariant = 'receiver' | 'carrier';

export async function generateRouteReturnQr(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  location: RouteReturnLocationInput,
  shipmentIds?: string[],
): Promise<RouteReturnQrResult> {
  return requestRouteReturnQr(session, routeId, recipientId, location, 'receiver', shipmentIds);
}

export async function generateRouteReturnDeliveryQr(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  location: RouteReturnLocationInput,
  shipmentIds?: string[],
): Promise<RouteReturnQrResult> {
  return requestRouteReturnQr(session, routeId, recipientId, location, 'carrier', shipmentIds);
}

async function requestRouteReturnQr(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  location: RouteReturnLocationInput,
  variant: RouteReturnVariant,
  shipmentIds?: string[],
): Promise<RouteReturnQrResult> {
  const suffix = variant === 'carrier' ? 'return-delivery-qr' : 'return-qr';
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/${suffix}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy_m: location.accuracyM,
        shipment_ids: shipmentIds?.length ? shipmentIds : null,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RouteReturnQrResult;
}

export async function acceptRouteReturn(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  shipmentIds: string[] | undefined,
  token: string,
): Promise<ShippingRouteDto> {
  return postRouteReturnAction(session, routeId, recipientId, 'return-accept', shipmentIds, token);
}

export async function receiveRouteReturn(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  shipmentIds: string[] | undefined,
  token: string,
): Promise<ShippingRouteDto> {
  return postRouteReturnAction(session, routeId, recipientId, 'return-receive', shipmentIds, token);
}

async function postRouteReturnAction(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  action: 'return-accept' | 'return-receive',
  shipmentIds: string[] | undefined,
  token: string,
): Promise<ShippingRouteDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/${action}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        shipment_ids: shipmentIds?.length ? shipmentIds : null,
        token,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShippingRouteDto;
}
