import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import {
  isBackendUnreachable,
  isCarrierSession,
  readCarrierTransitBids,
  readCarrierTransitShipments,
  writeCarrierTransitBids,
  writeCarrierTransitShipments,
} from '../offline/carrierTransitCache';
import type {
  AuthSession,
  AuthenticatedUser,
  BidCreatePayload,
  BidOut,
  CarrierOption,
  CarrierVehicleCrewMember,
  CarrierVehicleInput,
  CarrierVehicleType,
  LoginResult,
  MyBid,
  ProfileOption,
  ProfileSelectionChallenge,
  RegisterRequest,
  RegistrationLocationInput,
  ShipmentAddressInput,
  ShipmentAttachment,
  ShipmentAttachmentKind,
  ShipmentAttachmentUpload,
  ShipmentCreatePayload,
  ShipmentUploadKind,
  UsageType,
  UserRole,
  VisibleShipment,
} from './index';

function usesCarrierTransitCache(
  session: AuthSession,
  status: string | undefined,
  dateFrom: string | undefined,
  dateTo: string | undefined,
  shipmentId: string | undefined,
  includeClosed: boolean,
  excludeTest: boolean,
): boolean {
  return Boolean(
    isCarrierSession(session)
    && !dateFrom
    && !dateTo
    && !shipmentId
    && !includeClosed
    && !excludeTest
    && (!status || status === 'EN_TRANSITO'),
  );
}

export async function getVisibleShipments(
  session: AuthSession,
  status?: 'EN_PUJA' | 'PENDIENTE_RECOGIDA' | 'EN_TRANSITO' | 'DEVOLUCION' | 'DEVOLUCION_EN_TRANSITO' | 'INCIDENTE' | 'NO_ENTREGADO' | 'ENTREGADO' | 'CERRADO',
  dateFrom?: string,
  dateTo?: string,
  shipmentId?: string,
  includeClosed = false,
  excludeTest = false,
): Promise<VisibleShipment[]> {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (dateFrom) params.set('date_from', dateFrom);
  if (dateTo) params.set('date_to', dateTo);
  if (shipmentId) params.set('shipment_id', shipmentId);
  if (includeClosed) params.set('include_closed', 'true');
  if (excludeTest) params.set('exclude_test', 'true');
  const query = params.toString() ? `?${params.toString()}` : '';
  const useCarrierCache = usesCarrierTransitCache(
    session,
    status,
    dateFrom,
    dateTo,
    shipmentId,
    includeClosed,
    excludeTest,
  );
  try {
    const response = await apiFetch(`${API_BASE_URL}/shipments/visible${query}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    const shipments = (await response.json()) as VisibleShipment[];
    if (useCarrierCache) writeCarrierTransitShipments(session.user.id, shipments);
    return shipments;
  } catch (error) {
    if (useCarrierCache && isBackendUnreachable(error)) {
      const cached = readCarrierTransitShipments(session.user.id);
      if (cached !== null) return cached;
    }
    throw error;
  }
}

export interface ShipmentStatusHistoryItem {
  id: string;
  shipment_id: string;
  from_status: string | null;
  to_status: string;
  actor_id: string | null;
  observation?: string | null;
  occurred_at: string;
  elapsed_seconds?: number | null;
}

export interface DeliveryValidationDto {
  shipment_id: string;
  picked_up_at: string | null;
  delivered_at: string;
  elapsed_seconds: number | null;
  estimated_seconds: number | null;
  difference_seconds: number | null;
  comment: string;
  updated_at: string;
}

export async function saveDeliveryValidation(
  session: AuthSession,
  shipmentId: string,
  comment: string,
): Promise<DeliveryValidationDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/validacion-entrega`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ comment }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as DeliveryValidationDto;
}

export interface TrackingQueryDto {
  shipment_id: string;
  query_number: number;
  free_limit: number;
  billable: boolean;
  charged: boolean;
  settlement_id: string | null;
  tariff_name: string | null;
  total_amount: string | null;
  currency: string | null;
}

export async function recordTrackingQuery(
  session: AuthSession,
  shipmentId: string,
): Promise<TrackingQueryDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/tracking-query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as TrackingQueryDto;
}

