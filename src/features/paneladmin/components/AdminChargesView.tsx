import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react';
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
  selectedShipmentId: string | null;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
  onSelectShipment: (shipmentId: string) => void;
  onCollapseShipment: () => void;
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

type ChargeSortKey =
  | 'code'
  | 'sender_name'
  | 'carrier_name'
  | 'recipient_name'
  | 'settlement_count'
  | 'total_charged'
  | 'last_settled_at';

type SortDirection = 'asc' | 'desc';

type ChargeViewMode = 'list' | 'grid';

const NUMERIC_SORT_KEYS: ChargeSortKey[] = [
  'settlement_count',
  'total_charged',
  'last_settled_at',
];

type ChargeUserGroup = {
  key: string;
  email: string;
  userId: string | null;
  names: string[];
  roles: string[];
  shipments: AdminChargeShipmentSummary[];
  totalCharged: number;
  chargeCount: number;
  currency: string;
};

type ChargeDisplayEntry =
  | { type: 'group'; group: ChargeUserGroup }
  | { type: 'shipment'; shipment: AdminChargeShipmentSummary; groupKey: string | null };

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

function vasConceptLabel(settlement: AdminChargeSettlement): string {
  return (
    settlement.vas_detail?.service_label ||
    settlement.items[0]?.tariff_name ||
    VAS_SERVICE_LABELS[settlement.vas_service || ''] ||
    'Servicio adicional'
  );
}

