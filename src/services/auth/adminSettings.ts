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
  is_guest: boolean;
  blockchain_on: boolean;
  validate_delivery_location: boolean;
  frontend_url: string;
  timezone: string;
}

export interface AdminGlobalSettingsUpdate {
  is_doble_opt_in?: boolean;
  is_transition_emails?: boolean;
  is_guest?: boolean;
  blockchain_on?: boolean;
  validate_delivery_location?: boolean;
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

export type MenuOptionKey =
  | 'single_package'
  | 'multi_package'
  | 'cargo_single'
  | 'cargo_multiple';
export type MenuRoleKey = 'remitente' | 'transportista' | 'receptor';
export type MenuAccountKey = 'freemium' | 'premium';
export type MenuUsageKey = 'personal' | 'empresarial';

export type MenuUsageSettings = Record<MenuUsageKey, boolean>;
export type MenuAccountSettings = Record<MenuAccountKey, MenuUsageSettings>;
export type MenuRoleSettings = Record<MenuRoleKey, MenuAccountSettings>;
export type AdminMenuSettings = Record<MenuOptionKey, MenuRoleSettings>;

export interface AdminMenuOptions {
  single_package: boolean;
  multi_package: boolean;
  cargo_single: boolean;
  cargo_multiple: boolean;
}

export interface AdminSystemSettings {
  email: AdminEmailSettings;
  global_variables: AdminGlobalSettings;
  database: AdminDatabaseSettings;
  menu: AdminMenuSettings;
  updated_at: string | null;
  updated_by: string | null;
}

export const MENU_OPTION_KEYS: MenuOptionKey[] = [
  'single_package',
  'multi_package',
  'cargo_single',
  'cargo_multiple',
];
export const MENU_ROLE_KEYS: MenuRoleKey[] = ['remitente', 'transportista', 'receptor'];
export const MENU_ACCOUNT_KEYS: MenuAccountKey[] = ['freemium', 'premium'];
export const MENU_USAGE_KEYS: MenuUsageKey[] = ['personal', 'empresarial'];

export interface AdminDatabaseTestResult {
  ok: boolean;
  message: string;
}

/** Configuración inicial equivalente a la visibilidad histórica del menú. */
export function defaultMenuSettings(): AdminMenuSettings {
  const settings = {} as AdminMenuSettings;
  for (const option of MENU_OPTION_KEYS) {
    settings[option] = {} as MenuRoleSettings;
    for (const role of MENU_ROLE_KEYS) {
      settings[option][role] = {} as MenuAccountSettings;
      for (const account of MENU_ACCOUNT_KEYS) {
        settings[option][role][account] = {} as MenuUsageSettings;
        for (const usage of MENU_USAGE_KEYS) {
          let enabled = true;
          if (option === 'multi_package') {
            enabled = account === 'premium' || usage === 'empresarial';
          } else if (option === 'cargo_single' || option === 'cargo_multiple') {
            enabled = usage === 'empresarial';
          }
          settings[option][role][account][usage] = enabled;
        }
      }
    }
  }
  return settings;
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

export async function updateAdminMenuSettings(
  session: AuthSession,
  input: AdminMenuSettings,
): Promise<AdminMenuSettings> {
  const response = await apiFetch(`${API_BASE_URL}/admin/settings/menu`, {
    method: 'PUT',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminMenuSettings;
}

export async function getAdminMenuOptions(session: AuthSession): Promise<AdminMenuOptions> {
  const response = await apiFetch(`${API_BASE_URL}/menu/options`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminMenuOptions;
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