export async function getShipmentTimeline(
  session: AuthSession,
  shipmentId: string,
): Promise<ShipmentStatusHistoryItem[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/timeline`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentStatusHistoryItem[];
}

export interface ChatAttachmentMeta {
  name: string;
  mime_type: string;
  size_bytes: number;
  kind: string;
}

export interface ChatMessageDto {
  id: string;
  shipment_id: string;
  author_id: string;
  author_name: string;
  author_role: string;
  body: string;
  attachments: ChatAttachmentMeta[];
  kind?: 'text' | 'voice';
  audio_mime_type?: string | null;
  audio_size_bytes?: number | null;
  audio_duration_ms?: number | null;
  created_at: string;
}

export interface ChatConversationDto {
  shipment_id: string;
  code: string;
  origin: string;
  destination: string;
  status: string;
  last_message: string;
  last_message_at: string | null;
  unread_count: number;
}

export interface ShipmentBidSummaryDto {
  count: number;
  average: number;
}

export async function getShipmentBidSummary(
  session: AuthSession,
  shipmentId: string,
): Promise<ShipmentBidSummaryDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/bids/summary`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentBidSummaryDto;
}

export interface ShipmentIncidentContextDto {
  shipment_id: string;
  code: string;
  status: string;
  origin: string;
  destination: string;
  sender_name: string;
  sender_email: string;
  recipient_name: string;
  recipient_email: string | null;
  recipient_phone: string;
  carrier_name: string;
  carrier_email: string;
}

export interface ShipmentIncidentDto {
  id: string;
  code: string;
  shipment_id: string;
  reporter_id: string;
  reporter_name: string;
  types: string[];
  categories: string[];
  severity: string;
  severity_label: string;
  incident_code: string;
  description: string;
  actions: string;
  occurred_at: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  location_address: string | null;
  photo_attachment_id: string | null;
  chat_message_id: string | null;
  email_status: string;
  email_recipients: string[];
  email_error: string | null;
  created_at: string;
}

export interface ShipmentIncidentCollectionDto {
  context: ShipmentIncidentContextDto;
  incidents: ShipmentIncidentDto[];
}

export interface ShipmentIncidentPayload {
  types: string[];
  categories: string[];
  severity: 'critical' | 'high' | 'medium';
  severity_label: string;
  incident_code: string;
  description: string;
  actions: string;
  occurred_at: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  location_address: string | null;
  photo_data_url: string | null;
}

export interface ShipmentIncidentUpdatePayload {
  description: string;
  actions: string;
}

export interface IncidentSupportCandidateDto {
  incident_id: string;
  incident_code: string;
  shipment_id: string;
  shipment_code: string;
  severity: string;
  severity_label: string;
  description: string;
  occurred_at: string;
  incident_location: string | null;
  incident_latitude: number | null;
  incident_longitude: number | null;
  destination_address: string;
  recipient_name: string;
  recipient_phone: string;
  support_plan_status: string | null;
}

export interface IncidentSupportPlanDto {
  id: string;
  incident_id: string;
  shipment_id: string;
  status: string;
  severity: string;
  package_intact: boolean;
  pickup_address: string;
  pickup_latitude: number | null;
  pickup_longitude: number | null;
  destination_address: string;
  recipient_name: string;
  recipient_phone: string;
  notes: string;
  notified_drivers: number;
  created_at: string;
}

export async function getIncidentSupportCandidates(
  session: AuthSession,
  includeCritical = false,
): Promise<IncidentSupportCandidateDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/incident-support/candidates?include_critical=${includeCritical}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as IncidentSupportCandidateDto[];
}

export async function createIncidentSupportPlan(
  session: AuthSession,
  incidentId: string,
  payload: { package_intact: boolean; notes: string },
): Promise<IncidentSupportPlanDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/incident-support/${encodeURIComponent(incidentId)}/plans`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        'Idempotency-Key': `incident-support-${incidentId}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as IncidentSupportPlanDto;
}

async function incidentJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as T;
}

export async function getShipmentIncidents(
  session: AuthSession,
  shipmentId: string,
): Promise<ShipmentIncidentCollectionDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/incidents`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  return incidentJson<ShipmentIncidentCollectionDto>(response);
}

export async function createShipmentIncident(
  session: AuthSession,
  shipmentId: string,
  payload: ShipmentIncidentPayload,
): Promise<ShipmentIncidentDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/incidents`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  return incidentJson<ShipmentIncidentDto>(response);
}

