import { useMemo, useState } from 'react';
import type { AdminUser, AuthSession } from '../../../services/auth';
import type { PanelAdminToastType } from '../models/paneladmin.model';
import { paneladminService } from '../services/paneladmin.service';
import { errorMessage, formatDateTime, formatNumber, initialsOf } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';

type Props = {
  session: AuthSession;
  carriers: AdminUser[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNotify: (message: string, type?: PanelAdminToastType) => void;
};

export default function AdminBlockedCarriersView({
  session,
  carriers,
  loading,
  error,
  onRefresh,
  onNotify,
}: Props) {
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [nameFilter, setNameFilter] = useState('');
  const [emailFilter, setEmailFilter] = useState('');

  const filteredCarriers = useMemo(() => {
    const nameTerm = nameFilter.trim().toLowerCase();
    const emailTerm = emailFilter.trim().toLowerCase();
    return carriers.filter(carrier => {
      const matchesName = !nameTerm || carrier.name.toLowerCase().includes(nameTerm);
      const matchesEmail = !emailTerm || carrier.email.toLowerCase().includes(emailTerm);
      return matchesName && matchesEmail;
    });
  }, [carriers, emailFilter, nameFilter]);

  const subtitle = loading
    ? 'Cargando transportadores bloqueados...'
    : error
      ? 'Error al cargar transportadores bloqueados'
      : filteredCarriers.length === carriers.length
        ? `${formatNumber(carriers.length)} transportadores bloqueados para pujar`
        : `${formatNumber(filteredCarriers.length)} de ${formatNumber(carriers.length)} transportadores bloqueados`;

  const handleUnblock = async (carrier: AdminUser) => {
    const confirmed = window.confirm(
      `¿Desbloquear a ${carrier.name}? Podrá volver a pujar por envíos.`,
    );
    if (!confirmed) return;
    setBusyUserId(carrier.id);
    try {
      await paneladminService.unblockCarrier(session, carrier.id);
      onNotify(`Transportador ${carrier.name} desbloqueado correctamente`, 'success');
      onRefresh();
    } catch (unblockError) {
      onNotify(
        errorMessage(unblockError, 'No fue posible desbloquear al transportador'),
        'error',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="glass-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">🚚</span>
            <span>Transportadores bloqueados</span>
          </div>
          <div className="card-subtitle" id="adminBlockedCarriersSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <input
            className="admin-search"
            id="adminBlockedCarriersNameFilter"
            type="search"
            placeholder="Filtrar por nombre"
            autoComplete="off"
            value={nameFilter}
            onChange={event => setNameFilter(event.target.value)}
          />
          <input
            className="admin-search"
            id="adminBlockedCarriersEmailFilter"
            type="search"
            placeholder="Filtrar por email"
            autoComplete="off"
            value={emailFilter}
            onChange={event => setEmailFilter(event.target.value)}
          />
          <button
            className="btn btn-ghost"
            id="adminBlockedCarriersRefresh"
            type="button"
            onClick={onRefresh}
          >
            Actualizar
          </button>
        </div>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Transportador</th>
              <th>Email</th>
              <th>Empresa</th>
              <th>Ciudad</th>
              <th>Motivo del bloqueo</th>
              <th>Fecha de bloqueo</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody id="adminBlockedCarriersBody">
            {error ? (
              <AdminEmptyRow colSpan={7}>{error}</AdminEmptyRow>
            ) : loading && !carriers.length ? (
              <AdminEmptyRow colSpan={7}>Cargando transportadores bloqueados...</AdminEmptyRow>
            ) : !carriers.length ? (
              <AdminEmptyRow colSpan={7}>No hay transportadores bloqueados</AdminEmptyRow>
            ) : !filteredCarriers.length ? (
              <AdminEmptyRow colSpan={7}>No se encontraron transportadores con esos filtros</AdminEmptyRow>
            ) : filteredCarriers.map(carrier => {
              const isBusy = busyUserId === carrier.id;
              const reason = (carrier.bids_blocked_reason || '').trim() || 'Sin motivo registrado';
              return (
                <tr key={carrier.id}>
                  <td>
                    <div className="node-name-cell">
                      <div className="user-avatar" style={{ width: 30, height: 30, fontSize: '0.68rem' }}>
                        {initialsOf(carrier.name)}
                      </div>
                      <span className="admin-strong">{carrier.name}</span>
                    </div>
                  </td>
                  <td className="admin-muted" title={carrier.email}>
                    <span className="admin-ellipsis">{carrier.email}</span>
                  </td>
                  <td className="admin-muted" title={carrier.company || '—'}>
                    <span className="admin-ellipsis-sm">{carrier.company || '—'}</span>
                  </td>
                  <td className="admin-muted" title={carrier.city || '—'}>
                    <span className="admin-ellipsis-sm">{carrier.city || '—'}</span>
                  </td>
                  <td className="admin-muted" title={reason}>
                    <span className="admin-ellipsis">{reason}</span>
                  </td>
                  <td className="admin-muted">{formatDateTime(carrier.bids_blocked_at)}</td>
                  <td>
                    <div className="admin-row-actions">
                      <button
                        className="btn btn-primary admin-action-btn"
                        type="button"
                        onClick={() => void handleUnblock(carrier)}
                        disabled={isBusy}
                      >
                        {isBusy ? '...' : 'Desbloquear'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
