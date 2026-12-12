import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DeliveryChecklist } from '../../../models/domain.model';
import {
  clearSession,
  confirmGroupReception,
  confirmReception,
  getSession,
  getShipmentReceipt,
  returnGroupShipments,
  returnShipment,
  type AuthSession,
  type ReceiptActor,
} from '../../../services/auth';
import ActorRatingModal from '../../ratings/components/ActorRatingModal';
import ReceptionToast from '../components/ReceptionToast';
import ReturnModal from '../components/ReturnModal';
import SignaturePad from '../components/SignaturePad';
import SuccessModal from '../components/SuccessModal';
import type {
  ReceptionChecklistKey,
  ReceptionContext,
  ReceptionToast as ToastState,
  ReceptionToastType,
} from '../models/confirmacionrecepcion.model';
import {
  displayCode,
  displayWeight,
  formatDeliveredAt,
} from '../services/confirmacionrecepcion.service';
import './confirmacion-recepcion.css';

const CHECKLIST_ITEMS: Array<{ key: ReceptionChecklistKey; label: string }> = [
  { key: 'packagingIntact', label: 'El empaque está en buen estado' },
  { key: 'declaredWeightMatches', label: 'El peso coincide con lo declarado' },
  { key: 'securitySealsIntact', label: 'Los sellos de seguridad están intactos' },
  { key: 'contentsMatchRequest', label: 'El contenido corresponde a lo solicitado' },
];

const EMPTY_CHECKLIST: DeliveryChecklist = {
  packagingIntact: false,
  declaredWeightMatches: false,
  securitySealsIntact: false,
  contentsMatchRequest: false,
};

type PhotoPreview = {
  url: string;
  name: string;
  file: File;
};

type PendingCarrierRating = {
  session: AuthSession;
  shipmentId: string;
  code: string;
  actor: ReceiptActor;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer la fotografía'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No fue posible procesar la fotografía'));
    image.src = source;
  });
}

async function preparePhotoDataUrl(file: File): Promise<string> {
  const original = await readFileAsDataUrl(file);
  try {
    const image = await loadImageElement(original);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    if (scale === 1 && original.length <= 1_500_000) return original;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return original;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && original.length <= 7_000_000) {
      return original;
    }
    throw new Error('La fotografía debe estar en formato PNG, JPG o WEBP');
  }
}

