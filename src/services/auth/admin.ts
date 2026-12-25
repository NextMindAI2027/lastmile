import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface AdminSummaryTotals {
  packages: number;
  routes: number;
  incidents: number;
  users: number;
  nodes: number;
  active_nodes: number;
  transactions: number;
  transactions_period: number;
  events_today: number;
  delivered: number;
  in_transit: number;
  pending: number;
  cancelled: number;
}

export interface AdminSeriesPoint {
  date: string;
  packages: number;
  transactions: number;
  deliveries: number;
}

export interface AdminStatusCount {
  status: string;
  count: number;
}

export interface AdminEvent {
  id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  actor_id: string;
  actor_name: string | null;
  actor_role: string | null;
  version: number;
  occurred_at: string;
  payload: Record<string, unknown>;
}

export interface AdminSummary {
  days: number;
  totals: AdminSummaryTotals;
  series: AdminSeriesPoint[];
  statuses: AdminStatusCount[];
  recent_events: AdminEvent[];
}

export type AdminVersionChangeType = 'MAJOR' | 'MINOR' | 'PATCH';

export interface AdminSystemAlarm {
  id: string;
  priority: 'Urgente' | 'Alta' | 'Media' | 'Baja' | string;
  alarm_type: string;
  title: string;
  description: string;
  shipment_id: string | null;
  shipment_code: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminGeofenceDiagnosticLocation {
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  address: string | null;
}

export interface AdminGeofenceDiagnosticFence {
  center_latitude: number | null;
  center_longitude: number | null;
  radius_m: number;
  reference_address: string | null;
  distance_km: number | null;
  distance_m: number | null;
  inside: boolean | null;
}

export interface AdminGeofenceDiagnostic {
  alarm_id: string;
  alarm_type: string;
  alarm_created_at: string;
  shipment_id: string;
  shipment_code: string;
  shipment_status: string;
  actor_name: string | null;
  delivery_address: string;
  reported_address: string | null;
  captured_location: AdminGeofenceDiagnosticLocation | null;
  geofence: AdminGeofenceDiagnosticFence;
  conclusion: string;
}

export interface AdminVersionHistoryItem {
  id: number;
  version: string;
  semantic_version: string;
  build_date: string;
  change_type: AdminVersionChangeType;
  title: string;
  changes: string[];
  created_at: string;
}

export type MetricsGranularity = 'day' | 'month' | 'year';

export interface MetricsPeriod {
  start: string;
  end: string;
  granularity: MetricsGranularity;
}

export interface MetricsTotals {
  shipments_created: number;
  deliveries: number;
  transitions: number;
  bids: number;
  incidents: number;
  registered_recipient_deliveries: number;
  unregistered_recipient_deliveries: number;
  average_delivery_hours: number | null;
  average_transition_hours: number | null;
  average_time_to_pickup_hours: number | null;
  average_time_in_transit_hours: number | null;
  on_time_delivery_rate: number | null;
}

export interface MetricsSeriesPoint {
  bucket: string;
  shipments: number;
  deliveries: number;
  transitions: number;
}

export interface TransitionMetric {
  from_status: string | null;
  to_status: string;
  count: number;
  average_hours: number | null;
  minimum_hours: number | null;
  maximum_hours: number | null;
}

export interface RatingMetric {
  actor_role: string;
  ratings_count: number;
  average: number | null;
  punctuality: number | null;
  package_condition: number | null;
  communication: number | null;
}

export interface StatusMetric {
  status: string;
  count: number;
}

export interface AdminMetrics {
  period: MetricsPeriod;
  totals: MetricsTotals;
  series: MetricsSeriesPoint[];
  transition_intervals: TransitionMetric[];
  ratings_by_actor: RatingMetric[];
  status_distribution: StatusMetric[];
}

export interface StandardMetric {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  formula: string;
  note: string;
}

export interface AdminStandardMetrics {
  period: { start: string; end: string; days: number };
  metrics: StandardMetric[];
}

export type AdminUserRole = 'remitente' | 'transportista' | 'receptor' | 'administrador';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  company: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  city_id: string;
  usage_type?: string;
  account_type?: string;
  account_type_id?: number;
  rating_avg: number;
  rating_count: number;
  is_active: boolean;
  bids_blocked?: boolean;
  bids_blocked_at?: string | null;
  bids_blocked_reason?: string | null;
  created_at: string;
  updated_at?: string;
  last_login?: string | null;
}