export async function updateShipmentIncident(
  session: AuthSession,
  shipmentId: string,
  incidentId: string,
  payload: ShipmentIncidentUpdatePayload,
): Promise<ShipmentIncidentDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/incidents/${encodeURIComponent(incidentId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  return incidentJson<ShipmentIncidentDto>(response);
}

export async function resendShipmentIncident(
  session: AuthSession,
  shipmentId: string,
  incidentId: string,
): Promise<ShipmentIncidentDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/incidents/${encodeURIComponent(incidentId)}/reenviar`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  return incidentJson<ShipmentIncidentDto>(response);
}

export async function getShipmentMessages(
  session: AuthSession,
  shipmentId: string,
): Promise<ChatMessageDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/messages`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatMessageDto[];
}

export async function sendShipmentMessage(
  session: AuthSession,
  shipmentId: string,
  body: string,
  attachments: ChatAttachmentMeta[] = [],
): Promise<ChatMessageDto> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ body, attachments }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatMessageDto;
}

export async function sendShipmentVoiceMessage(
  session: AuthSession,
  shipmentId: string,
  audio: Blob,
  durationMs: number,
): Promise<ChatMessageDto> {
  const formData = new FormData();
  const extension = audio.type.includes('mp4')
    ? 'm4a'
    : audio.type.includes('ogg')
      ? 'ogg'
      : audio.type.includes('mpeg')
        ? 'mp3'
        : audio.type.includes('wav')
          ? 'wav'
          : 'webm';
  formData.append('audio', audio, `nota-voz.${extension}`);
  formData.append('duration_ms', String(Math.max(1, Math.round(durationMs))));
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/messages/voice`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
    body: formData,
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatMessageDto;
}

export async function getShipmentMessageAudio(
  session: AuthSession,
  shipmentId: string,
  messageId: string,
): Promise<Blob> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/messages/${encodeURIComponent(messageId)}/audio`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return response.blob();
}

