import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DeliveryChecklist } from '../../../models/domain.model';
import {
  clearSession,
  confirmGroupReception,
  confirmReception,
  getGeoConfig,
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
import PickupDetailsModal from '../components/PickupDetailsModal';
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
import {
  MAX_EVIDENCE_PHOTOS,
  capturePhotoFileFromVideo,
  preparePhotoDataUrl,
  type LocalPhoto,
} from '../../../shared/media/photoCaptureUtils';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import './confirmacion-recepcion.css';

const CHECKLIST_ITEMS: Array<{ key: ReceptionChecklistKey; label: string }> = [
  { key: 'packagingIntact', label: 'El empaque está en buen estado' },
  { key: 'declaredWeightMatches', label: 'El peso coincide con lo declarado' },
  { key: 'contentsMatchRequest', label: 'El contenido corresponde a lo solicitado' },
];

const EMPTY_CHECKLIST: DeliveryChecklist = {
  packagingIntact: false,
  declaredWeightMatches: false,
  contentsMatchRequest: false,
};

type PhotoPreview = LocalPhoto;

const MAX_RECEPTION_PHOTOS = MAX_EVIDENCE_PHOTOS;

type PendingCarrierRating = {
  session: AuthSession;
  shipmentId: string;
  code: string;
  actor: ReceiptActor;
};

type DeliveryCoordinates = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
};

function captureDeliveryLocation(): Promise<DeliveryCoordinates | null> {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    let settled = false;
    let timer = 0;
    const finish = (value: DeliveryCoordinates | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    timer = window.setTimeout(() => finish(null), 10000);
    navigator.geolocation.getCurrentPosition(
      position => finish({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
      }),
      () => finish(null),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 },
    );
  });
}

type Props = {
  embedded?: boolean;
};

