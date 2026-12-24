import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ActorRatingModal from '../../ratings/components/ActorRatingModal';
import FullscreenPhotoViewer from '../../../shared/media/FullscreenPhotoViewer';
import {
  clearSession,
  getSession,
  getShipmentAttachmentFile,
  getShipmentReceipt,
  getShipmentReceiptPdf,
  type AuthSession,
  type ReceiptActor,
  type ShipmentAttachment,
  type ShipmentRatingResult,
  type ShipmentReceipt,
} from '../../../services/auth';
import './confirmacion-exitosa.css';

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'En puja',
  PENDIENTE_RECOGIDA: 'Pendiente de recogida',
  EN_TRANSITO: 'En tránsito',
  DEVOLUCION: 'En devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  ENTREGADO: 'Entregado',
  CANCELADA: 'Cancelada',
};

const ROLE_LABELS: Record<ReceiptActor['role'], string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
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

const COMMISSION_EVENT_LABELS: Record<string, string> = {
  pickup: 'Recogida',
  delivery: 'Entrega',
  vas: 'Uso VAS',
};

const VAS_SERVICE_LABELS: Record<string, string> = {
  tracking: 'Tracking del envío',
  documents: 'Gestión de documentos adjuntos',
  evidence: 'Evidencia de envío',
};

const COMMISSION_ACCOUNT_STATUS_LABELS: Record<string, string> = {
  active: 'Cuenta activa',
  suspended: 'Cuenta suspendida',
  closed: 'Cuenta cerrada',
};

const COMMISSION_TARIFF_TYPE_LABELS: Record<string, string> = {
  fijo: 'Tarifa fija',
  porcentaje: 'Porcentaje del flete',
  por_envio: 'Tarifa por envío',
  mensual: 'Tarifa mensual',
};

const DOCUMENT_KIND_LABELS: Record<string, string> = {
  factura: 'Factura',
  remision: 'Remisión',
  nota_credito: 'Nota Crédito',
  otro: 'Otro',
};