export async function markShipmentMessagesRead(
  session: AuthSession,
  shipmentId: string,
): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/messages/read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function getChatConversations(session: AuthSession): Promise<ChatConversationDto[]> {
  const response = await apiFetch(`${API_BASE_URL}/chat/conversations`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ChatConversationDto[];
}

export interface NotificationItemDto {
  id: string;
  type: string;
  notification_code?: string;
  title: string;
  description: string;
  created_at: string;
  read: boolean;
  shipment_id: string | null;
  shipment_code: string | null;
  action: string;
}

export interface NotificationFeedDto {
  items: NotificationItemDto[];
  unread_count: number;
  total_count: number;
}

export interface NotificationPreferenceDto {
  code: string;
  name: string;
  description: string;
  category: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  enabled: boolean;
  updated_at: string | null;
}

export interface NotificationPreferencesDto {
  items: NotificationPreferenceDto[];
  enabled_count: number;
  total_count: number;
}

export async function getNotificationPreferences(
  session: AuthSession,
): Promise<NotificationPreferencesDto> {
  const response = await apiFetch(`${API_BASE_URL}/notifications/preferences`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferencesDto;
}

export async function updateNotificationPreference(
  session: AuthSession,
  code: string,
  enabled: boolean,
): Promise<NotificationPreferenceDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/notifications/preferences/${encodeURIComponent(code)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferenceDto;
}

export async function updateNotificationPreferences(
  session: AuthSession,
  items: Array<{ code: string; enabled: boolean }>,
): Promise<NotificationPreferencesDto> {
  const response = await apiFetch(`${API_BASE_URL}/notifications/preferences`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferencesDto;
}

export async function getNotifications(
  session: AuthSession,
  limit = 50,
): Promise<NotificationFeedDto> {
  const response = await apiFetch(`${API_BASE_URL}/notifications?limit=${limit}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationFeedDto;
}

export async function markNotificationRead(
  session: AuthSession,
  notificationId: string,
): Promise<void> {
  const response = await apiFetch(
    `${API_BASE_URL}/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function markAllNotificationsRead(session: AuthSession): Promise<number> {
  const response = await apiFetch(`${API_BASE_URL}/notifications/read-all`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const result = (await response.json()) as { marked?: number };
  return Number(result.marked) || 0;
}


export async function getAdminUserNotificationPreferences(
  session: AuthSession,
  userId: string,
): Promise<NotificationPreferencesDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/notifications/preferences`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferencesDto;
}

export async function updateAdminUserNotificationPreference(
  session: AuthSession,
  userId: string,
  code: string,
  enabled: boolean,
): Promise<NotificationPreferenceDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/notifications/preferences/${encodeURIComponent(code)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferenceDto;
}

export async function updateAdminUserNotificationPreferences(
  session: AuthSession,
  userId: string,
  items: Array<{ code: string; enabled: boolean }>,
): Promise<NotificationPreferencesDto> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/notifications/preferences`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as NotificationPreferencesDto;
}

export const RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE =
  'El destinatario del envío, no esta dentro dentro de la zona del círculo de confianza.';
export const RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION = '¿Desea crear el envío de todos modos?';

export class RecipientOutsideTrustCircleError extends Error {
  constructor(detail?: string) {
    super(detail || `${RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE} ${RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION}`);
    this.name = 'RecipientOutsideTrustCircleError';
  }
}

export async function createShipment(
  session: AuthSession,
  payload: ShipmentCreatePayload,
): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(payload),
  });
  if (response.status === 409) {
    let detail = '';
    try {
      const body = (await response.clone().json()) as { detail?: unknown };
      if (typeof body.detail === 'string') detail = body.detail;
    } catch {
      detail = '';
    }
    if (/c[ií]rculo de confianza/i.test(detail)) {
      throw new RecipientOutsideTrustCircleError(detail);
    }
    throw new Error(detail || (await getErrorMessage(response)));
  }
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const shipment = (await response.json()) as VisibleShipment;
  shipment.idempotent_replay = response.headers.get('Idempotency-Replayed') === 'true';
  return shipment;
}

export async function uploadShipmentAttachment(
  session: AuthSession,
  shipmentId: string,
  attachment: ShipmentAttachmentUpload,
): Promise<ShipmentAttachment> {
  const form = new FormData();
  form.append('kind', attachment.kind);
  form.append('document_number', attachment.document_number ?? '');
  form.append('physical_document', String(Boolean(attachment.physical_document)));
  form.append('file', attachment.file, attachment.file.name);
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
    body: form,
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentAttachment;
}

/** Envíos en puja donde el transportista todavía puede ofertar. */
export async function getAvailableShipments(session: AuthSession): Promise<VisibleShipment[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/available`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment[];
}

/** Ejecuta la validación de entregas estimadas excedidas al iniciar la app. */
export async function validateOverdueDeliveries(session: AuthSession): Promise<number> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/validate-overdue-deliveries`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const result = (await response.json()) as { incidents?: number };
  return Number(result.incidents) || 0;
}

/** Transportistas referidos por el remitente o con envíos previos para él. */
export async function getCarrierOptions(
  session: AuthSession,
  query?: string,
): Promise<CarrierOption[]> {
  const params = new URLSearchParams();
  if (query && query.trim()) params.set('query', query.trim());
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiFetch(`${API_BASE_URL}/shipments/carriers${suffix}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CarrierOption[];
}

/** Pujas recibidas por un envío (vista del remitente). */
export async function getShipmentBids(session: AuthSession, shipmentId: string): Promise<ShipmentBid[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/bids`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentBid[];
}

/** Vehículos registrados por el transportista que envió una puja. */
export async function getBidVehicles(session: AuthSession, bidId: string): Promise<CarrierVehicleDetails[]> {
  const response = await apiFetch(`${API_BASE_URL}/bids/${bidId}/vehicles`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CarrierVehicleDetails[];
}

/** Token opaco emitido por el backend para un QR de recogida. */
export interface PickupQrToken {
  token: string;
  issued_at: string;
  expires_at: string;
  shipment_id?: string | null;
  route_id?: string | null;
  recipient_id?: string | null;
}

/** Termina la recogida: el envío pasa a en tránsito. */
export async function completePickup(
  session: AuthSession,
  shipmentId: string,
  code: string,
  carrierId: string,
  token: string,
): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/recoger`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ code, token, carrier_id: carrierId }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** Recogida grupal de varios paquetes con un único QR de parada. */
export async function completeGroupPickup(
  session: AuthSession,
  shipmentIds: string[],
  carrierId: string,
  groupCode: string,
  routeId: string,
  recipientId: string,
  token: string,
): Promise<VisibleShipment[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/recoger-grupal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      shipment_ids: shipmentIds,
      carrier_id: carrierId,
      group_code: groupCode,
      route_id: routeId,
      recipient_id: recipientId,
      token,
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment[];
}

export interface ReceptionChecklistPayload {
  packaging_intact: boolean;
  declared_weight_matches: boolean;
  contents_match_request: boolean;
}

export interface ReceptionEvidence {
  signatureDataUrl?: string | null;
  photoDataUrls?: string[];
  checklist?: ReceptionChecklistPayload;
  deliveryQrGeneratedAt?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracyM?: number | null;
}

export interface RecipientLookupResult {
  email: string;
  registered: boolean;
  name: string | null;
  phone: string | null;
  address: string | null;
}

export async function lookupRecipient(
  session: AuthSession,
  email: string,
): Promise<RecipientLookupResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/recipient-lookup?email=${encodeURIComponent(email.trim())}`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RecipientLookupResult;
}

export interface ThirdPartyDeliveryPayload extends ReceptionEvidence {
  recipientName: string;
  recipientDocument: string;
  recipientPhone?: string;
  recipientRelationship?: string;
  observacion?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyM?: number | null;
  address?: string;
}

export async function deliverToThirdParty(
  session: AuthSession,
  shipmentId: string,
  payload: ThirdPartyDeliveryPayload,
): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/entregar-tercero`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      recipient_name: payload.recipientName.trim(),
      recipient_document: payload.recipientDocument.trim(),
      recipient_phone: (payload.recipientPhone || '').trim(),
      recipient_relationship: (payload.recipientRelationship || '').trim(),
      observacion: (payload.observacion || '').trim(),
      signature_data_url: payload.signatureDataUrl,
      photo_data_urls: payload.photoDataUrls || [],
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      accuracy_m: payload.accuracyM ?? null,
      address: (payload.address || '').trim(),
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** El receptor confirma la recepción: el envío pasa a entregado. */
export async function confirmReception(
  session: AuthSession,
  shipmentId: string,
  observacion = '',
  evidence: ReceptionEvidence = {},
): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/entregar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      observacion: observacion.trim(),
      checklist: evidence.checklist,
      signature_data_url: evidence.signatureDataUrl || null,
      photo_data_urls: evidence.photoDataUrls || [],
      delivery_qr_generated_at: evidence.deliveryQrGeneratedAt || null,
      latitude: evidence.latitude ?? null,
      longitude: evidence.longitude ?? null,
      accuracy_m: evidence.accuracyM ?? null,
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** El receptor confirma la entrega de todos los paquetes de un QR de parada. */
export async function confirmGroupReception(
  session: AuthSession,
  shipmentIds: string[],
  routeId: string,
  recipientId: string,
  observacion = '',
  evidence: ReceptionEvidence = {},
): Promise<VisibleShipment[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/entregar-grupal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      route_id: routeId,
      recipient_id: recipientId,
      shipment_ids: shipmentIds,
      observacion: observacion.trim(),
      checklist: evidence.checklist,
      signature_data_url: evidence.signatureDataUrl || null,
      photo_data_urls: evidence.photoDataUrls || [],
      delivery_qr_generated_at: evidence.deliveryQrGeneratedAt || null,
      latitude: evidence.latitude ?? null,
      longitude: evidence.longitude ?? null,
      accuracy_m: evidence.accuracyM ?? null,
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment[];
}

export interface ShipmentReturnPayload {
  comment: string;
  uncheckedChecks: string[];
}

/** El receptor rechaza un paquete: queda en devolución y se notifica al remitente. */
export async function returnShipment(
  session: AuthSession,
  shipmentId: string,
  payload: ShipmentReturnPayload,
): Promise<VisibleShipment> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/devolucion`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        comment: payload.comment.trim(),
        unchecked_checks: payload.uncheckedChecks,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** El receptor rechaza todos los paquetes de una parada con un único comentario. */
export async function returnGroupShipments(
  session: AuthSession,
  shipmentIds: string[],
  routeId: string,
  recipientId: string,
  payload: ShipmentReturnPayload,
): Promise<VisibleShipment[]> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/devolucion-grupal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      route_id: routeId,
      recipient_id: recipientId,
      shipment_ids: shipmentIds,
      comment: payload.comment.trim(),
      unchecked_checks: payload.uncheckedChecks,
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment[];
}

export interface ReturnQrLocation {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
}

export interface ReturnQrResult {
  shipment_id: string;
  code: string;
  status: string;
  generated_at: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  payload: string;
  token: string;
}

/** Genera el QR de devolución con la ubicación actual del receptor. */
export async function generateReturnQr(
  session: AuthSession,
  shipmentId: string,
  location: ReturnQrLocation,
): Promise<ReturnQrResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/devolucion-qr`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy_m: location.accuracyM ?? null,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ReturnQrResult;
}

/** El transportador acepta la devolución después de leer el QR del receptor. */
export async function acceptReturn(
  session: AuthSession,
  shipmentId: string,
  token: string,
): Promise<VisibleShipment> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/aceptar-devolucion`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ token }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** El transportador genera el QR para entregar la devolución al remitente. */
export async function generateReturnDeliveryQr(
  session: AuthSession,
  shipmentId: string,
  location: ReturnQrLocation,
): Promise<ReturnQrResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/devolucion-entrega-qr`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy_m: location.accuracyM ?? null,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ReturnQrResult;
}

/** El remitente confirma la recepción de la devolución. */
export async function receiveReturn(
  session: AuthSession,
  shipmentId: string,
  token: string,
): Promise<VisibleShipment> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/recibir-devolucion`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ token }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