export interface AdminProfile {
  code: string;
  database_role: string;
  display_name: string;
  description: string;
  is_active: boolean;
}

export interface AdminUserCreateInput {
  name: string;
  email: string;
  password: string;
  role: AdminUserRole;
  company: string;
  phone: string;
  address: string;
  city_id: string;
  usage_type: 'personal' | 'empresarial';
  account_type: 'freemium' | 'premium';
  is_active: boolean;
}

export type AdminUserUpdateInput = Partial<Omit<AdminUserCreateInput, 'password'>> & {
  bids_blocked?: boolean;
};

export interface AdminNode {
  id: string;
  name: string;
  email: string;
  role: string;
  bc_node_id: string;
  is_active: boolean;
  created_at: string;
}

export async function getAdminSummary(session: AuthSession, days = 7): Promise<AdminSummary> {
  const response = await apiFetch(`${API_BASE_URL}/admin/summary?days=${days}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminSummary;
}

export async function getAdminMetrics(
  session: AuthSession,
  granularity: MetricsGranularity = 'day',
  start?: string,
  end?: string,
): Promise<AdminMetrics> {
  const params = new URLSearchParams({ granularity });
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  const response = await apiFetch(`${API_BASE_URL}/admin/metrics?${params.toString()}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminMetrics;
}

export async function getAdminStandardMetrics(session: AuthSession): Promise<AdminStandardMetrics> {
  const response = await apiFetch(`${API_BASE_URL}/admin/metrics/standard`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminStandardMetrics;
}

export async function getAdminUsers(session: AuthSession, query = '', limit = 100): Promise<AdminUser[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('query', query.trim());
  params.set('limit', String(limit));
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await apiFetch(`${API_BASE_URL}/admin/users${suffix}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser[];
}

export async function getAdminUser(session: AuthSession, userId: string): Promise<AdminUser> {
  const response = await apiFetch(`${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser;
}

export async function getAdminProfiles(): Promise<AdminProfile[]> {
  const response = await apiFetch(`${API_BASE_URL}/profiles`);
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminProfile[];
}

export async function createAdminUser(
  session: AuthSession,
  input: AdminUserCreateInput,
): Promise<AdminUser> {
  const response = await apiFetch(`${API_BASE_URL}/admin/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser;
}

export async function updateAdminUser(
  session: AuthSession,
  userId: string,
  input: AdminUserUpdateInput,
): Promise<AdminUser> {
  const response = await apiFetch(`${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser;
}

export async function deactivateAdminUser(session: AuthSession, userId: string): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function getAdminBlockedCarriers(session: AuthSession): Promise<AdminUser[]> {
  const response = await apiFetch(`${API_BASE_URL}/admin/blocked-carriers`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser[];
}

export async function unblockAdminCarrier(
  session: AuthSession,
  userId: string,
): Promise<AdminUser> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/users/${encodeURIComponent(userId)}/unblock-bids`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminUser;
}

export async function getAdminEvents(session: AuthSession, limit = 50): Promise<AdminEvent[]> {
  const response = await apiFetch(`${API_BASE_URL}/admin/events?limit=${limit}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminEvent[];
}

export async function getAdminVersionHistory(
  session: AuthSession,
  limit = 100,
): Promise<AdminVersionHistoryItem[]> {
  const response = await apiFetch(`${API_BASE_URL}/admin/version-history?limit=${limit}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminVersionHistoryItem[];
}

export async function getAdminSystemAlarms(
  session: AuthSession,
  limit = 100,
): Promise<AdminSystemAlarm[]> {
  const response = await apiFetch(`${API_BASE_URL}/admin/support/alarms?limit=${limit}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminSystemAlarm[];
}

export async function getAdminAlarmGeofenceDiagnostic(
  session: AuthSession,
  alarmId: string,
): Promise<AdminGeofenceDiagnostic> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/support/alarms/${encodeURIComponent(alarmId)}/geofence-diagnostic`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminGeofenceDiagnostic;
}

export async function getAdminNodes(session: AuthSession, limit = 100): Promise<AdminNode[]> {
  const response = await apiFetch(`${API_BASE_URL}/admin/nodes?limit=${limit}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminNode[];
}
