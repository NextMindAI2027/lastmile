import { useState } from 'react';
import type {
  AccountStatementSendResult,
  AdminChargeSettlement,
  AdminChargeSettlementItem,
  AdminChargeShipmentDetail,
  AdminChargeShipmentSummary,
  AuthSession,
} from '../../../services/auth';
import { paneladminService } from '../services/paneladmin.service';
import {
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  roleLabel,
} from '../utils/paneladmin.helpers';
import { AdminEmptyRow, AdminStatusPill } from './AdminTableParts';
import PanelAdminIcon from './PanelAdminIcon';

type ToastType = 'success' | 'error' | 'info';

type Props = {
  session: AuthSession;
  shipments: AdminChargeShipmentSummary[];
  query: string;
  loading: boolean;
  error: string | null;
  detail: AdminChargeShipmentDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
  onSelectShipment: (shipmentId: string) => void;
  onNotify: (message: string, type?: ToastType) => void;
};

const PAYMENT_TIMING_LABELS: Record<string, string> = {
  contra_entrega: 'Contra entrega',
  pago_recogida: 'Pago en recogida',
  por_demanda: 'Por demanda',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
};

const EVENT_LABELS: Record<string, string> = {
  pickup: 'Recogida',
  delivery: 'Entrega',
  vas: 'Uso VAS',
};

const VAS_SERVICE_LABELS: Record<string, string> = {
  tracking: 'Tracking del envío',
  documents: 'Gestión de documentos adjuntos',
  evidence: 'Evidencia de envío',
};

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  active: 'Activa',
  suspended: 'Suspendida',
  closed: 'Cerrada',
};

const TARIFF_TYPE_LABELS: Record<string, string> = {
  fijo: 'Fijo',
  porcentaje: 'Porcentaje',
  por_envio: 'Por envío',
  mensual: 'Mensual',
};

function chargeConcept(settlement: AdminChargeSettlement): string {
  if (settlement.charge_kind === 'vas') {
    return `VAS · ${VAS_SERVICE_LABELS[settlement.vas_service || ''] || 'Servicio adicional'}`;
  }
  return `Comisión de flete · ${EVENT_LABELS[settlement.event] || settlement.event}`;
}

function tariffValueLabel(item: AdminChargeSettlementItem): string {
  if (item.tariff_type === 'porcentaje') return `${Number(item.tariff_value).toLocaleString('es-CO')}%`;
  return formatMoney(item.tariff_value, 'USD');
}