function vasTariffLabel(settlement: AdminChargeSettlement): string {
  const detail = settlement.vas_detail;
  if (!detail) return '—';
  if (detail.tariff_type === 'porcentaje') {
    return `${Number(detail.tariff_value).toLocaleString('es-CO')}%`;
  }
  return formatMoney(detail.tariff_value, 'USD');
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <td>
      <div className="admin-charges-info-cell">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </td>
  );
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
  selectedShipmentId,
  onQueryChange,
  onRefresh,
  onSelectShipment,
  onCollapseShipment,
  onNotify,
}: Props) {
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentStatements, setSentStatements] = useState<Record<string, AccountStatementSendResult>>({});
  const [vasDetailTarget, setVasDetailTarget] = useState<AdminChargeSettlement | null>(null);
  const [sortKey, setSortKey] = useState<ChargeSortKey>('last_settled_at');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [groupByUser, setGroupByUser] = useState(false);
  const [viewMode, setViewMode] = useState<ChargeViewMode>('list');
  const [expandedUserGroupKey, setExpandedUserGroupKey] = useState<string | null>(null);
  const [expandedOccurrenceKey, setExpandedOccurrenceKey] = useState<string | null>(null);
  const [statementSendingUserId, setStatementSendingUserId] = useState<string | null>(null);

  const handleSendUserStatement = async (userId: string, email: string) => {
    if (statementSendingUserId) return;
    if (!window.confirm(`¿Generar y enviar la cuenta de cobro a ${email}?`)) return;
    setStatementSendingUserId(userId);
    try {
      const result = await paneladminService.sendUserAccountStatement(session, userId);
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
      setStatementSendingUserId(null);
    }
  };

  const handleSort = (key: ChargeSortKey) => {
    if (sortKey === key) {
      setSortDir(current => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(NUMERIC_SORT_KEYS.includes(key) ? 'desc' : 'asc');
  };

  const sortedShipments = useMemo(() => {
    const direction = sortDir === 'asc' ? 1 : -1;
    return [...shipments].sort((left, right) => {
      let comparison = 0;
      if (sortKey === 'settlement_count') {
        comparison = Number(left.settlement_count || 0) - Number(right.settlement_count || 0);
      } else if (sortKey === 'total_charged') {
        comparison = Number(left.total_charged || 0) - Number(right.total_charged || 0);
      } else if (sortKey === 'last_settled_at') {
        const leftTime = left.last_settled_at ? new Date(left.last_settled_at).getTime() : 0;
        const rightTime = right.last_settled_at ? new Date(right.last_settled_at).getTime() : 0;
        comparison = (Number.isFinite(leftTime) ? leftTime : 0) - (Number.isFinite(rightTime) ? rightTime : 0);
      } else {
        comparison = String(left[sortKey] || '').localeCompare(String(right[sortKey] || ''), 'es', {
          sensitivity: 'base',
        });
      }
      if (comparison === 0) {
        comparison = left.code.localeCompare(right.code, 'es', { sensitivity: 'base' });
      }
      return comparison * direction;
    });
  }, [shipments, sortDir, sortKey]);

  const groupedShipments = useMemo<ChargeUserGroup[]>(() => {
    const groups = new Map<string, ChargeUserGroup>();
    for (const shipment of sortedShipments) {
      const actors = (shipment.charged_users ?? [])
        .map(actor => ({
          userId: actor.user_id || '',
          email: (actor.user_email || '').trim(),
          name: (actor.user_name || '').trim(),
          role: (actor.user_role || '').trim(),
          totalCharged: Number(actor.total_charged || 0),
          chargeCount: Number(actor.settlement_count || 0),
          currency: actor.currency || shipment.currency || 'COP',
        }))
        .filter(actor => Boolean(actor.email));
      if (!actors.length) {
        const fallback = [
          { userId: '', email: (shipment.sender_email || '').trim(), name: shipment.sender_name, role: 'remitente' },
          { userId: '', email: (shipment.carrier_email || '').trim(), name: shipment.carrier_name || '', role: 'transportista' },
          { userId: '', email: (shipment.recipient_email || '').trim(), name: shipment.recipient_name || '', role: 'receptor' },
        ]
          .filter(actor => Boolean(actor.email))
          .map(actor => ({
            ...actor,
            totalCharged: Number(shipment.total_charged || 0),
            chargeCount: Number(shipment.settlement_count || 0),
            currency: shipment.currency || 'COP',
          }));
        actors.push(...fallback);
      }
      const seenEmails = new Set<string>();
      for (const actor of actors) {
        const key = actor.email.toLocaleLowerCase('es');
        if (seenEmails.has(key)) continue;
        seenEmails.add(key);
        let group = groups.get(key);
        if (!group) {
          group = {
            key,
            email: actor.email,
            userId: actor.userId || null,
            names: [],
            roles: [],
            shipments: [],
            totalCharged: 0,
            chargeCount: 0,
            currency: actor.currency || shipment.currency || 'COP',
          };
          groups.set(key, group);
        }
        if (!group.userId && actor.userId) group.userId = actor.userId;
        if (actor.name && !group.names.includes(actor.name)) group.names.push(actor.name);
        if (actor.role && !group.roles.includes(actor.role)) group.roles.push(actor.role);
        group.shipments.push(shipment);
        group.totalCharged += Number.isFinite(actor.totalCharged) ? actor.totalCharged : 0;
        group.chargeCount += Number.isFinite(actor.chargeCount) ? actor.chargeCount : 0;
      }
    }
    return Array.from(groups.values()).sort((left, right) =>
      left.email.localeCompare(right.email, 'es', { sensitivity: 'base' }),
    );
  }, [sortedShipments]);

  const groupedTotals = useMemo(() => {
    const shipmentIds = new Set<string>();
    let totalCharged = 0;
    let chargeCount = 0;
    for (const group of groupedShipments) {
      totalCharged += Number.isFinite(group.totalCharged) ? group.totalCharged : 0;
      chargeCount += Number.isFinite(group.chargeCount) ? group.chargeCount : 0;
      for (const shipment of group.shipments) shipmentIds.add(shipment.shipment_id);
    }
    return {
      users: groupedShipments.length,
      shipments: shipmentIds.size,
      chargeCount,
      totalCharged,
      currency: groupedShipments[0]?.currency || shipments[0]?.currency || 'COP',
    };
  }, [groupedShipments, shipments]);

  const displayEntries = useMemo<ChargeDisplayEntry[]>(() => {
    if (!groupByUser) {
      return sortedShipments.map(shipment => ({ type: 'shipment', shipment, groupKey: null }));
    }
    const entries: ChargeDisplayEntry[] = [];
    for (const group of groupedShipments) {
      entries.push({ type: 'group', group });
      if (expandedUserGroupKey === group.key) {
        for (const shipment of group.shipments) {
          entries.push({ type: 'shipment', shipment, groupKey: group.key });
        }
      }
    }
    return entries;
  }, [expandedUserGroupKey, groupByUser, groupedShipments, sortedShipments]);

  useEffect(() => {
    if (!selectedShipmentId) setExpandedOccurrenceKey(null);
  }, [selectedShipmentId]);

  const handleToggleViewMode = () => {
    setViewMode(current => (current === 'list' ? 'grid' : 'list'));
  };

  const handleToggleGrouping = () => {
    if (selectedShipmentId) onCollapseShipment();
    setExpandedOccurrenceKey(null);
    setExpandedUserGroupKey(null);
    setGroupByUser(current => !current);
  };

  const handleToggleUserGroup = (groupKey: string) => {
    const nextGroupKey = expandedUserGroupKey === groupKey ? null : groupKey;
    if (
      selectedShipmentId &&
      (!nextGroupKey || !expandedOccurrenceKey?.startsWith(`${nextGroupKey}:`))
    ) {
      onCollapseShipment();
      setExpandedOccurrenceKey(null);
    }
    setExpandedUserGroupKey(nextGroupKey);
  };

  const sortHeader = (key: ChargeSortKey, label: string) => {
    const active = sortKey === key;
    const arrow = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';
    return (
      <button
        type="button"
        className={`admin-sort-btn${active ? ' is-active' : ''}`}
        title={`Ordenar por ${label}`}
        aria-label={`Ordenar por ${label}`}
        onClick={() => handleSort(key)}
      >
        <span>{label}</span>
        <span className="admin-sort-arrow" aria-hidden="true">{arrow}</span>
      </button>
    );
  };

  useEffect(() => {
    if (!vasDetailTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVasDetailTarget(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [vasDetailTarget]);

  const handleToggleShipment = (shipmentId: string, occurrenceKey: string) => {
    if (selectedShipmentId === shipmentId && expandedOccurrenceKey === occurrenceKey) {
      onCollapseShipment();
      setExpandedOccurrenceKey(null);
      return;
    }
    setExpandedOccurrenceKey(occurrenceKey);
    onSelectShipment(shipmentId);
  };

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

  const renderInlineDetail = (shipment: AdminChargeShipmentSummary) => {
    const detailMatches = detail?.shipment_id === shipment.shipment_id;
    const showLoading = detailLoading || (!detailError && !detailMatches);
    const shipmentInfo = detailMatches && detail
      ? [
          { label: 'Origen', value: detail.origin },
          { label: 'Destino', value: detail.destination },
          {
            label: 'Valor del flete',
            value: formatMoney(detail.freight_amount, detail.freight_currency),
          },
          {
            label: 'Valor aceptado',
            value: formatMoney(detail.accepted_value, detail.freight_currency),
          },
          { label: 'Remitente', value: detail.sender_name },
          { label: 'Transportador', value: detail.carrier_name || 'Sin asignar' },
          { label: 'Receptor', value: detail.recipient_name || '—' },
          {
            label: 'Momento de pago',
            value: PAYMENT_TIMING_LABELS[detail.payment_timing || ''] || detail.payment_timing || 'No registrado',
          },
          {
            label: 'Método de pago',
            value: PAYMENT_METHOD_LABELS[detail.payment_method || ''] || detail.payment_method || 'No registrado',
          },
          { label: 'Recogida', value: formatDateTime(detail.pickup_at) },
          { label: 'Entrega', value: formatDateTime(detail.delivered_at) },
          { label: 'Creado', value: formatDate(detail.created_at) },
        ]
      : [];
    const renderActorCell = (settlement: AdminChargeSettlement) => (
      <div className="admin-charge-actor">
        <strong>{settlement.user_name}</strong>
        <span>
          {roleLabel(settlement.user_role)}
          {settlement.user_email ? ` · ${settlement.user_email}` : ' · Sin correo'}
        </span>
      </div>
    );
    const renderConceptCell = (settlement: AdminChargeSettlement) => (
      <div className="admin-charge-concept">
        <strong>{chargeConcept(settlement)}</strong>
        <span>
          {EVENT_LABELS[settlement.event] || settlement.event}
          {' · '}
          {PAYMENT_TIMING_LABELS[settlement.payment_timing] || settlement.payment_timing}
        </span>
      </div>
    );
    const renderTariffsCell = (settlement: AdminChargeSettlement) => (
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
    );
    const renderAccountCell = (settlement: AdminChargeSettlement) => (
      <span className={`admin-pill ${settlement.account_status === 'active' ? 'transito' : 'cancelada'}`}>
        {ACCOUNT_STATUS_LABELS[settlement.account_status] || settlement.account_status}
      </span>
    );
    const renderVasCell = (settlement: AdminChargeSettlement) => (
      settlement.charge_kind === 'vas' ? (
        <button
          type="button"
          className="admin-charge-vas-btn"
          onClick={() => setVasDetailTarget(settlement)}
        >
          Ver detalle
        </button>
      ) : (
        <span className="admin-muted">—</span>
      )
    );
    const renderStatementCell = (settlement: AdminChargeSettlement) => {
      const sent = sentStatements[settlement.id];
      const isSending = sendingId === settlement.id;
      return (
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
      );
    };
    return (
                          <div className="admin-charges-inline-detail">
                            <div className="admin-charges-inline-head">
                              <div>
                                <span className="admin-charges-eyebrow">Detalle de cobros del envío</span>
                                <h3>{shipment.code}</h3>
                                <p>
                                  {detailMatches
                                    ? `${formatNumber(detail.settlement_count)} cobro(s) liquidado(s)`
                                    : 'Consultando cobros del envío...'}
                                </p>
                              </div>
                              <AdminStatusPill status={shipment.status} />
                            </div>

                            {detailError ? (
                              <div className="admin-charges-state admin-charges-state-error">
                                {detailError}
                              </div>
                            ) : showLoading ? (
                              <div className="admin-charges-state">Cargando detalle del envío...</div>
                            ) : detailMatches && detail ? (
                              <div className="admin-charges-detail-body">
                                <div className="admin-charges-shipment-card">
                                  <p className="admin-charges-package-description">
                                    {detail.description || 'Sin descripción'}
                                  </p>
                                  <div
                                    className={`admin-charges-info-table-wrap${viewMode === 'grid' ? ' admin-charges-info-table-wrap-pivot' : ''}`}
                                  >
                                    {viewMode === 'grid' ? (
                                      <table className="admin-charges-info-grid admin-charges-info-grid-pivot">
                                        <thead>
                                          <tr>
                                            <th>Campo</th>
                                            <th>Valor</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {shipmentInfo.map(item => (
                                            <tr key={item.label}>
                                              <th scope="row">{item.label}</th>
                                              <td>{item.value}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    ) : (
                                      <table className="admin-charges-info-grid">
                                        <tbody>
                                          {Array.from(
                                            { length: Math.ceil(shipmentInfo.length / 4) },
                                            (_, rowIndex) => (
                                              <tr key={rowIndex}>
                                                {shipmentInfo
                                                  .slice(rowIndex * 4, rowIndex * 4 + 4)
                                                  .map(item => (
                                                    <InfoCell
                                                      key={item.label}
                                                      label={item.label}
                                                      value={item.value}
                                                    />
                                                  ))}
                                              </tr>
                                            ),
                                          )}
                                        </tbody>
                                      </table>
                                    )}
                                  </div>
                                  <div className="admin-charges-total-strip">
                                    <span>Cobros realizados: <strong>{formatNumber(detail.settlement_count)}</strong></span>
                                    <span>Total liquidado: <strong>{formatMoney(detail.total_charged, detail.currency)}</strong></span>
                                    <span>Última liquidación: <strong>{formatDateTime(detail.last_settled_at)}</strong></span>
                                  </div>
                                </div>

                                  {viewMode === 'grid' ? (
                                    !detail.settlements.length ? (
                                      <div className="admin-charges-state">
                                        Este envío no registra cobros liquidados
                                      </div>
                                    ) : (
                                      <div className="admin-table-wrapper admin-charges-detail-table-wrap">
                                        <table
                                          className="admin-table admin-charges-detail-table admin-charges-detail-table-pivot"
                                          style={{ '--charge-pivot-cols': detail.settlements.length } as CSSProperties}
                                        >
                                          <thead>
                                            <tr>
                                              <th>Campo</th>
                                              {detail.settlements.map((settlement, index) => (
                                                <th key={settlement.id}>
                                                  Cobro #{index + 1}
                                                  <span className="admin-charges-pivot-sub">
                                                    {formatDateTime(settlement.settled_at)}
                                                  </span>
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody>
                                            <tr>
                                              <th scope="row">Actor del cobro</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderActorCell(settlement)}</td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Concepto</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderConceptCell(settlement)}</td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Tarifas aplicadas</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderTariffsCell(settlement)}</td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Monto</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id} className="admin-strong admin-charge-amount">
                                                  {formatMoney(settlement.total_amount, settlement.currency)}
                                                </td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Cuenta</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderAccountCell(settlement)}</td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Liquidado</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id} className="admin-muted">
                                                  {formatDateTime(settlement.settled_at)}
                                                </td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Detalle VAS</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderVasCell(settlement)}</td>
                                              ))}
                                            </tr>
                                            <tr>
                                              <th scope="row">Cuenta de cobro</th>
                                              {detail.settlements.map(settlement => (
                                                <td key={settlement.id}>{renderStatementCell(settlement)}</td>
                                              ))}
                                            </tr>
                                          </tbody>
                                        </table>
                                      </div>
                                    )
                                  ) : (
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
                                            <th>Detalle VAS</th>
                                            <th>Cuenta de cobro</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {!detail.settlements.length ? (
                                            <AdminEmptyRow colSpan={8}>Este envío no registra cobros liquidados</AdminEmptyRow>
                                          ) : detail.settlements.map(settlement => (
                                            <tr key={settlement.id}>
                                              <td>{renderActorCell(settlement)}</td>
                                              <td>{renderConceptCell(settlement)}</td>
                                              <td>{renderTariffsCell(settlement)}</td>
                                              <td className="admin-strong admin-charge-amount">
                                                {formatMoney(settlement.total_amount, settlement.currency)}
                                              </td>
                                              <td>{renderAccountCell(settlement)}</td>
                                              <td className="admin-muted">{formatDateTime(settlement.settled_at)}</td>
                                              <td>{renderVasCell(settlement)}</td>
                                              <td>{renderStatementCell(settlement)}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                              </div>
                            ) : null}
                          </div>
    );
  };

  const subtitle = loading
    ? 'Cargando cobros liquidados...'
    : error
      ? 'Error al cargar los cobros'
      : `${formatNumber(shipments.length)} envíos con cobros liquidados · ${
          groupByUser
            ? 'agrupados por usuario (email)'
            : viewMode === 'grid'
              ? 'haz clic en una tarjeta para ver su detalle'
              : 'haz clic en un registro para ver su detalle'
        }`;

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
            <button
              type="button"
              className={`btn btn-ghost admin-group-toggle admin-charge-view-toggle${viewMode === 'grid' ? ' is-active' : ''}`}
              aria-pressed={viewMode === 'grid'}
              onClick={handleToggleViewMode}
            >
              <PanelAdminIcon name={viewMode === 'list' ? 'grid' : 'list'} />
              <span>{viewMode === 'list' ? 'Ver cuadrícula' : 'Ver lista'}</span>
            </button>
            <button
              type="button"
              className={`btn btn-ghost admin-group-toggle${groupByUser ? ' is-active' : ''}`}
              aria-pressed={groupByUser}
              onClick={handleToggleGrouping}
            >
              <PanelAdminIcon name="users" />
              <span>{groupByUser ? 'Desagrupar Usuario' : 'Agrupar Usuario'}</span>
            </button>
            <button className="btn btn-ghost" type="button" onClick={onRefresh}>
              <PanelAdminIcon name="refresh" />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {viewMode === 'grid' ? (
          <div className="admin-charges-grid" id="adminChargesGrid">
            {error ? (
              <div className="admin-charges-grid-empty">{error}</div>
            ) : loading && !shipments.length ? (
              <div className="admin-charges-grid-empty">Cargando cobros liquidados...</div>
            ) : !shipments.length ? (
              <div className="admin-charges-grid-empty">
                {query.trim()
                  ? 'No hay envíos con cobros que coincidan con la búsqueda'
                  : 'Aún no hay cobros liquidados por envío'}
              </div>
            ) : displayEntries.map(entry => {
              if (entry.type === 'group') {
                const group = entry.group;
                const groupExpanded = expandedUserGroupKey === group.key;
                return (
                  <section
                    key={`grid-group-${group.key}`}
                    className={`admin-charge-group-card${groupExpanded ? ' is-open' : ''}`}
                    tabIndex={0}
                    aria-expanded={groupExpanded}
                    onClick={() => handleToggleUserGroup(group.key)}
                    onKeyDown={event => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      handleToggleUserGroup(group.key);
                    }}
                  >
                    <div className="admin-charges-group-head">
                      <div>
                        <span className="admin-charges-group-eyebrow">Usuario</span>
                        <strong>{group.email}</strong>
                        {(group.names.length > 0 || group.roles.length > 0) && (
                          <span className="admin-charges-group-meta">
                            {[
                              group.names.join(' / '),
                              group.roles.map(role => roleLabel(role)).join(', '),
                            ].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <div className="admin-charges-group-summary">
                        <span className="admin-charges-group-count">
                          {formatNumber(group.shipments.length)} envío(s) · {formatNumber(group.chargeCount)} cobro(s)
                        </span>
                        <span className="admin-charges-group-total">
                          Total usuario: <strong>{formatMoney(group.totalCharged, group.currency)}</strong>
                        </span>
                        {group.userId && (
                          <button
                            type="button"
                            className="admin-charges-group-statement-btn"
                            disabled={statementSendingUserId === group.userId}
                            onClick={event => {
                              event.stopPropagation();
                              void handleSendUserStatement(group.userId!, group.email);
                            }}
                          >
                            {statementSendingUserId === group.userId
                              ? 'Generando...'
                              : 'Cuenta de cobro'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-charges-group-toggle"
                          aria-expanded={groupExpanded}
                          onClick={event => {
                            event.stopPropagation();
                            handleToggleUserGroup(group.key);
                          }}
                        >
                          <span className="admin-charges-group-chevron" aria-hidden="true">
                            {groupExpanded ? '▾' : '▸'}
                          </span>
                          <span>{groupExpanded ? 'Ocultar envíos' : 'Ver envíos'}</span>
                        </button>
                      </div>
                    </div>
                  </section>
                );
              }
              const shipment = entry.shipment;
              const occurrenceKey = `${entry.groupKey ?? 'flat'}:${shipment.shipment_id}`;
              const selected =
                selectedShipmentId === shipment.shipment_id &&
                expandedOccurrenceKey === occurrenceKey;
              return (
                <Fragment key={occurrenceKey}>
                  <article
                    className={`admin-charge-card${selected ? ' is-selected' : ''}${entry.groupKey ? ' is-user-child' : ''}`}
                    onClick={() => handleToggleShipment(shipment.shipment_id, occurrenceKey)}
                  >
                    <div className="admin-charge-card-head">
                      <button
                        className="admin-code-link"
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          handleToggleShipment(shipment.shipment_id, occurrenceKey);
                        }}
                      >
                        <span className="admin-strong">{shipment.code}</span>
                      </button>
                      <AdminStatusPill status={shipment.status} />
                    </div>
                    <p
                      className="admin-charge-card-route"
                      title={`${shipment.origin} → ${shipment.destination}`}
                    >
                      {shipment.origin} → {shipment.destination}
                    </p>
                    <dl className="admin-charge-card-meta">
                      <div>
                        <dt>Remitente</dt>
                        <dd>{shipment.sender_name || '—'}</dd>
                      </div>
                      <div>
                        <dt>Transportador</dt>
                        <dd>{shipment.carrier_name || 'Sin asignar'}</dd>
                      </div>
                      <div>
                        <dt>Receptor</dt>
                        <dd>{shipment.recipient_name || '—'}</dd>
                      </div>
                      <div>
                        <dt>Cobros</dt>
                        <dd>
                          <span className="admin-pill neutral">
                            {formatNumber(shipment.settlement_count)}
                          </span>
                        </dd>
                      </div>
                    </dl>
                    <div className="admin-charge-card-totals">
                      <div>
                        <small>Total liquidado</small>
                        <strong className="admin-strong">
                          {formatMoney(shipment.total_charged, shipment.currency)}
                        </strong>
                      </div>
                      <div>
                        <small>Última liquidación</small>
                        <span className="admin-muted">{formatDateTime(shipment.last_settled_at)}</span>
                      </div>
                    </div>
                    <div className="admin-charge-card-actions">
                      <button
                        className={`admin-charge-select-btn${selected ? ' is-active' : ''}`}
                        type="button"
                        aria-expanded={selected}
                        onClick={event => {
                          event.stopPropagation();
                          handleToggleShipment(shipment.shipment_id, occurrenceKey);
                        }}
                      >
                        {selected ? 'Ocultar detalle' : 'Ver detalle'}
                      </button>
                    </div>
                  </article>
                  {selected && (
                    <div className="admin-charges-grid-detail">
                      {renderInlineDetail(shipment)}
                    </div>
                  )}
                </Fragment>
              );
            })}
            {groupByUser && groupedShipments.length > 0 && (
              <div className="admin-charges-grid-totals">
                <div className="admin-charges-group-summary-foot">
                  <div>
                    <span className="admin-charges-group-eyebrow">Resumen general</span>
                    <strong>Totales de la agrupación por usuario</strong>
                  </div>
                  <div className="admin-charges-group-totals">
                    <span>
                      <small>Usuarios</small>
                      <b>{formatNumber(groupedTotals.users)}</b>
                    </span>
                    <span>
                      <small>Envíos</small>
                      <b>{formatNumber(groupedTotals.shipments)}</b>
                    </span>
                    <span>
                      <small>Cobros</small>
                      <b>{formatNumber(groupedTotals.chargeCount)}</b>
                    </span>
                    <span className="is-total">
                      <small>Total general</small>
                      <b>{formatMoney(groupedTotals.totalCharged, groupedTotals.currency)}</b>
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table admin-charges-table">
            <thead>
              <tr>
                <th aria-sort={sortKey === 'code' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('code', 'Código')}
                </th>
                <th>Estado</th>
                <th>Ruta</th>
                <th aria-sort={sortKey === 'sender_name' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('sender_name', 'Remitente')}
                </th>
                <th aria-sort={sortKey === 'carrier_name' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('carrier_name', 'Transportador')}
                </th>
                <th aria-sort={sortKey === 'recipient_name' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('recipient_name', 'Receptor')}
                </th>
                <th aria-sort={sortKey === 'settlement_count' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('settlement_count', 'Cobros')}
                </th>
                <th aria-sort={sortKey === 'total_charged' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('total_charged', 'Total liquidado')}
                </th>
                <th aria-sort={sortKey === 'last_settled_at' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {sortHeader('last_settled_at', 'Última liquidación')}
                </th>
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
              ) : displayEntries.map(entry => {
                if (entry.type === 'group') {
                  const group = entry.group;
                  const groupExpanded = expandedUserGroupKey === group.key;
                  return (
                    <tr
                      key={`group-${group.key}`}
                      className={`admin-charges-group-row${groupExpanded ? ' is-open' : ''}`}
                      tabIndex={0}
                      aria-expanded={groupExpanded}
                      onClick={() => handleToggleUserGroup(group.key)}
                      onKeyDown={event => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        handleToggleUserGroup(group.key);
                      }}
                    >
                      <td colSpan={10}>
                        <div className="admin-charges-group-head">
                          <div>
                            <span className="admin-charges-group-eyebrow">Usuario</span>
                            <strong>{group.email}</strong>
                            {(group.names.length > 0 || group.roles.length > 0) && (
                              <span className="admin-charges-group-meta">
                                {[
                                  group.names.join(' / '),
                                  group.roles.map(role => roleLabel(role)).join(', '),
                                ].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>
                          <div className="admin-charges-group-summary">
                            <span className="admin-charges-group-count">
                              {formatNumber(group.shipments.length)} envío(s) · {formatNumber(group.chargeCount)} cobro(s)
                            </span>
                            <span className="admin-charges-group-total">
                              Total usuario: <strong>{formatMoney(group.totalCharged, group.currency)}</strong>
                            </span>
                            {group.userId && (
                              <button
                                type="button"
                                className="admin-charges-group-statement-btn"
                                disabled={statementSendingUserId === group.userId}
                                onClick={event => {
                                  event.stopPropagation();
                                  void handleSendUserStatement(group.userId!, group.email);
                                }}
                              >
                                {statementSendingUserId === group.userId
                                  ? 'Generando...'
                                  : 'Cuenta de cobro'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="admin-charges-group-toggle"
                              aria-expanded={groupExpanded}
                              onClick={event => {
                                event.stopPropagation();
                                handleToggleUserGroup(group.key);
                              }}
                            >
                              <span className="admin-charges-group-chevron" aria-hidden="true">
                                {groupExpanded ? '▾' : '▸'}
                              </span>
                              <span>{groupExpanded ? 'Ocultar envíos' : 'Ver envíos'}</span>
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                }
                const shipment = entry.shipment;
                const occurrenceKey = `${entry.groupKey ?? 'flat'}:${shipment.shipment_id}`;
                const selected =
                  selectedShipmentId === shipment.shipment_id &&
                  expandedOccurrenceKey === occurrenceKey;
                return (
                  <Fragment key={occurrenceKey}>
                    <tr
                      className={`admin-charges-row${selected ? ' is-selected' : ''}${entry.groupKey ? ' is-user-child' : ''}`}
                      onClick={() => handleToggleShipment(shipment.shipment_id, occurrenceKey)}
                      aria-expanded={selected}
                    >
                      <td>
                        <button
                          className="admin-code-link"
                          type="button"
                          onClick={event => {
                            event.stopPropagation();
                            handleToggleShipment(shipment.shipment_id, occurrenceKey);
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
                          aria-expanded={selected}
                          onClick={event => {
                            event.stopPropagation();
                            handleToggleShipment(shipment.shipment_id, occurrenceKey);
                          }}
                        >
                          {selected ? 'Ocultar detalle' : 'Ver detalle'}
                        </button>
                      </td>
                    </tr>

                    {selected && (
                      <tr className="admin-charges-detail-row">
                        <td colSpan={10}>
                          {renderInlineDetail(shipment)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            {groupByUser && groupedShipments.length > 0 && (
              <tfoot>
                <tr className="admin-charges-group-summary-row">
                  <td colSpan={10}>
                    <div className="admin-charges-group-summary-foot">
                      <div>
                        <span className="admin-charges-group-eyebrow">Resumen general</span>
                        <strong>Totales de la agrupación por usuario</strong>
                      </div>
                      <div className="admin-charges-group-totals">
                        <span>
                          <small>Usuarios</small>
                          <b>{formatNumber(groupedTotals.users)}</b>
                        </span>
                        <span>
                          <small>Envíos</small>
                          <b>{formatNumber(groupedTotals.shipments)}</b>
                        </span>
                        <span>
                          <small>Cobros</small>
                          <b>{formatNumber(groupedTotals.chargeCount)}</b>
                        </span>
                        <span className="is-total">
                          <small>Total general</small>
                          <b>{formatMoney(groupedTotals.totalCharged, groupedTotals.currency)}</b>
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        )}
      </div>

      {vasDetailTarget && (() => {
        const detail = vasDetailTarget.vas_detail;
        return (
          <div
            className="admin-charge-vas-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="adminVasDetailTitle"
            onClick={event => {
              if (event.target === event.currentTarget) setVasDetailTarget(null);
            }}
          >
            <div className="admin-charge-vas-modal">
              <div className="admin-charge-vas-head">
                <div>
                  <span className="admin-charge-vas-eyebrow">Detalle de liquidación VAS</span>
                  <h3 id="adminVasDetailTitle">{vasConceptLabel(vasDetailTarget)}</h3>
                  <p>
                    {vasDetailTarget.user_name} · {roleLabel(vasDetailTarget.user_role)}
                    {vasDetailTarget.user_email ? ` · ${vasDetailTarget.user_email}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="admin-charge-vas-close"
                  aria-label="Cerrar"
                  onClick={() => setVasDetailTarget(null)}
                >
                  ×
                </button>
              </div>

              {!detail ? (
                <div className="admin-charges-state">
                  No hay detalle de consumo VAS registrado para esta liquidación.
                </div>
              ) : (
                <>
                  <div className="admin-charge-vas-counts">
                    <div className="is-primary">
                      <span>{detail.total_label}</span>
                      <strong>{formatNumber(detail.total_usages)}</strong>
                    </div>
                    <div className="is-highlight">
                      <span>{detail.additional_label}</span>
                      <strong>{formatNumber(detail.additional_usages)}</strong>
                    </div>
                    <div>
                      <span>Tope libre</span>
                      <strong>{formatNumber(detail.free_limit)}</strong>
                    </div>
                  </div>

                  <div className="admin-charge-vas-meta">
                    <div>
                      <span>Tarifa aplicada</span>
                      <strong>{detail.tariff_name} · {vasTariffLabel(vasDetailTarget)}</strong>
                    </div>
                    <div>
                      <span>Monto liquidado</span>
                      <strong>{formatMoney(vasDetailTarget.total_amount, vasDetailTarget.currency)}</strong>
                    </div>
                    <div>
                      <span>Liquidado</span>
                      <strong>{formatDateTime(vasDetailTarget.settled_at)}</strong>
                    </div>
                    <div>
                      <span>Secuencia de esta liquidación</span>
                      <strong>
                        {detail.current_sequence
                          ? `Adicional #${detail.current_sequence}`
                          : '—'}
                      </strong>
                    </div>
                  </div>

                  {detail.usages.length > 0 && (
                    <div className="admin-charge-vas-usages">
                      <span className="admin-charge-vas-section-title">Detalle de usos VAS</span>
                      <div className="admin-charge-vas-table-wrap">
                        <table className="admin-charge-vas-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Tipo</th>
                              <th>Fecha</th>
                              <th>Referencia</th>
                              <th>Monto</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.usages.map(usage => (
                              <tr key={usage.id} className={usage.is_current ? 'is-current' : undefined}>
                                <td>{usage.sequence}</td>
                                <td>
                                  {usage.billable ? 'Adicional' : 'Libre'}
                                  {usage.is_current ? ' · Esta liquidación' : ''}
                                </td>
                                <td>{formatDateTime(usage.occurred_at)}</td>
                                <td className="admin-charge-vas-reference">{usage.reference_id || '—'}</td>
                                <td>{usage.billable ? formatMoney(usage.amount, usage.currency) : 'Sin cobro'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="admin-charge-vas-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setVasDetailTarget(null)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
