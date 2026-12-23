import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  getSupportSettings,
  getSupportTicket,
  getSupportTickets,
  sendSupportTicketSolution,
  updateSupportSettings,
  type AuthSession,
  type SupportPriority,
  type SupportScope,
  type SupportSettings,
  type SupportStatus,
  type SupportTicketDetail,
  type SupportTicketSummary,
  type SupportUser,
} from '../../services/auth';
import './supportadmin.css';

type NotifyType = 'success' | 'error' | 'info';
type SupportAdminProps = {
  session: AuthSession;
  onNotify?: (message: string, type?: NotifyType) => void;
};

type UserTicketGroup = {
  user: SupportUser;
  tickets: SupportTicketSummary[];
};

const STATUS_OPTIONS: Array<{ value: SupportStatus; label: string }> = [
  { value: 'abierto', label: 'Abierto' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'resuelto', label: 'Resuelto' },
  { value: 'cerrado', label: 'Cerrado' },
];

const STATUS_LABELS: Record<SupportStatus, string> = {
  abierto: 'Abierto',
  en_proceso: 'En proceso',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado',
};

const PRIORITY_LABELS: Record<SupportPriority, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
};

const ROLE_LABELS: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
  administrador: 'Administrador',
  admin: 'Administrador',
};

function roleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[String(role || '').trim().toLowerCase()] ?? (role || 'Usuario');
}