export default function ConfirmacionRecepcionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [context] = useState<ReceptionContext>(() => (location.state as ReceptionContext | null) ?? {});
  const groupShipmentIds = context.shipmentIds ?? [];
  const isGroup = groupShipmentIds.length > 0;
  const [checks, setChecks] = useState<DeliveryChecklist>(EMPTY_CHECKLIST);
  const [observations, setObservations] = useState('');
  const [photo, setPhoto] = useState<PhotoPreview | null>(null);
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [deliveredAt, setDeliveredAt] = useState(context.deliveredAt ?? '');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingCarrierRating, setPendingCarrierRating] = useState<PendingCarrierRating | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number>();
  const assistTimerRef = useRef<number>();
  const rejectTimerRef = useRef<number>();

  useLayoutEffect(() => {
    document.documentElement.classList.add('reception-page-active');
    document.body.classList.add('reception-page-active');
    return () => {
      document.documentElement.classList.remove('reception-page-active');
      document.body.classList.remove('reception-page-active');
    };
  }, []);

  const codeLabel = isGroup ? `${groupShipmentIds.length} paquete(s)` : displayCode(context.code);
  const weightLabel = displayWeight(context.weight);
  const allChecked = CHECKLIST_ITEMS.every(item => checks[item.key]);
  const uncheckedLabels = CHECKLIST_ITEMS.filter(item => !checks[item.key]).map(item => item.label);
  const canConfirm = Boolean(context.shipmentId || isGroup) && allChecked && hasSignature && Boolean(signatureDataUrl) && !isSubmitting;
  const hasProgress = hasSignature || observations.trim().length > 0 || photo !== null || Object.values(checks).some(Boolean);

  const showToast = useCallback((message: string, type: ReceptionToastType = 'info') => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!context.shipmentId && !isGroup) {
        showToast('Escanea el QR de entrega del transportador para continuar', 'warning');
      } else {
        showToast(isGroup ? 'Verifica los paquetes y firma para confirmar la recepción' : 'Verifica el paquete y firma para confirmar recepción', 'info');
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [context.shipmentId, isGroup, showToast]);

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(assistTimerRef.current);
      window.clearTimeout(rejectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.url);
    };
  }, [photo]);

  const toggleCheck = (key: ReceptionChecklistKey) => {
    setChecks(current => ({ ...current, [key]: !current[key] }));
  };

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPhoto(current => {
      if (current) URL.revokeObjectURL(current.url);
      return { url: URL.createObjectURL(file), name: file.name, file };
    });
    showToast('Foto cargada exitosamente', 'success');
  };

  const removePhoto = () => {
    setPhoto(current => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
    showToast('Foto eliminada', 'info');
  };

  const finishReception = useCallback(() => {
    setShowSuccess(false);
    if (isGroup) {
      if (context.routeId && context.recipientId) {
        navigate(
          `/app/ruta-recibo?routeId=${encodeURIComponent(context.routeId)}&recipientId=${encodeURIComponent(context.recipientId)}`,
          { replace: true },
        );
        return;
      }
      navigate('/app/home', { replace: true });
      return;
    }
    if (context.shipmentId) {
      navigate(`/app/confirmacionexitosa?shipmentId=${encodeURIComponent(context.shipmentId)}`, { replace: true });
      return;
    }
    navigate('/app/home', { replace: true });
  }, [context.shipmentId, isGroup, navigate]);

  const submitReception = async () => {
    if (isSubmitting) return;

    if (!context.shipmentId && !isGroup) {
      showToast('Escanea el QR de entrega del transportador para continuar', 'warning');
      return;
    }
    if (!allChecked) {
      showToast('Por favor verifica todos los puntos del paquete', 'error');
      return;
    }
    if (!hasSignature) {
      showToast('Se requiere tu firma digital', 'error');
      return;
    }

    const session = getSession();
    if (!session) {
      clearSession();
      navigate('/login', { replace: true });
      return;
    }

    setIsSubmitting(true);
    showToast('Confirmando recepción…', 'info');

    const checklist = {
      packaging_intact: checks.packagingIntact,
      declared_weight_matches: checks.declaredWeightMatches,
      security_seals_intact: checks.securitySealsIntact,
      contents_match_request: checks.contentsMatchRequest,
    };

    try {
      const photoDataUrls: string[] = [];
      if (photo) {
        photoDataUrls.push(await preparePhotoDataUrl(photo.file));
      }
      if (isGroup) {
        if (!context.routeId || !context.recipientId) {
          throw new Error('El QR de entrega no incluye la ruta y la parada.');
        }
        const updatedGroup = await confirmGroupReception(
          session,
          groupShipmentIds,
          context.routeId,
          context.recipientId,
          observations,
          { signatureDataUrl, photoDataUrls, checklist, deliveryQrGeneratedAt: context.deliveredAt },
        );
        setDeliveredAt(
          updatedGroup[0]?.actual_delivery_at ?? context.deliveredAt ?? new Date().toISOString(),
        );
        window.dispatchEvent(new CustomEvent('refresh-receptor-shipments', { bubbles: true }));
        setShowSuccess(true);
        showToast('Recepción de paquetes confirmada', 'success');
        return;
      }
      const shipmentId = context.shipmentId;
      if (!shipmentId) {
        showToast('No se identificó el paquete a confirmar.', 'error');
        return;
      }
      const updated = await confirmReception(session, shipmentId, observations, {
        signatureDataUrl,
        photoDataUrls,
        checklist,
        deliveryQrGeneratedAt: context.deliveredAt,
      });
      setDeliveredAt(updated.actual_delivery_at ?? context.deliveredAt ?? new Date().toISOString());
      window.dispatchEvent(new CustomEvent('refresh-receptor-shipments', { bubbles: true }));

      let carrier: ReceiptActor | null = null;
      try {
        const receipt = await getShipmentReceipt(session, shipmentId);
        if (receipt.carrier?.can_rate) carrier = receipt.carrier;
      } catch (cause) {
        console.warn('No fue posible cargar la calificación del transportista:', cause);
      }

      if (carrier) {
        setPendingCarrierRating({
          session,
          shipmentId,
          code: displayCode(updated.code || context.code),
          actor: carrier,
        });
        showToast('Recepción confirmada. Califica al transportista para finalizar.', 'success');
      } else {
        setShowSuccess(true);
        showToast('Recepción confirmada', 'success');
      }
    } catch (cause) {
      if (cause instanceof Error && /sesión|token|autenticación|401/i.test(cause.message)) {
        clearSession();
        navigate('/login', { replace: true });
        return;
      }
      console.warn('No fue posible confirmar la recepción:', cause);
      showToast(cause instanceof Error ? cause.message : 'No fue posible confirmar la recepción', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitReception();
  };

  const handleBack = () => {
    if (hasProgress && !window.confirm('¿Deseas salir? Se perderán los datos ingresados.')) return;
    navigate(-1);
  };

  const handleReject = () => {
    setShowReturnModal(true);
  };

  const submitReturn = useCallback(
    async (comment: string) => {
      const session = getSession();
      if (!session) {
        clearSession();
        navigate('/login', { replace: true });
        throw new Error('La sesión expiró. Inicia sesión nuevamente.');
      }

      try {
        if (isGroup) {
          if (!context.routeId || !context.recipientId) {
            throw new Error('El QR de entrega no incluye la ruta y la parada.');
          }
          await returnGroupShipments(
            session,
            groupShipmentIds,
            context.routeId,
            context.recipientId,
            { comment, uncheckedChecks: CHECKLIST_ITEMS.filter(item => !checks[item.key]).map(item => item.key) },
          );
        } else {
          const shipmentId = context.shipmentId;
          if (!shipmentId) {
            throw new Error('No se identificó el paquete a rechazar.');
          }
          await returnShipment(session, shipmentId, {
            comment,
            uncheckedChecks: CHECKLIST_ITEMS.filter(item => !checks[item.key]).map(item => item.key),
          });
        }
      } catch (cause) {
        if (cause instanceof Error && /sesión|token|autenticación|401/i.test(cause.message)) {
          clearSession();
          navigate('/login', { replace: true });
        }
        throw cause;
      }

      window.dispatchEvent(new CustomEvent('refresh-receptor-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
      setShowReturnModal(false);
      showToast('Devolución registrada. El remitente fue notificado.', 'success');
      window.clearTimeout(rejectTimerRef.current);
      rejectTimerRef.current = window.setTimeout(
        () => navigate(isGroup ? '/app/rutas' : '/app/home', { replace: true }),
        1600,
      );
    },
    [checks, context.recipientId, context.routeId, context.shipmentId, groupShipmentIds, isGroup, navigate, showToast],
  );

  const handleAssistedConfirmation = (method: 'fingerprint' | 'wallet') => {
    if (!canConfirm) {
      showToast('Completa la verificación y firma primero', 'warning');
      return;
    }
    if (method === 'wallet' && typeof (window as Window & { ethereum?: unknown }).ethereum === 'undefined') {
      showToast('Wallet no detectada', 'error');
      return;
    }

    showToast(method === 'wallet' ? 'Conectando con Wallet...' : 'Autenticando con huella dactilar...', 'info');
    window.clearTimeout(assistTimerRef.current);
    assistTimerRef.current = window.setTimeout(() => formRef.current?.requestSubmit(), 1000);
  };

  return (
    <div className="reception-page">
      <div className="reception-background" aria-hidden="true">
        <div className="reception-blob reception-blob-1" />
        <div className="reception-blob reception-blob-2" />
        <div className="reception-blob reception-blob-3" />
      </div>

      <ReceptionToast toast={toast} />

      {pendingCarrierRating && (
        <ActorRatingModal
          session={pendingCarrierRating.session}
          shipmentId={pendingCarrierRating.shipmentId}
          code={pendingCarrierRating.code}
          actor={pendingCarrierRating.actor}
          dismissible={false}
          onClose={() => setPendingCarrierRating(null)}
          onRated={() => {
            setPendingCarrierRating(null);
            setShowSuccess(true);
          }}
        />
      )}

      {showSuccess && (
        <SuccessModal
          code={codeLabel}
          deliveredAt={formatDeliveredAt(deliveredAt)}
          onClose={finishReception}
        />
      )}

      {showReturnModal && (
        <ReturnModal
          packageLabel={codeLabel}
          uncheckedLabels={uncheckedLabels}
          isGroup={isGroup}
          onCancel={() => setShowReturnModal(false)}
          onConfirm={submitReturn}
        />
      )}

      <header className="reception-header">
        <div className="reception-header-content">
          <button type="button" className="reception-back" id="backBtn" onClick={handleBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="reception-title">{isGroup ? 'CONFIRMAR RECEPCIÓN DE PAQUETES' : 'CONFIRMAR RECEPCIÓN DE PAQUETE'}</h1>
          <div className="reception-header-spacer" aria-hidden="true" />
        </div>
      </header>

      <main className="reception-main">
        <section className="reception-package" aria-label="Datos del paquete">
          <div className="reception-package-icon" aria-hidden="true">📦</div>
          <div className="reception-package-content">
            <div className="reception-package-title">
              {isGroup ? 'Paquetes' : 'Paquete'} <span className="package-id reception-package-code" id="receptionPackageCode">{codeLabel}</span>
            </div>
            <div className="reception-package-route">
              <span id="receptionOrigin">{context.origin || 'Origen'}</span>
              <span className="reception-package-arrow" aria-hidden="true">→</span>
              <span id="receptionDestination">{context.destination || 'Destino'}</span>
            </div>
          </div>
        </section>

        <form id="receptionForm" ref={formRef} noValidate onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <section className="reception-card reception-verification-card" aria-labelledby="reception-verification-title">
            <div className="reception-card-header">
              <span aria-hidden="true">📋</span>
              <h2 id="reception-verification-title">VERIFICACIÓN DEL PAQUETE</h2>
            </div>

            <div className="reception-checklist">
              {CHECKLIST_ITEMS.map((item, index) => (
                <label className="reception-check" key={item.key}>
                  <input
                    type="checkbox"
                    className="reception-check-input verify-check"
                    checked={checks[item.key]}
                    onChange={() => toggleCheck(item.key)}
                    data-id={index + 1}
                  />
                  <span className="reception-check-mark" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span className="reception-check-text">
                    {item.label}
                    {item.key === 'declaredWeightMatches' && (
                      <> (<span className="reception-weight" id="receptionWeight">{weightLabel}</span>)</>
                    )}
                  </span>
                </label>
              ))}
            </div>

            <div className="reception-field">
              <label className="reception-label" htmlFor="observations">
                <span aria-hidden="true">📝</span>
                <span>Observaciones</span>
                <span className="reception-optional">Opcional</span>
              </label>
              <textarea
                id="observations"
                className="reception-textarea"
                value={observations}
                onChange={event => setObservations(event.target.value.slice(0, 500))}
                placeholder="Agrega comentarios sobre el estado del paquete..."
                maxLength={500}
              />
              <div className="reception-counter"><span id="charCount">{observations.length}</span>/500</div>
            </div>

            <div className="reception-field">
              <span className="reception-label">
                <span aria-hidden="true">📸</span>
                <span>Foto del paquete recibido</span>
                <span className="reception-optional">Opcional</span>
              </span>
              <div className={`reception-photo${photo ? ' has-photo' : ''}`} id="photoUpload">
                <button
                  type="button"
                  className="reception-photo-picker"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label={photo ? 'Cambiar foto del paquete' : 'Tomar o subir foto del paquete'}
                >
                  {photo ? (
                    <img id="photoPreview" className="reception-photo-preview" src={photo.url} alt={`Vista previa: ${photo.name}`} />
                  ) : (
                    <span className="reception-photo-placeholder">
                      <span className="reception-photo-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                          <circle cx="12" cy="13" r="4" />
                        </svg>
                      </span>
                      <span className="reception-photo-title">📷 Tomar foto</span>
                      <span className="reception-photo-description">Toca para abrir la cámara o subir desde galería</span>
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="reception-photo-remove"
                  id="photoRemove"
                  onClick={removePhoto}
                  aria-label="Quitar foto"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  id="photoInput"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={handlePhotoChange}
                />
              </div>
            </div>

            <div className="reception-field">
              <span className="reception-label">
                <span aria-hidden="true">✍️</span>
                <span>Firma digital del receptor</span>
                <span className="reception-required">Obligatoria</span>
              </span>
              <SignaturePad
                onChange={(signed) => {
                  setHasSignature(signed);
                  if (!signed) setSignatureDataUrl(null);
                }}
                onExport={setSignatureDataUrl}
              />
            </div>
          </section>

          <section className="reception-card reception-chain-card" aria-labelledby="reception-chain-title">
            <div className="reception-card-header">
              <span aria-hidden="true">🔗</span>
              <h2 id="reception-chain-title">ESTADO DE LA RECEPCIÓN</h2>
            </div>

            <div className="reception-chain-grid">
              <div className="reception-chain-item">
                <span className="reception-chain-label">Código de envío</span>
                <span className="package-id reception-chain-value" id="receptionChainCode">{codeLabel}</span>
              </div>
              <div className="reception-chain-item">
                <span className="reception-chain-label">Firmas</span>
                <div className="reception-chips">
                  <span className="reception-chip is-signed">✓ Remitente</span>
                  <span className="reception-chip is-signed">✓ Transportista</span>
                  <span className={`reception-chip${hasSignature ? ' is-signed' : ' is-pending'}`} id="receptorSignature">
                    {hasSignature ? '✓ Receptor' : '○ Receptor'}
                  </span>
                </div>
              </div>
            </div>

            <div className={`reception-chain-status${hasSignature ? ' is-signed' : ''}`}>
              <span aria-hidden="true">{hasSignature ? '✓' : '⏳'}</span>
              <span>{hasSignature ? 'Firma capturada. Listo para confirmar.' : 'Esperando tu firma'}</span>
            </div>
          </section>

          <div className="reception-actions">
            <button type="button" className="reception-button is-reject" id="rejectBtn" onClick={handleReject}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <span>Rechazar</span>
            </button>
            <button type="submit" className="reception-button is-confirm" id="confirmBtn" disabled={!canConfirm}>
              {isSubmitting ? (
                <span className="reception-spinner" aria-hidden="true" />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
              <span>{isSubmitting ? 'Confirmando…' : 'Confirmar'}</span>
            </button>
          </div>

          <section className="reception-card reception-auth-card" aria-labelledby="reception-auth-title">
            <div className="reception-card-header">
              <span aria-hidden="true">🔐</span>
              <h2 id="reception-auth-title">FIRMAR CON</h2>
            </div>
            <p className="reception-auth-description">
              Selecciona el método de autenticación para firmar la transacción de forma segura
            </p>
            <div className="reception-auth-options">
              <button type="button" className="reception-auth-button" id="fingerprintBtn" onClick={() => handleAssistedConfirmation('fingerprint')}>
                <span className="reception-auth-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 11c0 3.5-2.5 6-6 6" />
                    <path d="M12 11c0 3.5 2.5 6 6 6" />
                    <path d="M12 11V3" />
                    <path d="M12 11c0-3.5 2.5-6 6-6" />
                    <path d="M12 11c0-3.5-2.5-6-6-6" />
                  </svg>
                </span>
                <span>👆 Huella dactilar</span>
              </button>
              <button type="button" className="reception-auth-button" id="walletBtn" onClick={() => handleAssistedConfirmation('wallet')}>
                <span className="reception-auth-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
                    <path d="M4 6v12c0 1.1.9 2 2 2h14v-4" />
                    <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
                  </svg>
                </span>
                <span>🔑 Wallet</span>
              </button>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}
