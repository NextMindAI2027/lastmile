import { useEffect, useMemo, useState } from 'react';
import type {
  AdminFinanceDashboard,
  AuthSession,
  CommissionCollectionCreateInput,
  FinanceAccountSummary,
} from '../../../services/auth';
import { paneladminService } from '../services/paneladmin.service';
import { errorMessage, formatDateTime, formatNumber, roleLabel } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';
import PanelAdminIcon from './PanelAdminIcon';

type ToastType = 'success' | 'error' | 'info';

type Props = {
  session: AuthSession;
  dashboard: AdminFinanceDashboard | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNotify: (message: string, type?: ToastType) => void;
};

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  active: 'Activa',
  suspended: 'Suspendida',
  closed: 'Cerrada',
};

const METHOD_OPTIONS: Array<{ value: CommissionCollectionCreateInput['method']; label: string }> = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'consignacion', label: 'Consignación' },
  { value: 'otro', label: 'Otro' },
];

const METHOD_LABELS: Record<string, string> = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  consignacion: 'Consignación',
  otro: 'Otro',
};

const TARIFF_TYPE_LABELS: Record<string, string> = {
  fijo: 'Fijo',
  porcentaje: 'Porcentaje',
  por_envio: 'Por envío',
  mensual: 'Mensual',
};

function money(value: string | number | null | undefined, currency = 'COP'): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: currency || 'COP',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${formatNumber(amount)}`;
  }
}

function percent(value: string | number | null | undefined): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '0%';
  return `${amount.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
}

function clampPercent(value: string | number | null | undefined): number {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.min(100, amount));
}

function monthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber) return month;
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('es-CO', {
    month: 'short',
    year: '2-digit',
  });
}