function initialsOf(value: string, fallback = '?'): string {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return fallback;
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isValidEmail(value: string): boolean {
  const cleaned = value.trim();
  if (cleaned.split('@').length !== 2) return false;
  const [local, domain] = cleaned.split('@');
  return Boolean(
    local
    && domain
    && domain.includes('.')
    && !domain.startsWith('.')
    && !domain.endsWith('.'),
  );
}

export default function SupportAdmin({ session, onNotify }: SupportAdminProps) {
  const [settings, setSettings] = useState<SupportSettings | null>(null);
  const [supportEmail, setSupportEmail] = useState('');
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [settingsSuccess, setSettingsSuccess] = useState('');

  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketsError, setTicketsError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SupportStatus | ''>('');
  const [scopeFilter, setScopeFilter] = useState<SupportScope | ''>('');
  const [reloadKey, setReloadKey] = useState(0);

  const [solutionTicket, setSolutionTicket] = useState<SupportTicketSummary | null>(null);
  const [solutionDetail, setSolutionDetail] = useState<SupportTicketDetail | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [solutionText, setSolutionText] = useState('');
  const [closeTicket, setCloseTicket] = useState(false);
  const [solutionError, setSolutionError] = useState('');
  const [solutionSaving, setSolutionSaving] = useState(false);
  const solutionDialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setSettingsLoading(true);
    setSettingsError('');
    getSupportSettings(session)
      .then(data => {
        if (cancelled) return;
        setSettings(data);
        setSupportEmail(data.support_email);
      })
      .catch(error => {
        if (cancelled) return;
        setSettingsError(error instanceof Error ? error.message : 'No fue posible cargar el correo de soporte.');
      })
      .finally(() => {
        if (!cancelled) setSettingsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setTicketsLoading(true);
      setTicketsError('');
      getSupportTickets(session, { status: statusFilter, scope: scopeFilter, query })
        .then(items => {
          if (!cancelled) setTickets(items);
        })
        .catch(error => {
          if (!cancelled) {
            setTicketsError(error instanceof Error ? error.message : 'No fue posible cargar los tickets.');
          }
        })
        .finally(() => {
          if (!cancelled) setTicketsLoading(false);
        });
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [session, statusFilter, scopeFilter, query, reloadKey]);

  useEffect(() => {
    if (!solutionTicket) return undefined;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => solutionDialogRef.current?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || solutionSaving) return;
      event.preventDefault();
      setSolutionTicket(null);
      setSolutionDetail(null);
      setSolutionError('');
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [solutionTicket, solutionSaving]);

  const groups = useMemo<UserTicketGroup[]>(() => {
    const map = new Map<string, UserTicketGroup>();
    tickets.forEach(ticket => {
      const key = ticket.requester.id || ticket.requester.email.toLowerCase();
      const existing = map.get(key);
      if (existing) existing.tickets.push(ticket);
      else map.set(key, { user: ticket.requester, tickets: [ticket] });
    });
    return [...map.values()];
  }, [tickets]);

  const handleSaveEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (settingsSaving) return;
    const cleaned = supportEmail.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      setSettingsError('Ingresa un correo de soporte válido.');
      setSettingsSuccess('');
      return;
    }
    setSettingsSaving(true);
    setSettingsError('');
    setSettingsSuccess('');
    try {
      const updated = await updateSupportSettings(session, cleaned);
      setSettings(updated);
      setSupportEmail(updated.support_email);
      setSettingsSuccess('Correo de soporte actualizado. Los nuevos tickets enviarán la alerta a este correo.');
      onNotify?.('Correo de soporte actualizado.', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No fue posible actualizar el correo de soporte.';
      setSettingsError(message);
      onNotify?.(message, 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  const openSolution = async (ticket: SupportTicketSummary) => {
    setSolutionTicket(ticket);
    setSolutionDetail(null);
    setSolutionText('');
    setCloseTicket(false);
    setSolutionError('');
    setSolutionLoading(true);
    try {
      const detail = await getSupportTicket(session, ticket.id);
      setSolutionDetail(detail);
    } catch {
      setSolutionDetail(null);
    } finally {
      setSolutionLoading(false);
    }
  };

  const closeSolution = () => {
    if (solutionSaving) return;
    setSolutionTicket(null);
    setSolutionDetail(null);
    setSolutionError('');
  };

  const handleSendSolution = async (event: FormEvent) => {
    event.preventDefault();
    if (!solutionTicket || solutionSaving) return;
    const cleaned = solutionText.trim();
    if (cleaned.length < 10) {
      setSolutionError('Escribe una solución o respuesta de al menos 10 caracteres.');
      return;
    }
    setSolutionSaving(true);
    setSolutionError('');
    try {
      const result = await sendSupportTicketSolution(session, solutionTicket.id, {
        solution: cleaned,
        close_ticket: closeTicket,
      });
      const recipient = solutionTicket.requester.email;
      if (result.email_sent) {
        onNotify?.(`Solución enviada a ${recipient}.`, 'success');
      } else {
        onNotify?.(
          `La solución se guardó para ${recipient}, pero no se pudo enviar el correo: ${result.email_error || 'revisa la configuración de correo.'}`,
          'info',
        );
      }
      setSolutionTicket(null);
      setSolutionDetail(null);
      setSolutionText('');
      setCloseTicket(false);
      setReloadKey(value => value + 1);
    } catch (error) {
      setSolutionError(error instanceof Error ? error.message : 'No fue posible enviar la solución al usuario.');
    } finally {
      setSolutionSaving(false);
    }
  };

  const activeTicket = solutionTicket;
  const detailForModal = solutionDetail ?? null;

  return (
    <div className="supportadmin-page">
      <section className="glass-card supportadmin-card">
        <div className="card-header">
          <div>
            <div className="card-title">Correo de soporte</div>
            <div className="card-subtitle">
              Correo configurado para recibir las alertas de nuevos tickets generados por los usuarios.
            </div>
          </div>
          <span className="supportadmin-chip">Notificaciones</span>
        </div>
        {settingsLoading ? (
          <div className="supportadmin-state">Cargando configuración de soporte...</div>
        ) : (
          <form className="supportadmin-email-form" onSubmit={handleSaveEmail} noValidate>
            <label className="supportadmin-field" htmlFor="supportAdminEmail">
              <span>Correo electrónico de soporte</span>
              <input
                id="supportAdminEmail"
                type="email"
                value={supportEmail}
                placeholder="soporte@enviofacil.com"
                autoComplete="email"
                disabled={settingsSaving}
                onChange={event => {
                  setSupportEmail(event.target.value);
                  if (settingsError) setSettingsError('');
                  if (settingsSuccess) setSettingsSuccess('');
                }}
              />
              <small>Al crear un ticket, la alerta para el equipo de soporte se enviará a este correo.</small>
            </label>
            <button
              id="supportAdminSaveEmail"
              type="submit"
              className="btn btn-primary"
              disabled={settingsSaving || !supportEmail.trim()}
            >
              {settingsSaving ? 'Guardando...' : 'Guardar correo'}
            </button>
          </form>
        )}
        {settingsError && <div className="supportadmin-alert error" role="alert">{settingsError}</div>}
        {settingsSuccess && <div className="supportadmin-alert success" role="status">{settingsSuccess}</div>}
        {settings?.updated_at && (
          <div className="supportadmin-updated">
            Última actualización: {formatDateTime(settings.updated_at)}
            {settings.updated_by ? ` · ${settings.updated_by}` : ''}
          </div>
        )}
      </section>

      <section className="glass-card supportadmin-card">
        <div className="card-header">
          <div>
            <div className="card-title">Tickets generados por usuarios</div>
            <div className="card-subtitle">
              Agrupados por usuario solicitante. Usa el botón Solución para responder y notificar al usuario.
            </div>
          </div>
          <div className="supportadmin-stats">
            <span>{tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}</span>
            <span>{groups.length} {groups.length === 1 ? 'usuario' : 'usuarios'}</span>
          </div>
        </div>

        <div className="supportadmin-filters">
          <input
            id="supportAdminSearch"
            className="supportadmin-input"
            type="search"
            placeholder="Buscar por código, nodo, descripción o usuario..."
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
          <select
            id="supportAdminStatus"
            className="supportadmin-input"
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value as SupportStatus | '')}
          >
            <option value="">Todos los estados</option>
            {STATUS_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <select
            id="supportAdminScope"
            className="supportadmin-input"
            aria-label="Filtrar por alcance"
            value={scopeFilter}
            onChange={event => setScopeFilter(event.target.value as SupportScope | '')}
          >
            <option value="">Todo el alcance</option>
            <option value="process">Dentro del proceso</option>
            <option value="outside">Fuera del proceso</option>
          </select>
          <button
            id="supportAdminRefresh"
            type="button"
            className="btn btn-ghost"
            disabled={ticketsLoading}
            onClick={() => setReloadKey(value => value + 1)}
          >
            {ticketsLoading ? 'Cargando...' : 'Actualizar'}
          </button>
        </div>

        {ticketsError && <div className="supportadmin-alert error" role="alert">{ticketsError}</div>}
        {ticketsLoading && tickets.length === 0 ? (
          <div className="supportadmin-state">Cargando tickets...</div>
        ) : groups.length === 0 ? (
          <div className="supportadmin-state">
            {query || statusFilter || scopeFilter
              ? 'No hay tickets que coincidan con los filtros seleccionados.'
              : 'Aún no hay tickets de soporte generados por los usuarios.'}
          </div>
        ) : (
          <div className="supportadmin-groups">
            {groups.map(group => {
              const openCount = group.tickets.filter(t => t.status !== 'cerrado' && t.status !== 'resuelto').length;
              return (
                <section className="supportadmin-group" key={group.user.id || group.user.email}>
                  <header className="supportadmin-group-head">
                    <div className="supportadmin-avatar" aria-hidden="true">{initialsOf(group.user.name, group.user.email)}</div>
                    <div className="supportadmin-group-user">
                      <strong>{group.user.name}</strong>
                      <span>{group.user.email} · {roleLabel(group.user.role)}</span>
                    </div>
                    <div className="supportadmin-group-count">
                      <span>{group.tickets.length} {group.tickets.length === 1 ? 'ticket' : 'tickets'}</span>
                      <small>{openCount} {openCount === 1 ? 'pendiente' : 'pendientes'}</small>
                    </div>
                  </header>
                  <div className="supportadmin-ticket-list">
                    {group.tickets.map(ticket => (
                      <article className="supportadmin-ticket" key={ticket.id}>
                        <div className="supportadmin-ticket-main">
                          <div className="supportadmin-ticket-top">
                            <code>{ticket.code}</code>
                            <span className={`supportadmin-scope ${ticket.scope}`}>
                              {ticket.scope === 'process' ? 'Proceso' : 'Fuera del proceso'}
                            </span>
                            <span className={`supportadmin-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span>
                            <span className={`supportadmin-badge priority-${ticket.priority}`}>{PRIORITY_LABELS[ticket.priority]}</span>
                          </div>
                          <strong className="supportadmin-ticket-node">
                            {ticket.scope === 'process' ? ticket.process_node_label : 'Soporte fuera del proceso'}
                          </strong>
                          <p>{ticket.description}</p>
                          <div className="supportadmin-ticket-meta">
                            <span>Incidencia: {formatDateOnly(ticket.incident_date)}</span>
                            <span>Creado: {formatDateTime(ticket.created_at)}</span>
                            <span>{ticket.involved_people_count} {ticket.involved_people_count === 1 ? 'persona' : 'personas'}</span>
                            <span>{ticket.comment_count} {ticket.comment_count === 1 ? 'comentario' : 'comentarios'}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="supportadmin-solution-btn"
                          aria-label={`Solución para el ticket ${ticket.code}`}
                          onClick={() => void openSolution(ticket)}
                        >
                          Solución
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </section>

      {activeTicket && createPortal(
        <div
          className="supportadmin-solution-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeSolution();
          }}
        >
          <div
            ref={solutionDialogRef}
            className="supportadmin-solution-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="supportAdminSolutionTitle"
            tabIndex={-1}
          >
            <header className="supportadmin-solution-head">
              <div>
                <span className="supportadmin-solution-kicker">Solución de soporte</span>
                <h3 id="supportAdminSolutionTitle">Respuesta al usuario</h3>
                <p>Ticket <code>{activeTicket.code}</code> · {activeTicket.requester.name}</p>
              </div>
              <button
                type="button"
                className="supportadmin-solution-close"
                aria-label="Cerrar respuesta"
                disabled={solutionSaving}
                onClick={closeSolution}
              >
                ×
              </button>
            </header>
            <div className="supportadmin-solution-body">
              <section className="supportadmin-solution-ticket">
                <div className="supportadmin-solution-user">
                  <div className="supportadmin-avatar" aria-hidden="true">
                    {initialsOf(activeTicket.requester.name, activeTicket.requester.email)}
                  </div>
                  <div>
                    <strong>{activeTicket.requester.name}</strong>
                    <span>{activeTicket.requester.email} · {roleLabel(activeTicket.requester.role)}</span>
                  </div>
                  <div className="supportadmin-solution-badges">
                    <span className={`supportadmin-badge status-${activeTicket.status}`}>{STATUS_LABELS[activeTicket.status]}</span>
                    <span className={`supportadmin-badge priority-${activeTicket.priority}`}>{PRIORITY_LABELS[activeTicket.priority]}</span>
                  </div>
                </div>
                <div className="supportadmin-solution-context">
                  <span><strong>Nodo:</strong> {activeTicket.scope === 'process' ? activeTicket.process_node_label : 'Soporte fuera del proceso'}</span>
                  <span><strong>Incidencia:</strong> {formatDateOnly(activeTicket.incident_date)}</span>
                </div>
                <div className="supportadmin-solution-desc">
                  <span>Descripción del usuario</span>
                  <p>{detailForModal?.description || activeTicket.description}</p>
                </div>
                {solutionLoading ? (
                  <small className="supportadmin-solution-loading">Cargando información del ticket...</small>
                ) : detailForModal && detailForModal.involved_people.length > 0 ? (
                  <div className="supportadmin-solution-people">
                    <span>Personas involucradas</span>
                    <div>
                      {detailForModal.involved_people.map((person, index) => (
                        <span className="supportadmin-person-chip" key={`${person.name}-${index}`}>
                          {person.name}{person.role ? ` · ${person.role}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              <form className="supportadmin-solution-form" onSubmit={handleSendSolution}>
                <label className="supportadmin-field" htmlFor="supportAdminSolutionText">
                  <span>Respuesta / solución para el usuario <em>*</em></span>
                  <textarea
                    id="supportAdminSolutionText"
                    rows={5}
                    maxLength={4000}
                    placeholder="Escribe la solución o respuesta que recibirá el usuario..."
                    value={solutionText}
                    onChange={event => {
                      setSolutionText(event.target.value);
                      if (solutionError) setSolutionError('');
                    }}
                  />
                  <small>
                    {solutionText.length} / 4000 caracteres. Se registrará como respuesta visible y se enviará por correo a {activeTicket.requester.email}.
                  </small>
                </label>
                <label className="supportadmin-check">
                  <input
                    type="checkbox"
                    checked={closeTicket}
                    onChange={event => setCloseTicket(event.target.checked)}
                  />
                  <span>Cerrar el ticket después de enviar la solución</span>
                </label>
                <p className="supportadmin-solution-hint">
                  {closeTicket
                    ? 'El ticket quedará en estado Cerrado.'
                    : 'El ticket quedará en estado Resuelto. Podrás cerrarlo o gestionarlo nuevamente si el usuario responde.'}
                </p>
                {solutionError && <div className="supportadmin-alert error" role="alert">{solutionError}</div>}
                <div className="supportadmin-solution-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={solutionSaving}
                    onClick={closeSolution}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={solutionSaving || solutionText.trim().length < 10}
                  >
                    {solutionSaving ? 'Enviando solución...' : 'Enviar solución'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