export interface RatingPayload {
  punctuality: number;
  package_condition: number;
  communication: number;
  comment: string;
}

export interface ShipmentRatingResult extends RatingPayload {
  id: string;
  shipment_id: string;
  rater_id: string;
  rated_user_id: string;
  created_at: string;
  rating_avg: number;
  rating_count: number;
}

/** Califica a un participante del envío entregado. */
export async function rateShipment(
  session: AuthSession,
  shipmentId: string,
  payload: RatingPayload,
  ratedUserId?: string,
): Promise<ShipmentRatingResult> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/rating`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ ...payload, rated_user_id: ratedUserId ?? null }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentRatingResult;
}

export type ReceiptActorRole = 'remitente' | 'transportista' | 'receptor';

export interface ReceiptRating {
  id: string;
  shipment_id: string;
  rater_id: string;
  rated_user_id: string;
  punctuality: number;
  package_condition: number;
  communication: number;
  comment: string;
  created_at: string;
  rating_avg: number;
  rating_count: number;
}

export interface ReceiptActor {
  id: string;
  name: string;
  role: ReceiptActorRole;
  rating_avg: number;
  rating_count: number;
  my_rating: ReceiptRating | null;
  can_rate: boolean;
}

export interface CommissionSettlementItem {
  id: string;
  tariff_id: string;
  tariff_name: string;
  tariff_type: string;
  tariff_value: string;
  applied_amount: string;
  currency: string;
}

export interface CommissionSettlement {
  id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  charge_kind?: string;
  vas_service?: string | null;
  payment_timing: string;
  event: string;
  freight_amount: string;
  freight_currency: string;
  total_amount: string;
  currency: string;
  status: string;
  account_status: string;
  settled_at: string;
  items: CommissionSettlementItem[];
}

export interface ShipmentReceipt {
  id: string;
  code: string;
  status: string;
  origin: string;
  destination: string;
  sender: ReceiptActor;
  recipient: ReceiptActor | null;
  carrier: ReceiptActor | null;
  origin_contact: string;
  origin_phone: string;
  destination_contact: string;
  destination_phone: string;
  description: string;
  weight_kg: number;
  distance_km: string | null;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  declared_value: string | null;
  declared_value_currency: string | null;
  accepted_value: string | null;
  currency: string;
  payment_timing: string | null;
  payment_method: string | null;
  payment_provider: string | null;
  pickup_note: string | null;
  reception_observation: string | null;
  recipient_not_registered: boolean;
  third_party_recipient_name: string | null;
  third_party_recipient_document: string | null;
  third_party_recipient_phone: string | null;
  third_party_recipient_relationship: string | null;
  delivery_latitude: string | number | null;
  delivery_longitude: string | number | null;
  delivery_accuracy_m: string | number | null;
  delivery_address: string | null;
  created_at: string;
  pickup_at: string | null;
  delivered_at: string | null;
  suggested_delivery_at: string | null;
  attachments: ShipmentAttachment[];
  commission_settlements?: CommissionSettlement[];
  blockchain_on: number;
}

export async function getShipmentReceipt(
  session: AuthSession,
  shipmentId: string,
): Promise<ShipmentReceipt> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/receipt`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentReceipt;
}