export default function AdminFinanceDashboardView({
  session,
  dashboard,
  loading,
  error,
  onRefresh,
  onNotify,
}: Props) {
  const [target, setTarget] = useState<FinanceAccountSummary | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<CommissionCollectionCreateInput['method']>('transferencia');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [collectedDate, setCollectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [statementSendingUserId, setStatementSendingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setAmount('');
    setMethod('transferencia');
    setReference('');
    setNote('');
    setCollectedDate(new Date().toISOString().slice(0, 10));
  }, [target]);

  const maxMonthly = useMemo(() => {
    const rows = dashboard?.monthly ?? [];
    return Math.max(
      1,
      ...rows.map(row => Math.max(Number(row.billed_total) || 0, Number(row.collected_total) || 0)),
    );
  }, [dashboard]);

  const openCollection = (account: FinanceAccountSummary) => {
    if (Number(account.outstanding_total) <= 0) {
      onNotify('Esta cuenta no tiene cartera pendiente por recaudar', 'info');
      return;
    }
    setTarget(account);
  };

  const handleSendUserStatement = async (account: FinanceAccountSummary) => {
    if (statementSendingUserId) return;
    if (!account.user_email) {
      onNotify('El usuario no tiene un correo electrónico registrado', 'error');
      return;
    }
    if (account.settlement_count <= 0) {
      onNotify('El usuario no tiene cobros liquidados', 'info');
      return;
    }
    if (!window.confirm(
      `¿Generar y enviar la cuenta de cobro de ${account.user_name} a ${account.user_email}?`,
    )) {
      return;
    }
    setStatementSendingUserId(account.user_id);
    try {
      const result = await paneladminService.sendUserAccountStatement(session, account.user_id);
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

  const submitCollection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!target || saving) return;
    const parsedAmount = Number.parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      onNotify('Ingresa un monto de recaudo válido', 'error');
      return;
    }
    if (parsedAmount > Number(target.outstanding_total) + 0.001) {
      onNotify('El monto supera la cartera pendiente de la cuenta', 'error');
      return;
    }
    setSaving(true);
    try {
      await paneladminService.createCommissionCollection(session, target.account_id, {
        amount: parsedAmount,
        method,
        reference: reference.trim() || null,
        note: note.trim() || null,
        collected_at: collectedDate ? new Date(`${collectedDate}T12:00:00`).toISOString() : null,
      });
      onNotify(`Recaudo registrado para ${target.user_name}`, 'success');
      setTarget(null);
      onRefresh();
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible registrar el recaudo'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (error && !dashboard) {
    return (
      <div className="glass-card admin-finance-state admin-finance-state-error">
        {error}
        <button type="button" className="btn btn-ghost" onClick={onRefresh}>Reintentar</button>
      </div>
    );
  }

  if (loading && !dashboard) {
    return (
      <div className="glass-card admin-finance-state">
        Cargando resumen de liquidación y recaudo...
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="glass-card admin-finance-state">
        Aún no hay información financiera para mostrar.
      </div>
    );
  }

  const currency = dashboard.currency || 'COP';
  const kpis = [
    {
      key: 'billed',
      label: 'Total liquidado',
      value: money(dashboard.billed_total, currency),
      hint: `${formatNumber(dashboard.freight_settlement_count + dashboard.vas_settlement_count)} liquidaciones`,
      tone: 'indigo',
    },
    {
      key: 'collected',
      label: 'Total recaudado',
      value: money(dashboard.collected_total, currency),
      hint: `${formatNumber(dashboard.collections_count)} recaudo(s) registrado(s)`,
      tone: 'emerald',
    },
    {
      key: 'outstanding',
      label: 'Cartera pendiente',
      value: money(dashboard.outstanding_total, currency),
      hint: `${formatNumber(dashboard.accounts_with_debt)} de ${formatNumber(dashboard.accounts_count)} cuentas con saldo`,
      tone: 'amber',
    },
    {
      key: 'portfolio',
      label: 'Nivel de cartera',
      value: percent(dashboard.portfolio_level),
      hint: 'Cartera pendiente / total liquidado',
      tone: 'rose',
    },
    {
      key: 'collection',
      label: 'Nivel de recaudo',
      value: percent(dashboard.collection_rate),
      hint: 'Recaudado / total liquidado',
      tone: 'cyan',
    },
  ];

  return (
    <div className="admin-finance">
      <section className="admin-finance-kpis" aria-label="Indicadores financieros">
        {kpis.map(kpi => (
          <div key={kpi.key} className={`glass-card admin-finance-kpi is-${kpi.tone}`}>
            <span className="admin-finance-kpi-label">{kpi.label}</span>
            <strong className="admin-finance-kpi-value">{kpi.value}</strong>
            <span className="admin-finance-kpi-hint">{kpi.hint}</span>
          </div>
        ))}
      </section>

      <section className="admin-finance-grid">
        <div className="glass-card admin-finance-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">💼</span>
                <span>Composición de lo liquidado</span>
              </div>
              <div className="card-subtitle">Comisiones de flete y tarifas por servicios VAS</div>
            </div>
          </div>
          <div className="admin-finance-kind-list">
            {(dashboard.by_kind || []).map(item => (
              <div key={item.key} className="admin-finance-kind-item">
                <div className="admin-finance-kind-head">
                  <div>
                    <strong>{item.label}</strong>
                    <span>{formatNumber(item.settlement_count)} liquidación(es) · {percent(item.share)} del total</span>
                  </div>
                  <b>{money(item.total, currency)}</b>
                </div>
                <div className="admin-finance-bar">
                  <span style={{ width: `${clampPercent(item.share)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="admin-finance-note">
            Cartera vencida (más de 30 días): <strong>{money(dashboard.overdue_total, currency)}</strong>
          </div>
        </div>

        <div className="glass-card admin-finance-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">⏳</span>
                <span>Antigüedad de cartera</span>
              </div>
              <div className="card-subtitle">Saldo pendiente por antigüedad de la liquidación (FIFO)</div>
            </div>
          </div>
          <div className="admin-finance-aging-list">
            {(dashboard.aging || []).map(bucket => (
              <div key={bucket.key} className="admin-finance-aging-row">
                <div className="admin-finance-aging-head">
                  <span>{bucket.label}</span>
                  <strong>{money(bucket.amount, currency)}</strong>
                </div>
                <div className="admin-finance-bar is-amber">
                  <span style={{ width: `${clampPercent(bucket.share)}%` }} />
                </div>
                <small>{percent(bucket.share)} de la cartera pendiente</small>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="admin-finance-grid">
        <div className="glass-card admin-finance-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">🧾</span>
                <span>Liquidado por tarifa</span>
              </div>
              <div className="card-subtitle">Participación de cada tarifa en el total liquidado</div>
            </div>
          </div>
          <div className="admin-table-wrapper">
            <table className="admin-table admin-finance-table">
              <thead>
                <tr>
                  <th>Tarifa</th>
                  <th>Tipo</th>
                  <th>Ítems</th>
                  <th>Aplicado</th>
                  <th>Participación</th>
                </tr>
              </thead>
              <tbody>
                {!dashboard.by_tariff?.length ? (
                  <AdminEmptyRow colSpan={5}>Sin tarifas liquidadas</AdminEmptyRow>
                ) : dashboard.by_tariff.map(item => (
                  <tr key={`${item.tariff_name}-${item.tariff_type}`}>
                    <td className="admin-strong">{item.tariff_name}</td>
                    <td className="admin-muted">{TARIFF_TYPE_LABELS[item.tariff_type] || item.tariff_type}</td>
                    <td>{formatNumber(item.item_count)}</td>
                    <td className="admin-strong">{money(item.applied_total, currency)}</td>
                    <td>{percent(item.share)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card admin-finance-card">
          <div className="card-header">
            <div>
              <div className="card-title">
                <span className="icon">👥</span>
                <span>Cartera y recaudo por rol</span>
              </div>
              <div className="card-subtitle">Comportamiento de pago según el actor de la plataforma</div>
            </div>
          </div>
          <div className="admin-table-wrapper">
            <table className="admin-table admin-finance-table">
              <thead>
                <tr>
                  <th>Rol</th>
                  <th>Cuentas</th>
                  <th>Liquidado</th>
                  <th>Recaudado</th>
                  <th>Pendiente</th>
                  <th>Nivel recaudo</th>
                </tr>
              </thead>
              <tbody>
                {!dashboard.by_role?.length ? (
                  <AdminEmptyRow colSpan={6}>Sin cuentas con movimientos</AdminEmptyRow>
                ) : dashboard.by_role.map(item => (
                  <tr key={item.role}>
                    <td className="admin-strong">{roleLabel(item.role)}</td>
                    <td>{formatNumber(item.account_count)}</td>
                    <td>{money(item.billed_total, currency)}</td>
                    <td>{money(item.collected_total, currency)}</td>
                    <td>{money(item.outstanding_total, currency)}</td>
                    <td>{percent(item.collection_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="glass-card admin-finance-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">📈</span>
              <span>Evolución mensual</span>
            </div>
            <div className="card-subtitle">Liquidado y recaudado en los últimos seis meses</div>
          </div>
          <div className="admin-finance-legend">
            <span><i className="is-billed" /> Liquidado</span>
            <span><i className="is-collected" /> Recaudado</span>
          </div>
        </div>
        <div className="admin-finance-monthly">
          {(dashboard.monthly || []).map(point => {
            const billedHeight = Math.max(4, Math.round((Number(point.billed_total) || 0) / maxMonthly * 100));
            const collectedHeight = Math.max(4, Math.round((Number(point.collected_total) || 0) / maxMonthly * 100));
            return (
              <div key={point.month} className="admin-finance-month" title={`${monthLabel(point.month)} · Liquidado ${money(point.billed_total, currency)} · Recaudado ${money(point.collected_total, currency)}`}>
                <div className="admin-finance-month-bars">
                  <span className="is-billed" style={{ height: `${billedHeight}%` }} />
                  <span className="is-collected" style={{ height: `${collectedHeight}%` }} />
                </div>
                <strong>{monthLabel(point.month)}</strong>
                <small>{money(point.collected_total, currency)}</small>
              </div>
            );
          })}
        </div>
      </section>

      <section className="glass-card admin-finance-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">🏦</span>
              <span>Cuentas y cartera</span>
            </div>
            <div className="card-subtitle">Saldo liquidado, recaudado y pendiente por cada cuenta</div>
          </div>
          <div className="admin-finance-actions">
            <button type="button" className="btn btn-ghost" onClick={onRefresh} disabled={loading}>
              <PanelAdminIcon name="refresh" className={loading ? 'is-spinning' : undefined} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>
        <div className="admin-table-wrapper">
          <table className="admin-table admin-finance-accounts-table">
            <thead>
              <tr>
                <th>Cuenta</th>
                <th>Estado</th>
                <th>Liquidado</th>
                <th>Recaudado</th>
                <th>Cartera pendiente</th>
                <th>Nivel recaudo</th>
                <th>Última liquidación</th>
                <th>Último recaudo</th>
                <th>Cuenta de cobro</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {!dashboard.accounts?.length ? (
                <AdminEmptyRow colSpan={10}>Sin cuentas de comisiones registradas</AdminEmptyRow>
              ) : dashboard.accounts.map(account => (
                <tr key={account.account_id}>
                  <td>
                    <div className="admin-finance-actor">
                      <strong>{account.user_name}</strong>
                      <span>
                        {roleLabel(account.user_role)}
                        {account.user_email ? ` · ${account.user_email}` : ' · Sin correo'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`admin-pill ${account.account_status === 'active' ? 'transito' : 'cancelada'}`}>
                      {ACCOUNT_STATUS_LABELS[account.account_status] || account.account_status}
                    </span>
                  </td>
                  <td>{money(account.billed_total, account.currency)}</td>
                  <td>{money(account.collected_total, account.currency)}</td>
                  <td className="admin-strong">{money(account.outstanding_total, account.currency)}</td>
                  <td>{percent(account.collection_rate)}</td>
                  <td className="admin-muted">{formatDateTime(account.last_settlement_at)}</td>
                  <td className="admin-muted">{formatDateTime(account.last_collection_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="admin-finance-statement-btn"
                      disabled={
                        statementSendingUserId === account.user_id ||
                        !account.user_email ||
                        account.settlement_count <= 0
                      }
                      title={
                        !account.user_email
                          ? 'El usuario no tiene correo electrónico registrado'
                          : account.settlement_count <= 0
                            ? 'El usuario no tiene cobros liquidados'
                            : `Generar y enviar cuenta de cobro a ${account.user_email}`
                      }
                      onClick={() => void handleSendUserStatement(account)}
                    >
                      {statementSendingUserId === account.user_id
                        ? 'Generando...'
                        : 'Generar cuenta de cobro'}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="admin-finance-collect-btn"
                      disabled={Number(account.outstanding_total) <= 0}
                      onClick={() => openCollection(account)}
                    >
                      Registrar recaudo
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-card admin-finance-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">✅</span>
              <span>Recaudos recientes</span>
            </div>
            <div className="card-subtitle">Últimos pagos aplicados a cuentas de comisiones</div>
          </div>
        </div>
        <div className="admin-table-wrapper">
          <table className="admin-table admin-finance-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Actor</th>
                <th>Método</th>
                <th>Referencia</th>
                <th>Nota</th>
                <th>Monto</th>
              </tr>
            </thead>
            <tbody>
              {!dashboard.recent_collections?.length ? (
                <AdminEmptyRow colSpan={6}>Aún no hay recaudos registrados</AdminEmptyRow>
              ) : dashboard.recent_collections.map(collection => (
                <tr key={collection.id}>
                  <td className="admin-muted">{formatDateTime(collection.collected_at)}</td>
                  <td>
                    <div className="admin-finance-actor">
                      <strong>{collection.user_name}</strong>
                      <span>{roleLabel(collection.user_role)}{collection.user_email ? ` · ${collection.user_email}` : ''}</span>
                    </div>
                  </td>
                  <td>{METHOD_LABELS[collection.method] || collection.method}</td>
                  <td className="admin-muted">{collection.reference || '—'}</td>
                  <td className="admin-muted">{collection.note || '—'}</td>
                  <td className="admin-strong">{money(collection.amount, collection.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {target && (
        <div
          className="admin-finance-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="adminFinanceCollectionTitle"
          onClick={event => {
            if (event.target === event.currentTarget && !saving) setTarget(null);
          }}
        >
          <form className="admin-finance-modal" onSubmit={event => void submitCollection(event)}>
            <div className="admin-finance-modal-head">
              <div>
                <span className="admin-finance-modal-eyebrow">Gestión de recaudo</span>
                <h3 id="adminFinanceCollectionTitle">Registrar recaudo</h3>
                <p>
                  {target.user_name} · {roleLabel(target.user_role)}
                  {target.user_email ? ` · ${target.user_email}` : ''}
                </p>
              </div>
              <button
                type="button"
                className="admin-finance-modal-close"
                aria-label="Cerrar"
                disabled={saving}
                onClick={() => setTarget(null)}
              >
                ×
              </button>
            </div>
            <div className="admin-finance-modal-summary">
              <div>
                <span>Liquidado</span>
                <strong>{money(target.billed_total, target.currency)}</strong>
              </div>
              <div>
                <span>Recaudado</span>
                <strong>{money(target.collected_total, target.currency)}</strong>
              </div>
              <div>
                <span>Cartera pendiente</span>
                <strong>{money(target.outstanding_total, target.currency)}</strong>
              </div>
            </div>
            <div className="admin-finance-form-grid">
              <label>
                <span>Monto del recaudo ({target.currency})</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={Number(target.outstanding_total)}
                  required
                  value={amount}
                  onChange={event => setAmount(event.target.value)}
                  placeholder="0.00"
                />
              </label>
              <label>
                <span>Método de recaudo</span>
                <select value={method} onChange={event => setMethod(event.target.value as CommissionCollectionCreateInput['method'])}>
                  {METHOD_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Fecha del recaudo</span>
                <input
                  type="date"
                  value={collectedDate}
                  onChange={event => setCollectedDate(event.target.value)}
                />
              </label>
              <label>
                <span>Referencia</span>
                <input
                  type="text"
                  maxLength={120}
                  value={reference}
                  onChange={event => setReference(event.target.value)}
                  placeholder="Ej: TRX-20261221-001"
                />
              </label>
            </div>
            <label className="admin-finance-note-field">
              <span>Observación</span>
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={event => setNote(event.target.value)}
                placeholder="Detalle opcional del recaudo"
              />
            </label>
            <div className="admin-finance-modal-actions">
              <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => setTarget(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Guardando...' : 'Registrar recaudo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
