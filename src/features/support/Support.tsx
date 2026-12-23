import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  addSupportTicketComment,
  createSupportTicket,
  getSession,
  getSupportTicket,
  getSupportTickets,
  updateSupportTicket,
  type AuthSession,
  type SupportComment,
  type SupportHistoryEvent,
  type SupportInvolvedPerson,
  type SupportPriority,
  type SupportScope,
  type SupportStatus,
  type SupportTicketDetail,
  type SupportTicketSummary,
  type SupportTicketUpdateInput,
} from '../../services/auth';
import './support.css';

type SupportTone = 'start' | 'pickup' | 'transit' | 'success' | 'closed' | 'return' | 'danger' | 'muted';

type FlowTreeNode = {
  key: string;
  label: string;
  tone: SupportTone;
  children?: FlowTreeNode[];
};

type ProcessNodeSelection = {
  scope: 'process';
  key: string;
  label: string;
  path: string[];
  tone: SupportTone;
};

type OutsideNodeSelection = {
  scope: 'outside';
  key: null;
  label: string;
  path: string[];
  tone: SupportTone;
};

type NodeSelection = ProcessNodeSelection | OutsideNodeSelection;

type PersonDraft = {
  name: string;
  email: string;
  role: string;
};

type SupportDraft = {
  description: string;
  incidentDate: string;
  people: PersonDraft[];
};

const STATUS_OPTIONS: Array<{ value: SupportStatus; label: string }> = [
  { value: 'abierto', label: 'Abierto' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'resuelto', label: 'Resuelto' },
  { value: 'cerrado', label: 'Cerrado' },
];

const PRIORITY_OPTIONS: Array<{ value: SupportPriority; label: string }> = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' },
  { value: 'critica', label: 'Crítica' },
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

const EMAIL_STATUS_LABELS: Record<string, string> = {
  sent: 'Notificaciones enviadas',
  partial: 'Notificación parcial',
  failed: 'No se pudo enviar el correo',
  pending: 'Pendiente de envío',
};

const HISTORY_LABELS: Record<string, string> = {
  created: 'Ticket creado',
  status: 'Estado actualizado',
  priority: 'Prioridad actualizada',
  assignment: 'Asignación actualizada',
  comment: 'Comentario agregado',
};

const ROLE_LABELS: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
  administrador: 'Administrador',
  admin: 'Administrador',
};