export async function getShipmentReceiptPdf(
  session: AuthSession,
  shipmentId: string,
): Promise<Blob> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/receipt.pdf`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return response.blob();
}

export async function getShipmentAttachmentFile(
  session: AuthSession,
  shipmentId: string,
  attachmentId: string,
): Promise<Blob> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/attachments/${encodeURIComponent(attachmentId)}/file`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return response.blob();
}

/** Fotografía de perfil del transportador asignado, visible para participantes del envío. */
export async function getShipmentCarrierPhoto(
  session: AuthSession,
  shipmentId: string,
): Promise<Blob | null> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/carrier-photo`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return response.blob();
}

export interface PickupEvidencePayload {
  /** Compatibilidad con llamadas de una sola foto. */
  photoDataUrl?: string;
  photoDataUrls?: string[];
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
}

export interface AutonomousPickupPayload {
  photoDataUrls: string[];
  signatureDataUrl: string;
  handoverPersonName: string;
  handoverPersonDocument: string;
  handoverPersonPhone?: string;
  handoverRelationship?: string;
  handoverPartyType?: 'tercero';
  observation?: string;
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
}

export interface PickupHandover {
  shipment_id: string;
  party_type: 'tercero';
  name: string;
  document: string;
  phone: string;
  relationship: string;
  observation: string;
  recorded_by_id?: string | null;
  recorded_at: string;
}

export async function completeAutonomousPickup(
  session: AuthSession,
  shipmentId: string,
  payload: AutonomousPickupPayload,
): Promise<VisibleShipment> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/recogida-autonoma`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        'Idempotency-Key': `reverse-pickup-${shipmentId}`,
      },
      body: JSON.stringify({
        photo_data_urls: payload.photoDataUrls,
        signature_data_url: payload.signatureDataUrl,
        handover_person_name: payload.handoverPersonName.trim(),
        handover_person_document: payload.handoverPersonDocument.trim(),
        handover_person_phone: (payload.handoverPersonPhone || '').trim(),
        handover_relationship: (payload.handoverRelationship || '').trim(),
        handover_party_type: payload.handoverPartyType || 'tercero',
        observation: (payload.observation || '').trim(),
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy_m: payload.accuracyM ?? null,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

export async function getPickupHandover(
  session: AuthSession,
  shipmentId: string,
): Promise<PickupHandover> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/pickup-handover`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as PickupHandover;
}

/** Evidencia obligatoria antes de mostrar el QR de recogida. */
export async function savePickupEvidence(
  session: AuthSession,
  shipmentId: string,
  payload: PickupEvidencePayload,
): Promise<VisibleShipment> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/evidencia-recogida`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        photo_data_url: payload.photoDataUrls?.length ? null : payload.photoDataUrl || null,
        photo_data_urls: payload.photoDataUrls ?? (payload.photoDataUrl ? [payload.photoDataUrl] : []),
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy_m: payload.accuracyM ?? null,
      }),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** Emite un token opaco de un solo uso para el QR de recogida. */
