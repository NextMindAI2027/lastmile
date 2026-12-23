import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export type SupportScope = 'process' | 'outside';
export type SupportStatus = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
export type SupportPriority = 'baja' | 'media' | 'alta' | 'critica';
export type SupportEmailStatus = 'pending' | 'sent' | 'partial' | 'failed';

export interface SupportUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface SupportInvolvedPerson {
  name: string;
  email?: string | null;
  role?: string | null;
}

export interface SupportComment {
  id: string;
  author_name: string;
  author_role: string;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface SupportHistoryEvent {
  id: string;
  event_type: string;
  actor_name: string;
  from_value: string;
  to_value: string;
  detail: string;
  created_at: string;
}

export interface SupportTicketSummary {
  id: string;
  code: string;
  scope: SupportScope;
  process_node: string | null;
  process_node_label: string;
  description: string;
  incident_date: string;
  status: SupportStatus;
  priority: SupportPriority;
  requester: SupportUser;
  assigned_to: SupportUser | null;
  involved_people_count: number;
  comment_count: number;
  email_status: SupportEmailStatus;
  email_error: string;
  requester_notified_at: string | null;
  admin_notified_at: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface SupportTicketDetail extends SupportTicketSummary {
  involved_people: SupportInvolvedPerson[];
  comments: SupportComment[];
  history: SupportHistoryEvent[];
}

export interface SupportTicketCreateInput {
  scope: SupportScope;
  process_node?: string | null;
  description: string;
  incident_date: string;
  involved_people: SupportInvolvedPerson[];
}

export interface SupportTicketUpdateInput {
  status?: SupportStatus;
  priority?: SupportPriority;
  assigned_to_id?: string | null;
}

export interface SupportTicketCommentInput {
  body: string;
  is_internal?: boolean;
}

export interface SupportSettings {
  support_email: string;
  updated_at: string | null;
  updated_by: string | null;
}

export interface SupportTicketSolutionInput {
  solution: string;
  close_ticket?: boolean;
}

export interface SupportTicketSolutionResult {
  ticket: SupportTicketDetail;
  email_sent: boolean;
  email_error: string;
}

export interface SupportTicketListParams {
  status?: SupportStatus | '';
  scope?: SupportScope | '';
  query?: string;
}

function authHeaders(session: AuthSession): Record<string, string> {
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function createSupportTicket(
  session: AuthSession,
  input: SupportTicketCreateInput,
): Promise<SupportTicketDetail> {
  const response = await apiFetch(`${API_BASE_URL}/support/tickets`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketDetail;
}

export async function getSupportTickets(
  session: AuthSession,
  params: SupportTicketListParams = {},
): Promise<SupportTicketSummary[]> {
  const search = new URLSearchParams();
  if (params.status) search.set('status', params.status);
  if (params.scope) search.set('scope', params.scope);
  if (params.query && params.query.trim()) search.set('query', params.query.trim());
  const query = search.toString() ? `?${search.toString()}` : '';
  const response = await apiFetch(`${API_BASE_URL}/support/tickets${query}`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketSummary[];
}

export async function getSupportTicket(
  session: AuthSession,
  ticketId: string,
): Promise<SupportTicketDetail> {
  const response = await apiFetch(
    `${API_BASE_URL}/support/tickets/${encodeURIComponent(ticketId)}`,
    { headers: authHeaders(session) },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketDetail;
}

export async function updateSupportTicket(
  session: AuthSession,
  ticketId: string,
  input: SupportTicketUpdateInput,
): Promise<SupportTicketDetail> {
  const response = await apiFetch(
    `${API_BASE_URL}/support/tickets/${encodeURIComponent(ticketId)}`,
    {
      method: 'PATCH',
      headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketDetail;
}

export async function addSupportTicketComment(
  session: AuthSession,
  ticketId: string,
  input: SupportTicketCommentInput,
): Promise<SupportTicketDetail> {
  const response = await apiFetch(
    `${API_BASE_URL}/support/tickets/${encodeURIComponent(ticketId)}/comments`,
    {
      method: 'POST',
      headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketDetail;
}

export async function getSupportSettings(session: AuthSession): Promise<SupportSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/support/settings`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportSettings;
}

export async function updateSupportSettings(
  session: AuthSession,
  supportEmail: string,
): Promise<SupportSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/support/settings`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify({ support_email: supportEmail }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportSettings;
}

export async function sendSupportTicketSolution(
  session: AuthSession,
  ticketId: string,
  input: SupportTicketSolutionInput,
): Promise<SupportTicketSolutionResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/support/tickets/${encodeURIComponent(ticketId)}/solution`,
    {
      method: 'POST',
      headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as SupportTicketSolutionResult;
}