export default function AdminChargesView({
  session,
  shipments,
  query,
  loading,
  error,
  detail,
  detailLoading,
  detailError,
  onQueryChange,
  onRefresh,
  onSelectShipment,
  onNotify,
}: Props) {
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentStatements, setSentStatements] = useState<Record<string, AccountStatementSendResult>>({});

  const handleSendStatement = async (settlement: AdminChargeSettlement) => {
    if (!settlement.user_email) {
      onNotify('El actor del cobro no tiene correo electrónico registrado', 'error');
      return;
    }
    const action = sentStatements[settlement.id] ? 'Reenviar' : 'Generar y enviar';
    if (!window.confirm(`${action} la cuenta de cobro a ${settlement.user_name} <${settlement.user_email}>?`)) {
      return;
    }
    setSendingId(settlement.id);
    try {
      const result = await paneladminService.sendAccountStatement(session, settlement.id);
      setSentStatements(previous => ({ ...previous, [settlement.id]: result }));
      onNotify(
        `Cuenta de cobro ${result.statement_number} enviada a ${result.recipient}`,
        'success',
      );
    } catch (cause) {
      onNotify(
        errorMessage(cause, 'No fue posible generar la cuenta de cobro'),
        'error',
      );
    } finally {
      setSendingId(null);
    }
  };

  const subtitle = loading
    ? 'Cargando cobros liquidados...'
    : error
      ? 'Error al cargar los cobros'
      : `${formatNumber(shipments.length)} envíos con cobros liquidados`;

  return (
    <div className="admin-charges">
      <div className="glass-card admin-charges-master">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">💳</span>
              <span>Maestro de envíos con cobros</span>
            </div>
            <div className="card-subtitle">{subtitle}</div>
          </div>
          <div className="admin-toolbar">
            <input
              className="admin-search"
              type="search"
              value={query}
              onChange={event => onQueryChange(event.target.value)}
              placeholder="Buscar por código, ruta, actor o estado..."
              aria-label="Buscar envíos con cobros"
            />
            <button className="btn btn-ghost" type="button" onClick={onRefresh}>
              <PanelAdminIcon name="refresh" />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        <div className="admin-table-wrapper">
          <table className="admin-table admin-charges-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Estado</th>
                <th>Ruta</th>
                <th>Remitente</th>
                <th>Transportador</th>
                <th>Receptor</th>
                <th>Cobros</th>
                <th>Total liquidado</th>
                <th>Última liquidación</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <AdminEmptyRow colSpan={10}>{error}</AdminEmptyRow>
              ) : loading && !shipments.length ? (
                <AdminEmptyRow colSpan={10}>Cargando cobros liquidados...</AdminEmptyRow>
              ) : !shipments.length ? (
                <AdminEmptyRow colSpan={10}>
                  {query.trim()
                    ? 'No hay envíos con cobros que coincidan con la búsqueda'
                    : 'Aún no hay cobros liquidados por envío'}
                </AdminEmptyRow>
              ) : shipments.map(shipment => {
                const selected = detail?.shipment_id === shipment.shipment_id;
                return (
                  <tr
                    key={shipment.shipment_id}
                    className={selected ? 'is-selected' : undefined}
                    onClick={() => onSelectShipment(shipment.shipment_id)}
                  >
                    <td>
                      <button
                        className="admin-code-link"
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          onSelectShipment(shipment.shipment_id);
                        }}
                      >
                        <span className="admin-strong">{shipment.code}</span>
                      </button>
                    </td>
                    <td><AdminStatusPill status={shipment.status} /></td>
                    <td className="admin-muted" title={`${shipment.origin} → ${shipment.destination}`}>
                      <span className="admin-ellipsis">{shipment.origin} → {shipment.destination}</span>
                    </td>
                    <td className="admin-muted">{shipment.sender_name}</td>
                    <td className="admin-muted">{shipment.carrier_name || 'Sin asignar'}</td>
                    <td className="admin-muted">{shipment.recipient_name || '—'}</td>
                    <td><span className="admin-pill neutral">{formatNumber(shipment.settlement_count)}</span></td>
                    <td className="admin-strong">{formatMoney(shipment.total_charged, shipment.currency)}</td>
                    <td className="admin-muted">{formatDateTime(shipment.last_settled_at)}</td>
                    <td>
                      <button
                        className={`admin-charge-select-btn${selected ? ' is-active' : ''}`}
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          onSelectShipment(shipment.shipment_id);
                        }}
                      >
                        {selected ? 'Seleccionado' : 'Ver detalle'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass-card admin-charges-detail">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">📋</span>
              <span>Detalle de cobros del envío</span>
            </div>
            <div className="card-subtitle">
              {detail
                ? `${detail.code} · ${formatNumber(detail.settlement_count)} cobro(s) liquidado(s)`
                : 'Selecciona un envío del maestro para consultar sus cobros'}
            </div>
          </div>
        </div>

        {detailError ? (
          <div className="admin-charges-state admin-charges-state-error">{detailError}</div>
        ) : detailLoading ? (
          <div className="admin-charges-state">Cargando detalle del envío...</div>
        ) : !detail ? (
          <div className="admin-charges-state">
            Selecciona un envío del maestro para ver la información y todos los cobros realizados.
          </div>
        ) : (
          <div className="admin-charges-detail-body">
            <div className="admin-charges-shipment-card">
              <div className="admin-charges-shipment-head">
                <div>
                  <span className="admin-charges-eyebrow">Información del envío</span>
                  <h3>{detail.code}</h3>
                  <p>{detail.description || 'Sin descripción'}</p>
                </div>
                <AdminStatusPill status={detail.status} />
              </div>
              <div className="admin-charges-info-grid">
                <div><span>Origen</span><strong>{detail.origin}</strong></div>
                <div><span>Destino</span><strong>{detail.destination}</strong></div>
                <div><span>Valor del flete</span><strong>{formatMoney(detail.freight_amount, detail.freight_currency)}</strong></div>
                <div><span>Valor aceptado</span><strong>{formatMoney(detail.accepted_value, detail.freight_currency)}</strong></div>
                <div><span>Remitente</span><strong>{detail.sender_name}</strong></div>
                <div><span>Transportador</span><strong>{detail.carrier_name || 'Sin asignar'}</strong></div>
                <div><span>Receptor</span><strong>{detail.recipient_name || '—'}</strong></div>
                <div><span>Momento de pago</span><strong>{PAYMENT_TIMING_LABELS[detail.payment_timing || ''] || detail.payment_timing || 'No registrado'}</strong></div>
                <div><span>Método de pago</span><strong>{PAYMENT_METHOD_LABELS[detail.payment_method || ''] || detail.payment_method || 'No registrado'}</strong></div>
                <div><span>Recogida</span><strong>{formatDateTime(detail.pickup_at)}</strong></div>
                <div><span>Entrega</span><strong>{formatDateTime(detail.delivered_at)}</strong></div>
                <div><span>Creado</span><strong>{formatDate(detail.created_at)}</strong></div>
              </div>
              <div className="admin-charges-total-strip">
                <span>Cobros realizados: <strong>{formatNumber(detail.settlement_count)}</strong></span>
                <span>Total liquidado: <strong>{formatMoney(detail.total_charged, detail.currency)}</strong></span>
                <span>Última liquidación: <strong>{formatDateTime(detail.last_settled_at)}</strong></span>
              </div>
            </div>

            <div className="admin-table-wrapper admin-charges-detail-table-wrap">
              <table className="admin-table admin-charges-detail-table">
                <thead>
                  <tr>
                    <th>Actor del cobro</th>
                    <th>Concepto</th>
                    <th>Tarifas aplicadas</th>
                    <th>Monto</th>
                    <th>Cuenta</th>
                    <th>Liquidado</th>
                    <th>Cuenta de cobro</th>
                  </tr>
                </thead>
                <tbody>
                  {!detail.settlements.length ? (
                    <AdminEmptyRow colSpan={7}>Este envío no registra cobros liquidados</AdminEmptyRow>
                  ) : detail.settlements.map(settlement => {
                    const sent = sentStatements[settlement.id];
                    const isSending = sendingId === settlement.id;
                    return (
                      <tr key={settlement.id}>
                        <td>
                          <div className="admin-charge-actor">
                            <strong>{settlement.user_name}</strong>
                            <span>
                              {roleLabel(settlement.user_role)}
                              {settlement.user_email ? ` · ${settlement.user_email}` : ' · Sin correo'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-charge-concept">
                            <strong>{chargeConcept(settlement)}</strong>
                            <span>
                              {EVENT_LABELS[settlement.event] || settlement.event}
                              {' · '}
                              {PAYMENT_TIMING_LABELS[settlement.payment_timing] || settlement.payment_timing}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-charge-tariffs">
                            {settlement.items.length ? settlement.items.map(item => (
                              <div key={item.id}>
                                <strong>{item.tariff_name}</strong>
                                <span>
                                  {TARIFF_TYPE_LABELS[item.tariff_type] || item.tariff_type}
                                  {' · '}
                                  {tariffValueLabel(item)}
                                  {' → '}
                                  {formatMoney(item.applied_amount, item.currency)}
                                </span>
                              </div>
                            )) : <span className="admin-muted">Sin detalle de tarifa</span>}
                          </div>
                        </td>
                        <td className="admin-strong admin-charge-amount">
                          {formatMoney(settlement.total_amount, settlement.currency)}
                        </td>
                        <td>
                          <span className={`admin-pill ${settlement.account_status === 'active' ? 'transito' : 'cancelada'}`}>
                            {ACCOUNT_STATUS_LABELS[settlement.account_status] || settlement.account_status}
                          </span>
                        </td>
                        <td className="admin-muted">{formatDateTime(settlement.settled_at)}</td>
                        <td>
                          <div className="admin-charge-statement-action">
                            <button
                              type="button"
                              className="admin-charge-send-btn"
                              disabled={isSending || !settlement.user_email}
                              title={!settlement.user_email ? 'El actor no tiene correo registrado' : `Enviar cuenta de cobro a ${settlement.user_email}`}
                              onClick={() => void handleSendStatement(settlement)}
                            >
                              {isSending
                                ? 'Enviando...'
                                : sent
                                  ? 'Reenviar cuenta de cobro'
                                  : 'Generar cuenta de cobro'}
                            </button>
                            {sent && (
                              <small className="admin-charge-sent-note">
                                Enviada a {sent.recipient} · {sent.statement_number}
                              </small>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
