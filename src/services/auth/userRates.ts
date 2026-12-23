import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export type UserRateCategory = 'comision' | 'vas' | 'suscripcion' | 'publicidad';
export type UserRateChargeType = 'fijo' | 'porcentaje' | 'mensual' | 'por_envio';
export type UserRateSource = 'assigned' | 'default';

export interface UserRateItem {
  id: string;
  category: UserRateCategory;
  name: string;
  value: number;
  type: UserRateChargeType;
  desc: string;
  active: boolean;
  free_limit: number;
  source: UserRateSource;
}

export interface UserRatesResponse {
  configured: boolean;
  usage: 'empresarial' | 'personal';
  account: 'freemium' | 'premium';
  currency: 'USD' | 'COP';
  trm: number;
  trm_source: 'auto' | 'manual' | 'error';
  trm_last_update: string | null;
  items: UserRateItem[];
}

export async function getMyRates(session: AuthSession): Promise<UserRatesResponse> {
  const response = await apiFetch(`${API_BASE_URL}/account/rates`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as UserRatesResponse;
}