export default function ConfirmacionRecepcionPage({ embedded = false }: Props = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [context] = useState<ReceptionContext>(() => (location.state as ReceptionContext | null) ?? {});
  const groupShipmentIds = context.shipmentIds ?? [];
  const isGroup = groupShipmentIds.length > 0;
  const [checks, setChecks] = useState<DeliveryChecklist>(EMPTY_CHECKLIST);
  const [observations, setObservations] = useState('');
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showPickupModal, setShowPickupModal] = useState(false);
  const [validateDeliveryLocation, setValidateDeliveryLocation] = useState(false);
  const [deliveryError, setDeliveryError] = useState('');
  const [deliveredAt, setDeliveredAt] = useState(context.deliveredAt ?? '');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingCarrierRating, setPendingCarrierRating] = useState<PendingCarrierRating | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<PhotoPreview[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const toastTimerRef = useRef<number>();
  const rejectTimerRef = useRef<number>();

  useLayoutEffect(() => {
    if (embedded) return undefined;
    document.documentElement.classList.add('reception-page-active');
    document.body.classList.add('reception-page-active');
    return () => {
      document.documentElement.classList.remove('reception-page-active');
      document.body.classList.remove('reception-page-active');
    };
  }, [embedded]);

  const codeLabel = isGroup ? `${groupShipmentIds.length} paquete(s)` : displayCode(context.code);
  const weightLabel = displayWeight(context.weight);
  const pickupShipmentIds = isGroup
    ? groupShipmentIds
    : context.shipmentId
      ? [context.shipmentId]
      : [];
  const closePickupModal = useCallback(() => setShowPickupModal(false), []);
  const allChecked = CHECKLIST_ITEMS.every(item => checks[item.key]);
  const uncheckedLabels = CHECKLIST_ITEMS.filter(item => !checks[item.key]).map(item => item.label);
  const canConfirm = Boolean(context.shipmentId || isGroup) && allChecked && hasSignature && Boolean(signatureDataUrl) && !isSubmitting;
  const hasProgress = hasSignature || observations.trim().length > 0 || photos.length > 0 || Object.values(checks).some(Boolean);
  const photoLimitReached = photos.length >= MAX_RECEPTION_PHOTOS;

  const showToast = useCallback((message: string, type: ReceptionToastType = 'info') => {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    const session = getSession();
    if (!session) return undefined;
    let active = true;
    getGeoConfig(session)
      .then(config => {
        if (active) setValidateDeliveryLocation(Boolean(config.validate_delivery_location));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [embedded]);

  useEffect(() => {
    if (embedded) return undefined;
    const timer = window.setTimeout(() => {
      if (!context.shipmentId && !isGroup) {
        showToast('Escanea el QR de entrega del transportador para continuar', 'warning');
      } else {
        showToast(isGroup ? 'Verifica los paquetes y firma para confirmar la recepción' : 'Verifica el paquete y firma para confirmar recepción', 'info');
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [context.shipmentId, embedded, isGroup, showToast]);

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(rejectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach(item => URL.revokeObjectURL(item.url));
      disposeCamera();
    };
  }, []);

  function disposeCamera() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  const stopCamera = () => {
    disposeCamera();
    setCameraActive(false);
  };

  const appendPhotoFiles = (files: File[]) => {
    if (files.length === 0) return;
    const current = photosRef.current;
    const available = MAX_RECEPTION_PHOTOS - current.length;
    if (available <= 0) {
      showToast(`Máximo ${MAX_RECEPTION_PHOTOS} fotos por entrega`, 'warning');
      return;
    }
    const accepted = files.slice(0, available);
    const next = [
      ...current,
      ...accepted.map(file => ({ url: URL.createObjectURL(file), name: file.name, file })),
    ];
    photosRef.current = next;
    setPhotos(next);
    if (files.length > available) {
      showToast(`Solo se agregaron ${available} foto(s) (máximo ${MAX_RECEPTION_PHOTOS})`, 'warning');
    } else {
      showToast(`${accepted.length} foto(s) cargada(s) exitosamente`, 'success');
    }
  };

  const startCamera = async () => {
    if (cameraStarting || cameraActive) return;
    if (photoLimitReached) {
      showToast(`Máximo ${MAX_RECEPTION_PHOTOS} fotos por entrega`, 'warning');
      return;
    }
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('La cámara no está disponible. Usa “Subir foto” para adjuntar la imagen.');
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        setCameraActive(true);
        await video.play().catch(() => {});
      } else {
        setCameraActive(true);
      }
    } catch (cause) {
      stopCamera();
      const name = (cause as { name?: string } | null)?.name;
      setCameraError(
        name === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Puedes subir una foto desde el dispositivo.'
          : 'No fue posible iniciar la cámara. Usa “Subir foto”.',
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('La cámara todavía no está lista.');
      return;
    }
    void capturePhotoFileFromVideo(video, 'foto-recepcion')
      .then(file => {
        stopCamera();
        setCameraError('');
        appendPhotoFiles([file]);
      })
      .catch(cause => {
        setCameraError(cause instanceof Error ? cause.message : 'No fue posible capturar la fotografía.');
      });
  };

  const toggleCheck = (key: ReceptionChecklistKey) => {
    setChecks(current => ({ ...current, [key]: !current[key] }));
  };

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    appendPhotoFiles(files);
  };

  const removePhoto = (index: number) => {
    setPhotos(current => {
      const target = current[index];
      if (target) URL.revokeObjectURL(target.url);
      const next = current.filter((_, position) => position !== index);
      photosRef.current = next;
      return next;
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
    setDeliveryError('');
    showToast('Confirmando recepción…', 'info');

    const checklist = {
      packaging_intact: checks.packagingIntact,
      declared_weight_matches: checks.declaredWeightMatches,
      contents_match_request: checks.contentsMatchRequest,
    };

    try {
      const deliveryLocation = validateDeliveryLocation ? await captureDeliveryLocation() : null;
      const photoDataUrls = await Promise.all(photos.map(item => preparePhotoDataUrl(item.file)));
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
          {
            signatureDataUrl,
            photoDataUrls,
            checklist,
            deliveryQrGeneratedAt: context.deliveredAt,
            latitude: deliveryLocation?.latitude ?? null,
            longitude: deliveryLocation?.longitude ?? null,
            accuracyM: deliveryLocation?.accuracyM ?? null,
          },
        );
        playLienzoSound();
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
        latitude: deliveryLocation?.latitude ?? null,
        longitude: deliveryLocation?.longitude ?? null,
        accuracyM: deliveryLocation?.accuracyM ?? null,
      });
      playLienzoSound();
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
      const message = cause instanceof Error ? cause.message : 'No fue posible confirmar la recepción';
      if (message.trim() === 'La ubicación de entrega no coincide, valide.') {
        setDeliveryError(message);
      }
      showToast(message, 'error');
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

      {showPickupModal && pickupShipmentIds.length > 0 && (
        <PickupDetailsModal
          shipmentIds={pickupShipmentIds}
          fallbackCarrierName={context.carrierName}
          onClose={closePickupModal}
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
          {pickupShipmentIds.length > 0 && (
            <button
              type="button"
              className="reception-pickup-button"
              id="viewPickupBtn"
              onClick={() => setShowPickupModal(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span>Ver recogida</span>
            </button>
          )}
        </section>

        <form id="receptionForm" noValidate onSubmit={handleSubmit} aria-busy={isSubmitting}>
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
                <span>Fotos del paquete recibido</span>
                <span className="reception-optional">Opcional</span>
              </span>
              <div className={`reception-photo${photos.length > 0 ? ' has-photo' : ''}${cameraActive ? ' is-camera' : ''}`} id="photoUpload">
                {photos.length > 0 && (
                  <div className="reception-photo-grid">
                    {photos.map((item, index) => (
                      <div className="reception-photo-thumb" key={item.url}>
                        <img
                          id={index === 0 ? 'photoPreview' : undefined}
                          className="reception-photo-preview"
                          src={item.url}
                          alt={`Vista previa: ${item.name}`}
                        />
                        <button
                          type="button"
                          className="reception-photo-remove"
                          onClick={() => removePhoto(index)}
                          aria-label={`Quitar foto ${index + 1}`}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="reception-camera-wrap" hidden={!cameraActive}>
                  <video
                    ref={videoRef}
                    className="reception-camera"
                    autoPlay
                    muted
                    playsInline
                    aria-label="Cámara para fotografiar el paquete recibido"
                  />
                  <div className="reception-camera-actions">
                    <button type="button" className="reception-camera-capture" id="capturePhotoBtn" onClick={capturePhoto}>
                      Capturar foto
                    </button>
                    <button type="button" className="reception-camera-cancel" id="cancelCameraBtn" onClick={stopCamera}>
                      Cancelar cámara
                    </button>
                  </div>
                </div>
                {!cameraActive && !photoLimitReached && (
                  <div className={`reception-photo-actions${photos.length > 0 ? ' has-photos' : ''}`}>
                    <button
                      type="button"
                      className="reception-photo-camera-btn"
                      id="takePhotoBtn"
                      onClick={() => void startCamera()}
                      disabled={cameraStarting}
                    >
                      {cameraStarting ? 'Abriendo cámara…' : photos.length > 0 ? '📷 Agregar otra foto' : '📷 Tomar foto'}
                    </button>
                    <button
                      type="button"
                      className="reception-photo-upload-btn"
                      id="uploadPhotoBtn"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {photos.length > 0 ? '🖼️ Subir otra foto' : '🖼️ Subir foto'}
                    </button>
                  </div>
                )}
                {cameraError && <p className="reception-photo-error" role="alert">{cameraError}</p>}
                <input
                  ref={photoInputRef}
                  type="file"
                  id="photoInput"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handlePhotoChange}
                />
              </div>
              <p className="reception-photo-hint">
                “Tomar foto” abre la cámara del dispositivo y “Subir foto” adjunta desde galería. Hasta {MAX_RECEPTION_PHOTOS} fotos; las que superen el tope libre configurado para Evidencia de envío se liquidan como VAS.
              </p>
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

          {deliveryError && (
            <p className="reception-location-error" id="deliveryLocationError" role="alert">
              {deliveryError}
            </p>
          )}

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
        </form>
      </main>
    </div>
  );
}