export async function issuePickupQr(
  session: AuthSession,
  shipmentId: string,
): Promise<PickupQrToken> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/pickup-qr`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as PickupQrToken;
}

/** Emite un token opaco de un solo uso para el QR de recogida de una parada. */
export async function issueGroupPickupQr(
  session: AuthSession,
  routeId: string,
  recipientId: string,
  shipmentIds?: string[],
): Promise<PickupQrToken> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipping-routes/${encodeURIComponent(routeId)}/recipients/${encodeURIComponent(recipientId)}/pickup-qr`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(shipmentIds && shipmentIds.length ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(shipmentIds && shipmentIds.length ? { body: JSON.stringify({ shipment_ids: shipmentIds }) } : {}),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as PickupQrToken;
}

/** Descarta la evidencia de recogida cuando se abandona el QR sin validar. */
export async function discardPickupEvidence(
  session: AuthSession,
  shipmentId: string,
): Promise<void> {
  const response = await apiFetch(
    `${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/evidencia-recogida`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

/** El remitente valida la recogida realizada por el transportador. */
export async function validatePickup(session: AuthSession, shipmentId: string): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${encodeURIComponent(shipmentId)}/validar-recogida`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** Observación del remitente sobre la recogida (popup tras "Terminar recogida"). */
export async function savePickupObservation(session: AuthSession, shipmentId: string, observacion: string): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/observacion-recogida`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ observacion }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** Cierra un envío entregado para retirarlo de dashboards y operaciones. */
export async function closeShipment(session: AuthSession, shipmentId: string): Promise<VisibleShipment> {
  const response = await apiFetch(`${API_BASE_URL}/shipments/${shipmentId}/cerrar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as VisibleShipment;
}

/** El remitente acepta una puja: el envío pasa a pendiente de recogida. */
export async function acceptBid(session: AuthSession, bidId: string): Promise<BidOut> {
  const response = await apiFetch(`${API_BASE_URL}/bids/${bidId}/accept`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as BidOut;
}

/** Envía la puja del transportista y la persiste en la base de datos. */
export async function createBid(session: AuthSession, payload: BidCreatePayload): Promise<BidOut> {
  const response = await apiFetch(`${API_BASE_URL}/bids`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as BidOut;
}

/** Retira una puja que sigue vigente (estado OFRECIDA). */
export async function withdrawBid(session: AuthSession, bidId: string): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/bids/${bidId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export interface CarrierVehicleDetails {
  id: string;
  vehicle_type: CarrierVehicleType;
  plate: string;
  capacity_kg: string | number;
  model: string;
  driver: CarrierVehicleCrewMember | null;
  helper: CarrierVehicleCrewMember | null;
}

/** Vehículos registrados por el transportador autenticado. */
export async function getMyVehicles(session: AuthSession): Promise<CarrierVehicleDetails[]> {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile/vehicles`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CarrierVehicleDetails[];
}

export async function createMyVehicle(
  session: AuthSession,
  payload: CarrierVehicleInput,
): Promise<CarrierVehicleDetails> {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile/vehicles`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CarrierVehicleDetails;
}

export async function updateMyVehicle(
  session: AuthSession,
  vehicleId: string,
  payload: CarrierVehicleInput,
): Promise<CarrierVehicleDetails> {
  const response = await apiFetch(
    `${API_BASE_URL}/auth/profile/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as CarrierVehicleDetails;
}

export async function deleteMyVehicle(
  session: AuthSession,
  vehicleId: string,
): Promise<void> {
  const response = await apiFetch(
    `${API_BASE_URL}/auth/profile/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

/** Pujas recibidas por un envío, con el nombre del transportista. */
export interface ShipmentBid {
  id: string;
  transportista_id: string;
  transportista_nombre: string;
  monto: string;
  moneda: string;
  estado: string;
  tiempo_entrega: string;
  servicios: string[];
  nota: string;
  note?: string | null;
  created_at: string;
  rating_avg?: number;
  rating_count?: number;
}

/** Pujas enviadas por el transportista autenticado. */
export async function getMyBids(session: AuthSession): Promise<MyBid[]> {
  const useCarrierCache = isCarrierSession(session);
  try {
    const response = await apiFetch(`${API_BASE_URL}/bids/mine`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    const bids = (await response.json()) as MyBid[];
    if (useCarrierCache) writeCarrierTransitBids(session.user.id, bids);
    return bids;
  } catch (error) {
    if (useCarrierCache && isBackendUnreachable(error)) {
      const cached = readCarrierTransitBids(session.user.id);
      if (cached !== null) return cached;
    }
    throw error;
  }
}