function isDocumentAttachment(attachment: ShipmentAttachment): boolean {
  return attachment.kind in DOCUMENT_KIND_LABELS;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'No registrada';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No registrada';
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMoney(value: string | number | null | undefined, currency = 'COP'): string {
  if (value == null || value === '') return 'No registrado';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'No registrado';
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: currency || 'COP',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('es-CO')}`;
  }
}

function formatNumber(value: string | number | null | undefined, suffix: string): string {
  if (value == null || value === '') return 'No registrado';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'No registrado';
  return `${number.toLocaleString('es-CO', { maximumFractionDigits: 2 })} ${suffix}`;
}

function shortId(value: string): string {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-8)}` : value;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type AttachmentProps = {
  session: AuthSession;
  shipmentId: string;
  attachment: ShipmentAttachment;
  compact?: boolean;
  canDownload?: boolean;
  canAccessFile?: boolean;
  onPreview?: (url: string, label: string) => void;
};

function AttachmentCard({
  session,
  shipmentId,
  attachment,
  compact = false,
  canDownload = false,
  canAccessFile = true,
  onPreview,
}: AttachmentProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [failed, setFailed] = useState(false);
  const isImage = attachment.content_type.startsWith('image/') || attachment.kind === 'firma' || attachment.kind === 'foto';
  const label = attachment.kind === 'firma'
    ? 'Firma del receptor'
    : attachment.kind === 'foto'
      ? 'Foto de entrega'
      : DOCUMENT_KIND_LABELS[attachment.kind] ?? 'Documento';
  const filename = attachment.original_name || attachment.stored_name;

  useEffect(() => {
    if (!isImage || !canAccessFile) return;
    let active = true;
    let objectUrl: string | null = null;
    getShipmentAttachmentFile(session, shipmentId, attachment.id)
      .then(blob => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, canAccessFile, isImage, session, shipmentId]);

  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const blob = await getShipmentAttachmentFile(session, shipmentId, attachment.id);
      downloadBlob(blob, filename);
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : 'No fue posible descargar el archivo.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <article className={`receipt-attachment${compact ? ' compact' : ''}`}>
      <div className="receipt-attachment-preview">
        {isImage && canAccessFile && previewUrl ? (
          onPreview ? (
            <button
              type="button"
              className="receipt-attachment-preview-button"
              onClick={() => onPreview(previewUrl, label)}
              aria-label={`Ver ${label} en pantalla completa`}
              title="Ver en pantalla completa"
            >
              <img src={previewUrl} alt={label} />
            </button>
          ) : (
            <img src={previewUrl} alt={label} />
          )
        ) : isImage && canAccessFile && !failed ? (
          <span className="receipt-attachment-loader" aria-label="Cargando vista previa" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
        )}
      </div>
      <div className="receipt-attachment-info">
        <strong>{label}</strong>
        <span>{filename}</span>
        <span>{Math.max(1, Math.round(attachment.size_bytes / 1024))} KB</span>
        {downloadError && <span className="receipt-attachment-error" role="alert">{downloadError}</span>}
      </div>
      {canDownload && (
        <button
          type="button"
          className="receipt-attachment-download"
          onClick={() => void download()}
          disabled={downloading}
          aria-label={`Descargar ${filename}`}
        >
          {downloading ? 'Descargando…' : 'Descargar'}
        </button>
      )}
    </article>
  );
}

type ActorCardProps = {
  actor: ReceiptActor;
  currentUserId: string;
  onRate: (actor: ReceiptActor) => void;
};

function ActorCard({ actor, currentUserId, onRate }: ActorCardProps) {
  const isSelf = actor.id === currentUserId;
  const initials = actor.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '--';
  const rounded = Math.round(actor.rating_avg * 10) / 10;

  return (
    <article className="receipt-actor">
      <div className="receipt-actor-avatar" aria-hidden="true">{initials}</div>
      <div className="receipt-actor-body">
        <span className="receipt-actor-role">{ROLE_LABELS[actor.role]}</span>
        <strong className="receipt-actor-name">{actor.name}{isSelf ? ' (tú)' : ''}</strong>
        <div className="receipt-actor-rating">
          <span className="receipt-actor-stars" aria-hidden="true">
            {[1, 2, 3, 4, 5].map(value => (
              <span key={value} className={value <= Math.round(actor.rating_avg) ? 'is-filled' : ''}>★</span>
            ))}
          </span>
          <span>{actor.rating_count > 0 ? `${rounded.toFixed(1)} / 5.0 · ${actor.rating_count} ${actor.rating_count === 1 ? 'calificación' : 'calificaciones'}` : 'Sin calificaciones'}</span>
        </div>
        {actor.my_rating ? (
          <span className="receipt-actor-my-rating">
            Tu calificación: {((actor.my_rating.punctuality + actor.my_rating.package_condition + actor.my_rating.communication) / 3).toFixed(1)} / 5.0
          </span>
        ) : actor.can_rate ? (
          <button type="button" className="receipt-actor-rate-btn" onClick={() => onRate(actor)}>
            <span aria-hidden="true">★</span>
            Calificar {ROLE_LABELS[actor.role].toLowerCase()}
          </button>
        ) : null}
      </div>
    </article>
  );
}

type RatingReminder = {
  title: string;
  message: string;
  pending: ReceiptActor[];
};

function buildRatingReminder(receipt: ShipmentReceipt, userId: string): RatingReminder | null {
  if (receipt.recipient?.id === userId) {
    const sender = receipt.sender;
    if (sender?.can_rate && !sender.my_rating) {
      return {
        title: 'Calificación pendiente',
        message: '¡No se ha calificado al remitente, para este envío!',
        pending: [sender],
      };
    }
    return null;
  }

  if (receipt.sender?.id === userId) {
    const pending = [receipt.carrier, receipt.recipient].filter(
      (actor): actor is ReceiptActor => Boolean(actor && actor.can_rate && !actor.my_rating),
    );
    if (pending.length === 0) return null;
    const message = pending.length === 2
      ? '¡No se ha calificado al transportador y el receptor, para este envío!'
      : pending[0].role === 'transportista'
        ? '¡No se ha calificado al transportador, para este envío!'
        : '¡No se ha calificado al receptor, para este envío!';
    return {
      title: pending.length === 1 ? 'Calificación pendiente' : 'Calificaciones pendientes',
      message,
      pending,
    };
  }

  return null;
}

type RatingReminderModalProps = {
  title: string;
  message: string;
  pending: ReceiptActor[];
  onClose: () => void;
  onRate: (actor: ReceiptActor) => void;
};

function RatingReminderModal({ title, message, pending, onClose, onRate }: RatingReminderModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return createPortal(
    <div
      className="receipt-rating-reminder-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="receipt-rating-reminder"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-rating-reminder-title"
        aria-describedby="receipt-rating-reminder-message"
      >
        <span className="receipt-rating-reminder-icon" aria-hidden="true">★</span>
        <h2 id="receipt-rating-reminder-title">{title}</h2>
        <p id="receipt-rating-reminder-message">{message}</p>
        <p className="receipt-rating-reminder-detail">
          Tu calificación ayuda a mantener la confianza en la comunidad.
        </p>
        <div className="receipt-rating-reminder-actions">
          <button ref={closeRef} type="button" className="receipt-rating-reminder-secondary" onClick={onClose}>
            Ahora no
          </button>
          {pending.map(actor => (
            <button
              key={actor.id}
              type="button"
              className="receipt-rating-reminder-primary"
              onClick={() => onRate(actor)}
            >
              Calificar {ROLE_LABELS[actor.role].toLowerCase()}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

type Props = {
  embedded?: boolean;
};

export default function ConfirmacionExitosaPage({ embedded = false }: Props) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shipmentId = searchParams.get('shipmentId') || '';
  const [session, setSession] = useState<AuthSession | null>(() => getSession());
  const [receipt, setReceipt] = useState<ShipmentReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedActor, setSelectedActor] = useState<ReceiptActor | null>(null);
  const [ratingReminderDismissed, setRatingReminderDismissed] = useState(false);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<{ src: string; alt: string } | null>(null);

  const loadReceipt = useCallback(async (activeSession: AuthSession) => {
    setLoading(true);
    setError('');
    try {
      const data = await getShipmentReceipt(activeSession, shipmentId);
      setReceipt(data);
      setRatingReminderDismissed(false);
    } catch (cause) {
      if (cause instanceof Error && /sesión|token|autenticación|401/i.test(cause.message)) {
        clearSession();
        navigate('/login', { replace: true });
        return;
      }
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar el recibo.');
    } finally {
      setLoading(false);
    }
  }, [navigate, shipmentId]);

  useEffect(() => {
    const current = getSession();
    if (!current) {
      navigate('/login', { replace: true });
      return;
    }
    setSession(current);
    if (!shipmentId) {
      setError('Selecciona un envío para consultar su recibo.');
      setLoading(false);
      return;
    }
    void loadReceipt(current);
  }, [loadReceipt, navigate, shipmentId]);

  const actors = useMemo(() => {
    if (!receipt) return [];
    return [receipt.sender, receipt.carrier, receipt.recipient].filter((actor): actor is ReceiptActor => Boolean(actor));
  }, [receipt]);

  const ratingReminder = useMemo(
    () => (receipt && session ? buildRatingReminder(receipt, session.user.id) : null),
    [receipt, session],
  );

  const openAttachmentPreview = useCallback((src: string, alt: string) => {
    setFullscreenPhoto({ src, alt });
  }, []);

  const closeAttachmentPreview = useCallback(() => setFullscreenPhoto(null), []);

  const documentAttachments = receipt?.attachments.filter(isDocumentAttachment) ?? [];
  const evidenceAttachments = receipt?.attachments.filter(item => item.kind === 'firma' || item.kind === 'foto') ?? [];
  const canDownloadDocuments = Boolean(
    session
    && receipt
    && (
      receipt.sender?.id === session.user.id
      || receipt.recipient?.id === session.user.id
      || session.user.is_admin
    ),
  );

  const downloadPdf = async () => {
    if (!session || !receipt || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const blob = await getShipmentReceiptPdf(session, receipt.id);
      downloadBlob(blob, `recibo_${receipt.code}.pdf`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible descargar el recibo.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleRated = (result: ShipmentRatingResult) => {
    if (!receipt) return;
    const updateActor = (actor: ReceiptActor | null): ReceiptActor | null => {
      if (!actor || actor.id !== result.rated_user_id) return actor;
      return {
        ...actor,
        rating_avg: result.rating_avg,
        rating_count: result.rating_count,
        can_rate: false,
        my_rating: {
          ...result,
          comment: result.comment || '',
        },
      };
    };
    setReceipt({
      ...receipt,
      sender: updateActor(receipt.sender) ?? receipt.sender,
      carrier: updateActor(receipt.carrier),
      recipient: updateActor(receipt.recipient),
    });
    setRatingReminderDismissed(true);
    setSelectedActor(null);
  };

  return (
    <div className={`receipt-page${embedded ? ' embedded' : ''}`}>
      <div className="receipt-background" aria-hidden="true">
        <span className="receipt-orb receipt-orb-one" />
        <span className="receipt-orb receipt-orb-two" />
      </div>

      <header className="receipt-topbar">
        <button type="button" className="receipt-back-button" onClick={() => navigate('/app/home')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Volver al inicio</span>
        </button>
        <div className="receipt-brand">
          <span className="receipt-brand-mark" aria-hidden="true">EF</span>
          <span>Envío Fácil</span>
        </div>
      </header>

      <main className="receipt-shell">
        {(!session || loading) && (
          <section className="receipt-state-card" aria-live="polite">
            <span className="receipt-spinner" aria-hidden="true" />
            <h1>Cargando recibo…</h1>
            <p>Estamos consultando la información real del envío.</p>
          </section>
        )}

        {session && !loading && error && (
          <section className="receipt-state-card is-error" role="alert">
            <h1>No pudimos mostrar el recibo</h1>
            <p>{error}</p>
            <div className="receipt-state-actions">
              {shipmentId && <button type="button" onClick={() => void loadReceipt(session)}>Reintentar</button>}
              <button type="button" className="is-secondary" onClick={() => navigate('/app/home')}>Volver al inicio</button>
            </div>
          </section>
        )}

        {session && !loading && !error && receipt && (
          <>
            <section className="receipt-hero">
              <button
                type="button"
                className="receipt-hero-close"
                onClick={() => navigate('/app/home')}
                aria-label="Cerrar recibo"
                title="Cerrar recibo"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
              <span className="receipt-hero-check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              <p className="receipt-eyebrow">Recibo de entrega</p>
              <h1>Paquete #{receipt.code}</h1>
              <p className="receipt-hero-subtitle">
                {STATUS_LABELS[receipt.status] || receipt.status.replaceAll('_', ' ')} · {formatDate(receipt.delivered_at || receipt.created_at)}
              </p>
              <div className="receipt-hero-tags">
                <span>{receipt.origin}</span>
                <span className="receipt-hero-arrow" aria-hidden="true">→</span>
                <span>{receipt.destination}</span>
              </div>
            </section>

            <div className="receipt-layout">
              <section className="receipt-card receipt-summary" aria-labelledby="receipt-summary-title">
                <div className="receipt-card-header">
                  <div>
                    <p className="receipt-eyebrow">Resumen de la transacción</p>
                    <h2 id="receipt-summary-title">Datos del envío</h2>
                  </div>
                  <span className="receipt-code-chip">{receipt.code}</span>
                </div>

                <dl className="receipt-data-grid">
                  <div><dt>Remitente</dt><dd>{receipt.sender.name}</dd></div>
                  <div><dt>Transportista</dt><dd>{receipt.carrier?.name || 'Sin asignar'}</dd></div>
                  <div><dt>Receptor</dt><dd>{receipt.recipient?.name || receipt.destination_contact || 'Sin asignar'}</dd></div>
                  {receipt.recipient_not_registered && (
                    <>
                      <div><dt>Entrega</dt><dd>Receptor no registrado</dd></div>
                      <div><dt>Tercero autorizado</dt><dd>{receipt.third_party_recipient_name || 'Sin registrar'}</dd></div>
                      <div><dt>Documento del tercero</dt><dd>{receipt.third_party_recipient_document || 'Sin registrar'}</dd></div>
                      <div><dt>Teléfono del tercero</dt><dd>{receipt.third_party_recipient_phone || 'Sin registrar'}</dd></div>
                      <div><dt>Parentesco</dt><dd>{receipt.third_party_recipient_relationship || 'No indicado'}</dd></div>
                    </>
                  )}
                  <div><dt>Descripción</dt><dd>{receipt.description || 'Sin descripción'}</dd></div>
                  <div><dt>Peso</dt><dd>{formatNumber(receipt.weight_kg, 'kg')}</dd></div>
                  <div><dt>Dimensiones</dt><dd>{formatNumber(receipt.length_cm, 'cm')} × {formatNumber(receipt.width_cm, 'cm')} × {formatNumber(receipt.height_cm, 'cm')}</dd></div>
                  <div><dt>Distancia</dt><dd>{formatNumber(receipt.distance_km, 'km')}</dd></div>
                  <div><dt>Valor declarado</dt><dd>{formatMoney(receipt.declared_value, receipt.declared_value_currency || 'COP')}</dd></div>
                  <div><dt>Valor aceptado</dt><dd>{formatMoney(receipt.accepted_value, receipt.currency)}</dd></div>
                  <div><dt>Momento de pago</dt><dd>{PAYMENT_TIMING_LABELS[receipt.payment_timing || ''] || receipt.payment_timing || 'No registrado'}</dd></div>
                  <div><dt>Método de pago</dt><dd>{PAYMENT_METHOD_LABELS[receipt.payment_method || ''] || receipt.payment_method || 'No registrado'}</dd></div>
                  <div><dt>Plataforma</dt><dd>{receipt.payment_provider || 'No registrada'}</dd></div>
                  <div><dt>Recogida real</dt><dd>{formatDate(receipt.pickup_at)}</dd></div>
                  <div><dt>Entrega sugerida</dt><dd>{formatDate(receipt.suggested_delivery_at)}</dd></div>
                  <div><dt>Entrega real</dt><dd>{formatDate(receipt.delivered_at)}</dd></div>
                  <div>
                    <dt>Ubicación de entrega</dt>
                    <dd>
                      {receipt.delivery_address
                        || (receipt.delivery_latitude != null && receipt.delivery_longitude != null
                          ? `${receipt.delivery_latitude}, ${receipt.delivery_longitude}`
                          : 'No registrada')}
                    </dd>
                  </div>
                  <div><dt>Contacto de recogida</dt><dd>{receipt.origin_contact || 'No registrado'}{receipt.origin_phone ? ` · ${receipt.origin_phone}` : ''}</dd></div>
                  <div><dt>Contacto de entrega</dt><dd>{receipt.destination_contact || 'No registrado'}{receipt.destination_phone ? ` · ${receipt.destination_phone}` : ''}</dd></div>
                </dl>

                {(receipt.pickup_note || receipt.reception_observation) && (
                  <div className="receipt-observations">
                    {receipt.pickup_note && <p><strong>Observación de recogida:</strong> {receipt.pickup_note}</p>}
                    {receipt.reception_observation && <p><strong>Observación de recepción:</strong> {receipt.reception_observation}</p>}
                  </div>
                )}

                {receipt.commission_settlements && receipt.commission_settlements.length > 0 && (
                  <div className="receipt-commissions">
                    <div className="receipt-commissions-header">
                      <p className="receipt-eyebrow">Liquidación</p>
                      <h3>Comisiones del envío</h3>
                      <p>Tarifas aplicadas según el momento de pago del flete.</p>
                    </div>
                    <div className="receipt-commission-list">
                      {receipt.commission_settlements.map(settlement => (
                        <article className="receipt-commission-item" key={settlement.id}>
                          <header className="receipt-commission-header">
                            <div>
                              <strong>{settlement.user_name}</strong>
                              <span>{ROLE_LABELS[settlement.user_role as keyof typeof ROLE_LABELS] || settlement.user_role || 'Usuario'}</span>
                            </div>
                            <span className="receipt-commission-status">
                              {COMMISSION_ACCOUNT_STATUS_LABELS[settlement.account_status] || settlement.account_status}
                            </span>
                          </header>
                          <p className="receipt-commission-meta">
                            {settlement.charge_kind === 'vas'
                              ? `VAS · ${VAS_SERVICE_LABELS[settlement.vas_service || ''] || 'Servicio adicional'}`
                              : COMMISSION_EVENT_LABELS[settlement.event] || settlement.event}
                            {' · '}
                            {PAYMENT_TIMING_LABELS[settlement.payment_timing] || settlement.payment_timing}
                            {settlement.charge_kind === 'vas'
                              ? ' · Excedente del tope libre'
                              : ` · Base flete: ${formatMoney(settlement.freight_amount, settlement.freight_currency)}`}
                          </p>
                          <div className="receipt-commission-rows">
                            {settlement.items.map(item => (
                              <div className="receipt-commission-row" key={item.id}>
                                <div>
                                  <strong>{item.tariff_name}</strong>
                                  <small>
                                    {COMMISSION_TARIFF_TYPE_LABELS[item.tariff_type] || item.tariff_type}
                                    {' · '}
                                    {item.tariff_type === 'porcentaje'
                                      ? `${Number(item.tariff_value).toLocaleString('es-CO')}%`
                                      : `USD ${Number(item.tariff_value).toLocaleString('es-CO', { maximumFractionDigits: 2 })}`}
                                  </small>
                                </div>
                                <strong>{formatMoney(item.applied_amount, item.currency)}</strong>
                              </div>
                            ))}
                          </div>
                          <footer className="receipt-commission-total">
                            <span>Total liquidado</span>
                            <strong>{formatMoney(settlement.total_amount, settlement.currency)}</strong>
                          </footer>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <aside className="receipt-card receipt-actors" aria-labelledby="receipt-actors-title">
                <div className="receipt-card-header">
                  <div>
                    <p className="receipt-eyebrow">Participantes</p>
                    <h2 id="receipt-actors-title">Califica tu experiencia</h2>
                  </div>
                </div>
                <div className="receipt-actor-list">
                  {actors.map(actor => (
                    <ActorCard
                      key={actor.id}
                      actor={actor}
                      currentUserId={session.user.id}
                      onRate={setSelectedActor}
                    />
                  ))}
                </div>
              </aside>
            </div>

            {receipt.blockchain_on === 1 && (
              <section className="receipt-card receipt-blockchain" aria-labelledby="receipt-blockchain-title">
                <div className="receipt-blockchain-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                    <path d="M10 6.5h4M6.5 10v4M17.5 10v4M10 17.5h4" />
                  </svg>
                </div>
                <div>
                  <p className="receipt-eyebrow">Registro blockchain</p>
                  <h2 id="receipt-blockchain-title">Entrega verificada en la red</h2>
                  <p>El recibo y sus evidencias están respaldados por el registro inmutable del envío.</p>
                  <code>{shortId(receipt.id)}</code>
                </div>
                <span className="receipt-blockchain-status">
                  <span aria-hidden="true" />
                  Activo
                </span>
              </section>
            )}

            <div className="receipt-layout receipt-layout-bottom">
              <section className="receipt-card" aria-labelledby="receipt-documents-title">
                <div className="receipt-card-header">
                  <div>
                    <p className="receipt-eyebrow">Documentos</p>
                    <h2 id="receipt-documents-title">Anexos del envío</h2>
                  </div>
                  <span className="receipt-count">{documentAttachments.length}</span>
                </div>
                {documentAttachments.length === 0 ? (
                  <p className="receipt-empty">Este envío no tiene remisión ni factura anexadas.</p>
                ) : (
                  <>
                    <div className="receipt-attachment-list">
                      {documentAttachments.map(attachment => (
                        <AttachmentCard
                          key={attachment.id}
                          session={session}
                          shipmentId={receipt.id}
                          attachment={attachment}
                          compact
                          canDownload={canDownloadDocuments}
                          canAccessFile={canDownloadDocuments}
                          onPreview={openAttachmentPreview}
                        />
                      ))}
                    </div>
                    {!canDownloadDocuments && (
                      <p className="receipt-attachment-note">
                        Solo el remitente y el receptor del envío pueden descargar estos anexos.
                      </p>
                    )}
                  </>
                )}
              </section>

              <section className="receipt-card" aria-labelledby="receipt-evidence-title">
                <div className="receipt-card-header">
                  <div>
                    <p className="receipt-eyebrow">Evidencias</p>
                    <h2 id="receipt-evidence-title">Firma y fotografías</h2>
                  </div>
                  <span className="receipt-count">{evidenceAttachments.length}</span>
                </div>
                {evidenceAttachments.length === 0 ? (
                  <p className="receipt-empty">La entrega no registra firma ni fotografías.</p>
                ) : (
                  <div className="receipt-attachment-list">
                    {evidenceAttachments.map(attachment => (
                      <AttachmentCard
                        key={attachment.id}
                        session={session}
                        shipmentId={receipt.id}
                        attachment={attachment}
                        canDownload={attachment.kind === 'foto'}
                        onPreview={openAttachmentPreview}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            <div className="receipt-actions">
              <button type="button" className="receipt-action-secondary" onClick={() => navigate('/app/home')}>
                Volver al inicio
              </button>
              <button type="button" className="receipt-action-primary" onClick={() => void downloadPdf()} disabled={downloadingPdf}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {downloadingPdf ? 'Generando PDF…' : 'Descargar recibo PDF'}
              </button>
            </div>
          </>
        )}
      </main>

      {session && receipt && ratingReminder && !ratingReminderDismissed && (
        <RatingReminderModal
          title={ratingReminder.title}
          message={ratingReminder.message}
          pending={ratingReminder.pending}
          onClose={() => setRatingReminderDismissed(true)}
          onRate={(actor) => {
            setRatingReminderDismissed(true);
            setSelectedActor(actor);
          }}
        />
      )}

      {session && selectedActor && receipt && (
        <ActorRatingModal
          session={session}
          shipmentId={receipt.id}
          code={receipt.code}
          actor={selectedActor}
          onClose={() => setSelectedActor(null)}
          onRated={handleRated}
        />
      )}

      {fullscreenPhoto && (
        <FullscreenPhotoViewer
          src={fullscreenPhoto.src}
          alt={fullscreenPhoto.alt}
          onClose={closeAttachmentPreview}
        />
      )}
    </div>
  );
}