const FLOW_TREE: FlowTreeNode[] = [
  {
    key: 'SELECCION',
    label: 'Selección del tipo de envío',
    tone: 'start',
    children: [
      {
        key: 'CREACION',
        label: 'Creación del envío',
        tone: 'pickup',
        children: [
          {
            key: 'EN_PUJA',
            label: 'En puja',
            tone: 'start',
            children: [
              {
                key: 'PENDIENTE_RECOGIDA',
                label: 'Pendiente de recogida',
                tone: 'pickup',
                children: [
                  {
                    key: 'EN_TRANSITO',
                    label: 'En tránsito',
                    tone: 'transit',
                    children: [
                      {
                        key: 'ENTREGADO',
                        label: 'Entregado',
                        tone: 'success',
                        children: [
                          { key: 'CERRADO', label: 'Cerrado', tone: 'closed' },
                        ],
                      },
                      {
                        key: 'DEVOLUCION',
                        label: 'Devolución',
                        tone: 'return',
                        children: [
                          {
                            key: 'DEVOLUCION_EN_TRANSITO',
                            label: 'Devolución en tránsito',
                            tone: 'return',
                            children: [
                              {
                                key: 'DEVOLUCION_RECIBIDA',
                                label: 'Devolución recibida',
                                tone: 'success',
                                children: [
                                  { key: 'CERRADO', label: 'Cerrado', tone: 'closed' },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                      { key: 'INCIDENTE', label: 'Incidente', tone: 'danger' },
                      { key: 'NO_ENTREGADO', label: 'No entregado', tone: 'muted' },
                    ],
                  },
                ],
              },
            ],
          },
          { key: 'VENCIDO', label: 'Vencido', tone: 'muted' },
          { key: 'CANCELADA', label: 'Cancelada', tone: 'muted' },
        ],
      },
    ],
  },
];

function roleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[String(role || '').trim().toLowerCase()] ?? (role || 'Usuario');
}

function todayInputValue(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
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

function isAdminSession(session: AuthSession | null): boolean {
  if (!session) return false;
  const role = String(session.user.role || '').trim().toLowerCase();
  return Boolean(session.user.is_admin) || role === 'administrador' || role === 'admin';
}

function SupportTreeNodes({
  nodes,
  path,
  onSelect,
}: {
  nodes: FlowTreeNode[];
  path: string[];
  onSelect: (selection: NodeSelection) => void;
}) {
  return (
    <ul className={`support-tree${path.length === 0 ? ' support-tree-root' : ''}`} role="tree">
      {nodes.map(node => {
        const nextPath = [...path, node.label];
        const selection: ProcessNodeSelection = {
          scope: 'process',
          key: node.key,
          label: node.label,
          path: nextPath,
          tone: node.tone,
        };
        return (
          <li
            key={`${path.join('/')}/${node.key}`}
            role="treeitem"
            aria-expanded={node.children && node.children.length > 0 ? true : undefined}
          >
            <button
              type="button"
              className={`support-node-btn tone-${node.tone}`}
              onClick={() => onSelect(selection)}
            >
              <span className="support-node-dot" aria-hidden="true" />
              <span className="support-node-copy">
                <code>{node.key}</code>
                <strong>{node.label}</strong>
              </span>
              <span className="support-node-action">Generar ticket</span>
            </button>
            {node.children && node.children.length > 0 && (
              <SupportTreeNodes nodes={node.children} path={nextPath} onSelect={onSelect} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SupportTreeView({ onSelect }: { onSelect: (selection: NodeSelection) => void }) {
  return (
    <div className="support-new-tab">
      <div className="support-intro-card">
        <span className="support-intro-kicker">Ticket dentro del proceso</span>
        <h4>¿En qué nodo del proceso ocurrió?</h4>
        <p>
          Selecciona el nodo del flujo del envío para generar un ticket con su información como encabezado.
          Cada botón abre el formulario del ticket.
        </p>
      </div>

      <div className="support-tree-card">
        <div className="support-tree-title">
          <span>Árbol del proceso del envío</span>
          <small>Haz clic en un nodo para generar el ticket</small>
        </div>
        <SupportTreeNodes nodes={FLOW_TREE} path={[]} onSelect={onSelect} />
      </div>

      <div className="support-outside-card">
        <div>
          <span className="support-outside-kicker">¿No pertenece al flujo del envío?</span>
          <h4>Soporte fuera del proceso</h4>
          <p>
            Reporta un inconveniente con tu cuenta, acceso, configuración u otro tema que no corresponde
            a un nodo del proceso del envío.
          </p>
        </div>
        <button
          type="button"
          className="support-outside-btn"
          onClick={() => onSelect({
            scope: 'outside',
            key: null,
            label: 'Soporte fuera del proceso',
            path: [],
            tone: 'muted',
          })}
        >
          Generar ticket
        </button>
      </div>
    </div>
  );
}

function SupportTicketForm({
  selection,
  session,
  onCancel,
  onCreated,
}: {
  selection: NodeSelection;
  session: AuthSession;
  onCancel: () => void;
  onCreated: (ticket: SupportTicketDetail) => void;
}) {
  const today = todayInputValue();
  const [description, setDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState(today);
  const [people, setPeople] = useState<PersonDraft[]>(() => [{
    name: session.user.name || '',
    email: session.user.email || '',
    role: roleLabel(session.user.role),
  }]);
  const [fieldErrors, setFieldErrors] = useState<{ description?: string; incidentDate?: string; people?: string }>({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updatePerson = (index: number, field: keyof PersonDraft, value: string) => {
    setPeople(current => current.map((person, position) => (
      position === index ? { ...person, [field]: value } : person
    )));
    if (fieldErrors.people) setFieldErrors(current => ({ ...current, people: undefined }));
  };

  const addPerson = () => {
    setPeople(current => [...current, { name: '', email: '', role: '' }]);
  };

  const removePerson = (index: number) => {
    setPeople(current => (current.length <= 1 ? current : current.filter((_, position) => position !== index)));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: typeof fieldErrors = {};
    const descriptionValue = description.trim();
    if (descriptionValue.length < 10) {
      nextErrors.description = 'Describe la inquietud o inconveniente con al menos 10 caracteres.';
    }
    if (!incidentDate) {
      nextErrors.incidentDate = 'Selecciona la fecha del inconveniente.';
    } else if (incidentDate > today) {
      nextErrors.incidentDate = 'La fecha del inconveniente no puede ser futura.';
    }
    const cleanedPeople = people
      .map(person => ({ name: person.name.trim(), email: person.email.trim(), role: person.role.trim() }))
      .filter(person => person.name || person.email || person.role);
    if (cleanedPeople.length === 0 || cleanedPeople.some(person => person.name.length < 2)) {
      nextErrors.people = 'Agrega al menos una persona involucrada con su nombre completo.';
    } else if (cleanedPeople.some(person => person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email))) {
      nextErrors.people = 'Revisa el correo de las personas involucradas.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setApiError('');
    try {
      const created = await createSupportTicket(session, {
        scope: selection.scope,
        process_node: selection.scope === 'process' ? selection.key : null,
        description: descriptionValue,
        incident_date: incidentDate,
        involved_people: cleanedPeople.map<SupportInvolvedPerson>(person => ({
          name: person.name,
          email: person.email || null,
          role: person.role || null,
        })),
      });
      onCreated(created);
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'No fue posible generar el ticket de soporte.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="support-form" onSubmit={handleSubmit} noValidate>
      <button type="button" className="support-back-btn" onClick={onCancel}>
        ← Volver al árbol del proceso
      </button>

      <div className={`support-node-banner tone-${selection.tone}`}>
        <div className="support-node-banner-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16v6a2 2 0 0 0 0 4v6H4v-6a2 2 0 0 0 0-4z" />
            <path d="M12 8v8" />
          </svg>
        </div>
        <div className="support-node-banner-copy">
          <span className="support-node-banner-kicker">
            {selection.scope === 'process' ? 'Ticket asociado al proceso del envío' : 'Ticket fuera del proceso'}
          </span>
          <h4>{selection.label}</h4>
          {selection.scope === 'process' ? (
            <p className="support-node-path">
              <code>{selection.key}</code>
              <span>{selection.path.join(' → ')}</span>
            </p>
          ) : (
            <p>El ticket no estará asociado a un nodo del flujo del envío.</p>
          )}
        </div>
      </div>

      <label className={`support-field support-field-wide${fieldErrors.description ? ' has-error' : ''}`}>
        <span>Descripción de la inquietud o inconveniente <em>*</em></span>
        <textarea
          id="supportDescription"
          className="support-input support-textarea"
          rows={5}
          maxLength={4000}
          placeholder="Describe qué ocurrió, en qué momento y qué necesitas solucionar..."
          value={description}
          onChange={event => {
            setDescription(event.target.value);
            if (fieldErrors.description) setFieldErrors(current => ({ ...current, description: undefined }));
          }}
        />
        <small className="support-field-hint">{description.length} / 4000 caracteres</small>
        {fieldErrors.description && <small className="support-field-error">{fieldErrors.description}</small>}
      </label>

      <label className={`support-field${fieldErrors.incidentDate ? ' has-error' : ''}`}>
        <span>Fecha del inconveniente <em>*</em></span>
        <input
          id="supportIncidentDate"
          className="support-input"
          type="date"
          max={today}
          value={incidentDate}
          onChange={event => {
            setIncidentDate(event.target.value);
            if (fieldErrors.incidentDate) setFieldErrors(current => ({ ...current, incidentDate: undefined }));
          }}
        />
        {fieldErrors.incidentDate && <small className="support-field-error">{fieldErrors.incidentDate}</small>}
      </label>

      <div className={`support-people-section${fieldErrors.people ? ' has-error' : ''}`}>
        <div className="support-people-head">
          <div>
            <strong>Personas involucradas <em>*</em></strong>
            <small>Agrega a las personas que participaron o están relacionadas con la situación.</small>
          </div>
          <button type="button" className="support-add-person" onClick={addPerson}>
            + Agregar persona
          </button>
        </div>
        <div className="support-people-list">
          {people.map((person, index) => (
            <div className="support-person-row" key={index}>
              <label>
                <span>Nombre</span>
                <input
                  className="support-input"
                  value={person.name}
                  placeholder="Nombre completo"
                  onChange={event => updatePerson(index, 'name', event.target.value)}
                />
              </label>
              <label>
                <span>Correo</span>
                <input
                  className="support-input"
                  type="email"
                  value={person.email}
                  placeholder="correo@ejemplo.com (opcional)"
                  onChange={event => updatePerson(index, 'email', event.target.value)}
                />
              </label>
              <label>
                <span>Rol o relación</span>
                <input
                  className="support-input"
                  value={person.role}
                  placeholder="Remitente, transportista, receptor..."
                  onChange={event => updatePerson(index, 'role', event.target.value)}
                />
              </label>
              <button
                type="button"
                className="support-remove-person"
                aria-label={`Quitar persona ${index + 1}`}
                title="Quitar persona"
                disabled={people.length <= 1}
                onClick={() => removePerson(index)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {fieldErrors.people && <small className="support-field-error">{fieldErrors.people}</small>}
      </div>

      {apiError && <div className="support-alert support-alert-error" role="alert">{apiError}</div>}

      <div className="support-form-actions">
        <button type="button" className="support-btn support-btn-ghost" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
        <button type="submit" className="support-btn support-btn-primary" disabled={submitting}>
          {submitting ? 'Generando ticket...' : 'Generar ticket'}
        </button>
      </div>
    </form>
  );
}

function SupportDetailBadges({ ticket }: { ticket: SupportTicketSummary }) {
  return (
    <div className="support-badges">
      <span className={`support-status-badge status-${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span>
      <span className={`support-priority-badge priority-${ticket.priority}`}>{PRIORITY_LABELS[ticket.priority]}</span>
    </div>
  );
}

function SupportCommentsList({ comments }: { comments: SupportComment[] }) {
  if (comments.length === 0) {
    return <p className="support-empty-inline">Aún no hay comentarios en este ticket.</p>;
  }
  return (
    <div className="support-comments-list">
      {comments.map(comment => (
        <article key={comment.id} className={`support-comment${comment.is_internal ? ' is-internal' : ''}`}>
          <div className="support-comment-head">
            <div>
              <strong>{comment.author_name}</strong>
              <span>{roleLabel(comment.author_role)}</span>
            </div>
            <div className="support-comment-meta">
              {comment.is_internal && <span className="support-internal-badge">Nota interna</span>}
              <time dateTime={comment.created_at}>{formatDateTime(comment.created_at)}</time>
            </div>
          </div>
          <p>{comment.body}</p>
        </article>
      ))}
    </div>
  );
}

function SupportHistoryList({ history }: { history: SupportHistoryEvent[] }) {
  if (history.length === 0) {
    return <p className="support-empty-inline">Sin movimientos registrados.</p>;
  }
  return (
    <ol className="support-history-list">
      {history.map(event => (
        <li key={event.id}>
          <span className="support-history-dot" aria-hidden="true" />
          <div>
            <div className="support-history-top">
              <strong>{HISTORY_LABELS[event.event_type] ?? event.event_type}</strong>
              <time dateTime={event.created_at}>{formatDateTime(event.created_at)}</time>
            </div>
            {(event.from_value || event.to_value) && (
              <div className="support-history-change">
                {event.from_value && <span>{event.from_value}</span>}
                {event.from_value && <span aria-hidden="true">→</span>}
                {event.to_value && <strong>{event.to_value}</strong>}
              </div>
            )}
            <p>{event.detail || `Realizado por ${event.actor_name}`}</p>
            <small>{event.actor_name}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

function SupportTicketDetailView({
  detail,
  session,
  isAdmin,
  onBack,
  onUpdated,
}: {
  detail: SupportTicketDetail;
  session: AuthSession;
  isAdmin: boolean;
  onBack: () => void;
  onUpdated: (detail: SupportTicketDetail) => void;
}) {
  const [status, setStatus] = useState<SupportStatus>(detail.status);
  const [priority, setPriority] = useState<SupportPriority>(detail.priority);
  const [comment, setComment] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setStatus(detail.status);
    setPriority(detail.priority);
  }, [detail.id, detail.status, detail.priority]);

  const applyUpdate = async (payload: SupportTicketUpdateInput, successMessage: string, busyKey = 'update') => {
    if (busy) return;
    setBusy(busyKey);
    setError('');
    setMessage('');
    try {
      const updated = await updateSupportTicket(session, detail.id, payload);
      onUpdated(updated);
      setMessage(successMessage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible actualizar el ticket.');
    } finally {
      setBusy(null);
    }
  };

  const handleAdminUpdate = async () => {
    if (status === detail.status && priority === detail.priority) return;
    await applyUpdate({ status, priority }, 'Ticket actualizado correctamente.');
  };

  const handleAssign = async () => {
    const assignedToMe = detail.assigned_to?.id === session.user.id;
    await applyUpdate(
      { assigned_to_id: assignedToMe ? null : session.user.id },
      assignedToMe ? 'Asignación liberada.' : 'Ticket asignado a tu usuario.',
      'assign',
    );
  };

  const handleComment = async (event: FormEvent) => {
    event.preventDefault();
    const body = comment.trim();
    if (body.length < 2 || busy) return;
    setBusy('comment');
    setError('');
    setMessage('');
    try {
      const updated = await addSupportTicketComment(session, detail.id, {
        body,
        is_internal: isAdmin && isInternal,
      });
      onUpdated(updated);
      setComment('');
      setIsInternal(false);
      setMessage('Comentario agregado correctamente.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible agregar el comentario.');
    } finally {
      setBusy(null);
    }
  };

  const assignedToMe = detail.assigned_to?.id === session.user.id;
  const requesterCanReopen = detail.status === 'resuelto' || detail.status === 'cerrado';

  return (
    <div className="support-detail">
      <div className="support-detail-top">
        <button type="button" className="support-back-btn" onClick={onBack}>
          ← Volver a tickets
        </button>
        <div className="support-detail-code">
          <code>{detail.code}</code>
          <SupportDetailBadges ticket={detail} />
        </div>
      </div>

      <div className={`support-node-banner tone-${detail.scope === 'process' ? 'start' : 'muted'}`}>
        <div className="support-node-banner-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16v6a2 2 0 0 0 0 4v6H4v-6a2 2 0 0 0 0-4z" />
            <path d="M12 8v8" />
          </svg>
        </div>
        <div className="support-node-banner-copy">
          <span className="support-node-banner-kicker">
            {detail.scope === 'process' ? 'Ticket del proceso del envío' : 'Soporte fuera del proceso'}
          </span>
          <h4>{detail.scope === 'process' ? detail.process_node_label : 'Soporte fuera del proceso'}</h4>
          {detail.scope === 'process' && <p className="support-node-path"><code>{detail.process_node}</code></p>}
        </div>
      </div>

      {message && <div className="support-alert support-alert-success" role="status">{message}</div>}
      {error && <div className="support-alert support-alert-error" role="alert">{error}</div>}
      {detail.email_status === 'failed' && (
        <div className="support-alert support-alert-warning" role="status">
          El ticket se creó, pero no se pudieron enviar los correos de notificación. {detail.email_error || 'Revisa la configuración de correo.'}
        </div>
      )}
      {detail.email_status === 'partial' && (
        <div className="support-alert support-alert-warning" role="status">
          Solo se envió una parte de las notificaciones del ticket. {detail.email_error || ''}
        </div>
      )}

      <div className="support-info-grid">
        <div className="support-info-card">
          <span>Solicitante</span>
          <strong>{detail.requester.name}</strong>
          <small>{detail.requester.email} · {roleLabel(detail.requester.role)}</small>
        </div>
        <div className="support-info-card">
          <span>Fecha del inconveniente</span>
          <strong>{formatDateOnly(detail.incident_date)}</strong>
          <small>Creado el {formatDateTime(detail.created_at)}</small>
        </div>
        <div className="support-info-card">
          <span>Asignado a</span>
          <strong>{detail.assigned_to?.name || 'Sin asignar'}</strong>
          <small>{detail.assigned_to?.email || 'Sin administrador asignado'}</small>
        </div>
        <div className="support-info-card">
          <span>Notificaciones</span>
          <strong>{EMAIL_STATUS_LABELS[detail.email_status] || detail.email_status}</strong>
          <small>{detail.admin_notified_at ? `Administrador notificado ${formatDateTime(detail.admin_notified_at)}` : 'Administrador sin notificar'}</small>
        </div>
      </div>

      <section className="support-detail-section">
        <div className="support-detail-section-title">
          <h5>Descripción de la inquietud</h5>
        </div>
        <p className="support-description-text">{detail.description}</p>
      </section>

      <section className="support-detail-section">
        <div className="support-detail-section-title">
          <h5>Personas involucradas</h5>
          <span className="support-section-count">{detail.involved_people.length}</span>
        </div>
        <div className="support-people-chips">
          {detail.involved_people.map((person, index) => (
            <div className="support-person-chip" key={`${person.name}-${index}`}>
              <strong>{person.name}</strong>
              <span>{person.role || 'Sin rol especificado'}</span>
              {person.email && <small>{person.email}</small>}
            </div>
          ))}
        </div>
      </section>

      {isAdmin ? (
        <section className="support-manage-card">
          <div className="support-detail-section-title">
            <h5>Gestión del ticket</h5>
            <span className="support-manage-role">Administrador</span>
          </div>
          <div className="support-manage-grid">
            <label className="support-field">
              <span>Estado</span>
              <select className="support-input" value={status} onChange={event => setStatus(event.target.value as SupportStatus)}>
                {STATUS_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="support-field">
              <span>Prioridad</span>
              <select className="support-input" value={priority} onChange={event => setPriority(event.target.value as SupportPriority)}>
                {PRIORITY_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <div className="support-manage-actions">
              <button
                type="button"
                className="support-btn support-btn-primary"
                disabled={Boolean(busy) || (status === detail.status && priority === detail.priority)}
                onClick={() => void handleAdminUpdate()}
              >
                {busy === 'update' ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                className="support-btn support-btn-ghost"
                disabled={Boolean(busy)}
                onClick={() => void handleAssign()}
              >
                {busy === 'assign' ? 'Asignando...' : assignedToMe ? 'Liberar asignación' : 'Asignarme el ticket'}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="support-requester-actions">
          {requesterCanReopen ? (
            <button
              type="button"
              className="support-btn support-btn-ghost"
              disabled={Boolean(busy)}
              onClick={() => void applyUpdate({ status: 'abierto' }, 'Ticket reabierto correctamente.', 'status')}
            >
              {busy === 'status' ? 'Reabriendo...' : 'Reabrir ticket'}
            </button>
          ) : (
            <button
              type="button"
              className="support-btn support-btn-ghost"
              disabled={Boolean(busy)}
              onClick={() => void applyUpdate({ status: 'cerrado' }, 'Ticket cerrado correctamente.', 'status')}
            >
              {busy === 'status' ? 'Cerrando...' : 'Cerrar ticket'}
            </button>
          )}
        </div>
      )}

      <div className="support-detail-columns">
        <section className="support-detail-section">
          <div className="support-detail-section-title">
            <h5>Comentarios</h5>
            <span className="support-section-count">{detail.comments.length}</span>
          </div>
          <SupportCommentsList comments={detail.comments} />
          {!isAdmin && detail.status === 'cerrado' ? (
            <p className="support-empty-inline">El ticket está cerrado. Reábrelo para agregar más comentarios.</p>
          ) : (
            <form className="support-comment-form" onSubmit={handleComment}>
              <textarea
                className="support-input support-textarea"
                rows={3}
                maxLength={4000}
                placeholder={isAdmin ? 'Escribe una respuesta o nota de seguimiento...' : 'Escribe un comentario para el equipo de soporte...'}
                value={comment}
                onChange={event => setComment(event.target.value)}
              />
              <div className="support-comment-actions">
                {isAdmin && (
                  <label className="support-check">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={event => setIsInternal(event.target.checked)}
                    />
                    <span>Nota interna (no visible para el solicitante)</span>
                  </label>
                )}
                <button
                  type="submit"
                  className="support-btn support-btn-primary"
                  disabled={Boolean(busy) || comment.trim().length < 2}
                >
                  {busy === 'comment' ? 'Enviando...' : 'Agregar comentario'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="support-detail-section">
          <div className="support-detail-section-title">
            <h5>Historial del ticket</h5>
          </div>
          <SupportHistoryList history={detail.history} />
        </section>
      </div>
    </div>
  );
}

function SupportTicketsListView({
  tickets,
  loading,
  error,
  isAdmin,
  query,
  statusFilter,
  scopeFilter,
  detailLoading,
  detailError,
  onQueryChange,
  onStatusChange,
  onScopeChange,
  onRefresh,
  onOpen,
}: {
  tickets: SupportTicketSummary[];
  loading: boolean;
  error: string;
  isAdmin: boolean;
  query: string;
  statusFilter: SupportStatus | '';
  scopeFilter: SupportScope | '';
  detailLoading: boolean;
  detailError: string;
  onQueryChange: (value: string) => void;
  onStatusChange: (value: SupportStatus | '') => void;
  onScopeChange: (value: SupportScope | '') => void;
  onRefresh: () => void;
  onOpen: (ticketId: string) => void;
}) {
  return (
    <div className="support-tickets-view">
      <div className="support-list-toolbar">
        <input
          className="support-input support-search"
          type="search"
          placeholder="Buscar por código, nodo, descripción o solicitante..."
          value={query}
          onChange={event => onQueryChange(event.target.value)}
        />
        <select
          className="support-input support-filter"
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={event => onStatusChange(event.target.value as SupportStatus | '')}
        >
          <option value="">Todos los estados</option>
          {STATUS_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <select
          className="support-input support-filter"
          aria-label="Filtrar por alcance"
          value={scopeFilter}
          onChange={event => onScopeChange(event.target.value as SupportScope | '')}
        >
          <option value="">Todo el alcance</option>
          <option value="process">Dentro del proceso</option>
          <option value="outside">Fuera del proceso</option>
        </select>
        <button type="button" className="support-refresh-btn" onClick={onRefresh} disabled={loading}>
          {loading ? 'Cargando...' : 'Actualizar'}
        </button>
      </div>

      <div className="support-list-summary">
        <span>{isAdmin ? 'Todos los tickets del sistema' : 'Tickets generados por tu cuenta'}</span>
        <strong>{tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}</strong>
      </div>

      {detailError && <div className="support-alert support-alert-error" role="alert">{detailError}</div>}
      {error && <div className="support-alert support-alert-error" role="alert">{error}</div>}
      {detailLoading ? (
        <div className="support-empty-card">Cargando detalle del ticket...</div>
      ) : loading && tickets.length === 0 ? (
        <div className="support-empty-card">Cargando tickets...</div>
      ) : tickets.length === 0 ? (
        <div className="support-empty-card">
          {query || statusFilter || scopeFilter
            ? 'No hay tickets que coincidan con los filtros seleccionados.'
            : isAdmin
              ? 'Aún no hay tickets de soporte registrados en el sistema.'
              : 'Aún no has generado tickets de soporte. Usa la pestaña Nuevo ticket para crear uno.'}
        </div>
      ) : (
        <div className="support-ticket-list">
          {tickets.map(ticket => (
            <button
              type="button"
              key={ticket.id}
              className="support-ticket-card"
              onClick={() => onOpen(ticket.id)}
            >
              <div className="support-ticket-card-top">
                <div className="support-ticket-code-row">
                  <code>{ticket.code}</code>
                  <span className={`support-scope-badge ${ticket.scope}`}>
                    {ticket.scope === 'process' ? 'Proceso' : 'Fuera del proceso'}
                  </span>
                </div>
                <SupportDetailBadges ticket={ticket} />
              </div>
              <strong className="support-ticket-node">
                {ticket.scope === 'process' ? ticket.process_node_label : 'Soporte fuera del proceso'}
              </strong>
              <p className="support-ticket-preview">{ticket.description}</p>
              <div className="support-ticket-meta">
                {isAdmin && <span>{ticket.requester.name} · {roleLabel(ticket.requester.role)}</span>}
                <span>Incidencia: {formatDateOnly(ticket.incident_date)}</span>
                <span>{ticket.involved_people_count} {ticket.involved_people_count === 1 ? 'persona' : 'personas'}</span>
                <span>{ticket.comment_count} {ticket.comment_count === 1 ? 'comentario' : 'comentarios'}</span>
                <span>Creado: {formatDateTime(ticket.created_at)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type SupportProps = {
  open: boolean;
  onClose: () => void;
};

export default function Support({ open, onClose }: SupportProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const session = useMemo(() => (open ? getSession() : null), [open]);
  const isAdmin = isAdminSession(session);
  const [tab, setTab] = useState<'new' | 'tickets'>('new');
  const [selectedNode, setSelectedNode] = useState<NodeSelection | null>(null);
  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<SupportStatus | ''>('');
  const [scopeFilter, setScopeFilter] = useState<SupportScope | ''>('');
  const [detail, setDetail] = useState<SupportTicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'info'; text: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setTab('new');
    setSelectedNode(null);
    setTickets([]);
    setTicketsLoading(false);
    setTicketsError('');
    setQuery('');
    setStatusFilter('');
    setScopeFilter('');
    setDetail(null);
    setDetailLoading(false);
    setDetailError('');
    setNotice(null);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  const loadTickets = useCallback(async () => {
    if (!session) return;
    setTicketsLoading(true);
    setTicketsError('');
    try {
      const items = await getSupportTickets(session, {
        status: statusFilter,
        scope: scopeFilter,
        query,
      });
      setTickets(items);
    } catch (error) {
      setTicketsError(error instanceof Error ? error.message : 'No fue posible cargar los tickets de soporte.');
    } finally {
      setTicketsLoading(false);
    }
  }, [session, statusFilter, scopeFilter, query]);

  useEffect(() => {
    if (!open || tab !== 'tickets' || detail || !session) return undefined;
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
            setTicketsError(error instanceof Error ? error.message : 'No fue posible cargar los tickets de soporte.');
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
  }, [open, tab, detail, session, statusFilter, scopeFilter, query, reloadKey]);

  const switchTab = (next: 'new' | 'tickets') => {
    setTab(next);
    setSelectedNode(null);
    setDetail(null);
    setDetailError('');
    setNotice(null);
  };

  const openTicket = async (ticketId: string) => {
    if (!session) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const data = await getSupportTicket(session, ticketId);
      setDetail(data);
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : 'No fue posible cargar el ticket.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreated = (ticket: SupportTicketDetail) => {
    setSelectedNode(null);
    setTab('tickets');
    setDetail(ticket);
    setDetailError('');
    setTicketsError('');
    setReloadKey(value => value + 1);
    if (ticket.email_status === 'sent') {
      setNotice({
        type: 'success',
        text: `Ticket ${ticket.code} generado. Enviamos la confirmación a tu correo y la alerta al administrador.`,
      });
    } else {
      setNotice({
        type: 'info',
        text: `Ticket ${ticket.code} generado. ${ticket.email_status === 'partial'
          ? 'Solo se envió una parte de las notificaciones por correo.'
          : 'No se pudieron enviar los correos de notificación.'}`,
      });
    }
  };

  const handleTicketUpdated = (updated: SupportTicketDetail) => {
    setDetail(updated);
  };

  if (!open) return null;

  return createPortal(
    <div
      className="support-overlay"
      data-component="support"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="support-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="supportTitle"
        aria-describedby="supportSubtitle"
        tabIndex={-1}
      >
        <header className="support-head">
          <div className="support-head-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4h16v6a2 2 0 0 0 0 4v6H4v-6a2 2 0 0 0 0-4z" />
              <path d="M12 8v8" />
              <path d="M8 10h8M8 14h5" />
            </svg>
          </div>
          <div className="support-heading">
            <span className="support-eyebrow">Ayuda</span>
            <h3 id="supportTitle">Soporte técnico</h3>
            <p id="supportSubtitle">Genera tickets asociados al proceso del envío y gestiona su seguimiento.</p>
          </div>
          <button type="button" className="support-close" aria-label="Cerrar soporte técnico" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="support-tabs" role="tablist" aria-label="Secciones de soporte">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'new'}
            className={`support-tab${tab === 'new' ? ' is-active' : ''}`}
            onClick={() => switchTab('new')}
          >
            Nuevo ticket
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tickets'}
            className={`support-tab${tab === 'tickets' ? ' is-active' : ''}`}
            onClick={() => switchTab('tickets')}
          >
            {isAdmin ? 'Todos los tickets' : 'Mis tickets'}
          </button>
        </div>

        <div className="support-body">
          {!session ? (
            <div className="support-empty-card">No hay una sesión activa para gestionar tickets de soporte.</div>
          ) : tab === 'new' ? (
            selectedNode ? (
              <SupportTicketForm
                key={`${selectedNode.scope}-${selectedNode.key ?? 'outside'}`}
                selection={selectedNode}
                session={session}
                onCancel={() => setSelectedNode(null)}
                onCreated={handleCreated}
              />
            ) : (
              <SupportTreeView onSelect={setSelectedNode} />
            )
          ) : detail ? (
            <>
              {notice && (
                <div className={`support-alert support-alert-${notice.type}`} role="status">{notice.text}</div>
              )}
              <SupportTicketDetailView
                detail={detail}
                session={session}
                isAdmin={isAdmin}
                onBack={() => {
                  setDetail(null);
                  setNotice(null);
                  setDetailError('');
                }}
                onUpdated={handleTicketUpdated}
              />
            </>
          ) : (
            <SupportTicketsListView
              tickets={tickets}
              loading={ticketsLoading}
              error={ticketsError}
              isAdmin={isAdmin}
              query={query}
              statusFilter={statusFilter}
              scopeFilter={scopeFilter}
              detailLoading={detailLoading}
              detailError={detailError}
              onQueryChange={setQuery}
              onStatusChange={setStatusFilter}
              onScopeChange={setScopeFilter}
              onRefresh={() => void loadTickets()}
              onOpen={ticketId => void openTicket(ticketId)}
            />
          )}
        </div>

        <footer className="support-footer">
          <button type="button" className="support-footer-btn" onClick={onClose}>
            Cerrar
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
