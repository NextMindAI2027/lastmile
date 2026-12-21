import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface AdminChargeSettlementItem {
  id: string;
  tariff_id: string;
  tariff_name: string;
  tariff_type: string;
  tariff_value: string;
  applied_amount: string;
  currency: string;
}

export interface AdminChargeSettlement {
  id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  user_email?: string | null;
  charge_kind: string;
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
  items: AdminChargeSettlementItem[];
}

export interface AdminChargeShipmentSummary {
  shipment_id: string;
  code: string;
  status: string;
  origin: string;
  destination: string;
  description: string;
  freight_amount: string | null;
  freight_currency: string;
  sender_name: string;
  sender_email?: string | null;
  recipient_name?: string | null;
  recipient_email?: string | null;
  carrier_name?: string | null;
  carrier_email?: string | null;
  settlement_count: number;
  total_charged: string;
  currency: string;
  last_settled_at: string;
  created_at: string;
}

export interface AdminChargeShipmentDetail extends AdminChargeShipmentSummary {
  accepted_value?: string | null;
  payment_timing?: string | null;
  payment_method?: string | null;
  payment_provider?: string | null;
  pickup_at?: string | null;
  delivered_at?: string | null;
  suggested_delivery_at?: string | null;
  settlements: AdminChargeSettlement[];
}

export interface AccountStatementSendResult {
  sent: boolean;
  settlement_id: string;
  shipment_id: string;
  shipment_code: string;
  recipient: string;
  actor_name: string;
  statement_number: string;
  amount: string;
  currency: string;
  sent_at: string;
  message_id?: string | null;
}

export async function getAdminChargeShipments(
  session: AuthSession,
  query = '',
  limit = 100,
): Promise<AdminChargeShipmentSummary[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('query', query.trim());
  params.set('limit', String(limit));
  const response = await apiFetch(`${API_BASE_URL}/admin/commissions/shipments?${params.toString()}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminChargeShipmentSummary[];
}

export async function getAdminChargeShipmentDetail(
  session: AuthSession,
  shipmentId: string,
): Promise<AdminChargeShipmentDetail> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/shipments/${encodeURIComponent(shipmentId)}`,
    { headers: { Authorization: `Bearer ${session.access_token}` } },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AdminChargeShipmentDetail;
}

export async function sendAdminAccountStatement(
  session: AuthSession,
  settlementId: string,
): Promise<AccountStatementSendResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/admin/commissions/settlements/${encodeURIComponent(settlementId)}/account-statement`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as AccountStatementSendResult;
}
