import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface AdminEmailSettings {
  enabled: boolean;
  is_transition_emails: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  smtp_use_starttls: boolean;
  smtp_use_ssl: boolean;
  smtp_timeout_seconds: number;
  from_address: string;
  from_name: string;
  smtp_password_configured: boolean;
}

export interface AdminEmailSettingsUpdate {
  enabled?: boolean;
  is_transition_emails?: boolean;
  smtp_host?: string;
  smtp_port?: number;
  smtp_username?: string;
  smtp_password?: string;
  clear_password?: boolean;
  smtp_use_starttls?: boolean;
  smtp_use_ssl?: boolean;
  smtp_timeout_seconds?: number;
  from_address?: string;
  from_name?: string;
}

export interface AdminGlobalSettings {
  is_doble_opt_in: boolean;
  is_transition_emails: boolean;
  blockchain_on: boolean;
  frontend_url: string;
  timezone: string;
}

export interface AdminGlobalSettingsUpdate {
  is_doble_opt_in?: boolean;
  is_transition_emails?: boolean;
  blockchain_on?: boolean;
  frontend_url?: string;
  timezone?: string;
}

export type AdminDatabaseSslMode = 'disable' | 'prefer' | 'require' | 'verify-ca' | 'verify-full';

export interface AdminDatabaseSettings {
  host: string;
  port: number;
  database: string;
  username: string;
  ssl_mode: AdminDatabaseSslMode;
  password_configured: boolean;
  database_url: string;
}

export interface AdminDatabaseSettingsUpdate {
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  clear_password?: boolean;
  ssl_mode?: AdminDatabaseSslMode;
}

export interface AdminSystemSettings {
  email: AdminEmailSettings;
  global_variables: AdminGlobalSettings;
  database: AdminDatabaseSettings;
  updated_at: string | null;
  updated_by: string | null;
}

export interface AdminDatabaseTestResult {
  ok: boolean;
  message: string;
}

function authHeaders(session: AuthSession): Record<string, string> {
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function getAdminSettings(session: AuthSession): Promise<AdminSystemSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminSystemSettings;
}

export async function updateAdminEmailSettings(
  session: AuthSession,
  input: AdminEmailSettingsUpdate,
): Promise<AdminEmailSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings/email`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminEmailSettings;
}

export async function updateAdminGlobalSettings(
  session: AuthSession,
  input: AdminGlobalSettingsUpdate,
): Promise<AdminGlobalSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings/global`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminGlobalSettings;
}

export async function updateAdminDatabaseSettings(
  session: AuthSession,
  input: AdminDatabaseSettingsUpdate,
): Promise<AdminDatabaseSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings/database`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminDatabaseSettings;
}

export async function testAdminDatabaseConnection(
  session: AuthSession,
  input: AdminDatabaseSettingsUpdate,
): Promise<AdminDatabaseTestResult> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings/database/test`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminDatabaseTestResult;
}
