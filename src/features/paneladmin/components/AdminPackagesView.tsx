import { useMemo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { VisibleShipment } from '../../../services/auth';
import type { PanelAdminParticipant } from '../models/paneladmin.model';
import {
  buildPackageStatusOptions,
  formatDate,
  formatMoney,
  formatNumber,
  statusLabel,
  TRACKING_ROUTE_TOOLTIP,
} from '../utils/paneladmin.helpers';
import { AdminEmptyRow, AdminStatusPill } from './AdminTableParts';

type Props = {
  packages: VisibleShipment[];
  filter: string;
  loading: boolean;
  error: string | null;
  onFilterChange: (value: string) => void;
  onRefresh: () => void;
  onTracking: (shipment: VisibleShipment) => void;
  onChat: (shipment: VisibleShipment) => void;
  onTimeline: (shipment: VisibleShipment) => void;
  onUserInfo: (participant: PanelAdminParticipant) => void;
};

export default function AdminPackagesView({
  packages,
  filter,
  loading,
  error,
  onFilterChange,
  onRefresh,
  onTracking,
  onChat,
  onTimeline,
  onUserInfo,
}: Props) {
  const filtered = useMemo(() => {
    if (!filter) return packages;
    return packages.filter(shipment => shipment.status === filter);
  }, [packages, filter]);

  const statusOptions = useMemo(
    () => buildPackageStatusOptions(packages.map(shipment => shipment.status)),
    [packages],
  );

  const subtitle = loading
    ? 'Cargando paquetes...'
    : error
      ? 'Error al cargar paquetes'
      : `${formatNumber(filtered.length)} paquetes${filter ? ` · ${statusLabel(filter)}` : ''}`;

  const activateTracking = (event: ReactKeyboardEvent<HTMLTableCellElement>, shipment: VisibleShipment) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    onTracking(shipment);
  };

  return (
    <div className="glass-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">📦</span>
            <span>Paquetes</span>
          </div>
          <div className="card-subtitle" id="adminPackagesSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <select
            className="admin-search"
            id="adminPackageStatus"
            value={filter}
            onChange={event => onFilterChange(event.target.value)}
          >
            {statusOptions.map(option => (
              <option value={option.value} key={option.value}>{option.label}</option>
            ))}
          </select>
          <button className="btn btn-ghost" id="adminPackagesRefresh" type="button" onClick={onRefresh}>Actualizar</button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Estado</th>
              <th>Ruta</th>
              <th>Remitente</th>
              <th>Receptor</th>
              <th>Transportador</th>
              <th>Valor</th>
              <th>Creado</th>
              <th>Chat</th>
            </tr>
          </thead>
          <tbody id="adminPackagesBody">
            {error ? (
              <AdminEmptyRow colSpan={9}>{error}</AdminEmptyRow>
            ) : loading && !packages.length ? (
              <AdminEmptyRow colSpan={9}>Cargando paquetes...</AdminEmptyRow>
            ) : !filtered.length ? (
              <AdminEmptyRow colSpan={9}>No hay paquetes para este filtro</AdminEmptyRow>
            ) : filtered.map(shipment => (
              <tr key={shipment.id}>
                <td>
                  <button
                    className="admin-code-link"
                    type="button"
                    title={`Ver timeline del envío ${shipment.code}`}
                    aria-label={`Ver timeline del envío ${shipment.code}`}
                    onClick={event => {
                      event.preventDefault();
                      event.stopPropagation();
                      onTimeline(shipment);
                    }}
                  >
                    <span className="package-id admin-strong">{shipment.code}</span>
                  </button>
                </td>
                <td><AdminStatusPill status={shipment.status} /></td>
                <td
                  className="admin-muted admin-route-tracking"
                  data-tracking-id={shipment.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Abrir seguimiento del envío ${shipment.code}`}
                  title={`${shipment.origin} → ${shipment.destination}\n${TRACKING_ROUTE_TOOLTIP}`}
                  onClick={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    onTracking(shipment);
                  }}
                  onKeyDown={event => activateTracking(event, shipment)}
                >
                  <span className="admin-ellipsis">{shipment.origin} → {shipment.destination}</span>
                </td>
                <td className="admin-muted" title={shipment.sender_name || '—'}>
                  {shipment.sender_name || shipment.sender_id ? (
                    <button
                      className="admin-user-link"
                      type="button"
                      title={`Ver información del remitente${shipment.sender_name ? `: ${shipment.sender_name}` : ''}`}
                      aria-label={`Ver información del remitente${shipment.sender_name ? ` ${shipment.sender_name}` : ''}`}
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                        onUserInfo({
                          role: 'remitente',
                          id: shipment.sender_id || null,
                          name: shipment.sender_name || null,
                        });
                      }}
                    >
                      <span className="admin-ellipsis-sm">{shipment.sender_name || '—'}</span>
                    </button>
                  ) : (
                    <span className="admin-ellipsis-sm">—</span>
                  )}
                </td>
                <td className="admin-muted" title={shipment.recipient_name || '—'}>
                  {shipment.recipient_name || shipment.recipient_id ? (
                    <button
                      className="admin-user-link"
                      type="button"
                      title={`Ver información del receptor${shipment.recipient_name ? `: ${shipment.recipient_name}` : ''}`}
                      aria-label={`Ver información del receptor${shipment.recipient_name ? ` ${shipment.recipient_name}` : ''}`}
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                        onUserInfo({
                          role: 'receptor',
                          id: shipment.recipient_id || null,
                          name: shipment.recipient_name || null,
                          email: shipment.recipient_email || null,
                          notRegistered: Boolean(shipment.recipient_not_registered),
                        });
                      }}
                    >
                      <span className="admin-ellipsis-sm">{shipment.recipient_name || '—'}</span>
                    </button>
                  ) : (
                    <span className="admin-ellipsis-sm">—</span>
                  )}
                </td>
                <td className="admin-muted" title={shipment.carrier_name || 'Sin asignar'}>
                  {shipment.carrier_name || shipment.carrier_id ? (
                    <button
                      className="admin-user-link"
                      type="button"
                      title={`Ver información del transportador${shipment.carrier_name ? `: ${shipment.carrier_name}` : ''}`}
                      aria-label={`Ver información del transportador${shipment.carrier_name ? ` ${shipment.carrier_name}` : ''}`}
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                        onUserInfo({
                          role: 'transportista',
                          id: shipment.carrier_id || null,
                          name: shipment.carrier_name || null,
                        });
                      }}
                    >
                      <span className="admin-ellipsis-sm">{shipment.carrier_name || '—'}</span>
                    </button>
                  ) : (
                    <span className="admin-ellipsis-sm">Sin asignar</span>
                  )}
                </td>
                <td className="admin-strong">
                  {formatMoney(shipment.accepted_value ?? shipment.declared_value, shipment.declared_value_currency || 'COP')}
                </td>
                <td
                  className="admin-muted"
                  title={`${shipment.sender_name || 'Remitente no registrado'}${shipment.sender_email ? `\n${shipment.sender_email}` : ''}`}
                >
                  {formatDate(shipment.created_at)}
                </td>
                <td className="admin-chat-cell">
                  <button
                    className="admin-chat-trigger"
                    type="button"
                    title={`Abrir chat del envío ${shipment.code}`}
                    aria-label={`Abrir chat del envío ${shipment.code}`}
                    onClick={event => {
                      event.preventDefault();
                      event.stopPropagation();
                      onChat(shipment);
                    }}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                    </svg>
                    <span>Chat</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
