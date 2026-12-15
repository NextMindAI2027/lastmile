import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PickupEvidencePayload, VisibleShipment } from '../../../services/auth';
import {
  discardPickupEvidence,
  getSession,
  getVisibleShipments,
  issuePickupQr,
  savePickupEvidence,
  savePickupObservation,
  validatePickup,
} from '../../../services/auth';
import { stopMediaStream } from '../../../shared/qr/client';
import { buildPickupPayload, formatPickupLocation, locationFromShipment } from '../../../shared/qr/payload';
import type { PickupLocation } from '../../../shared/qr/payload';
import { QrStandardCard } from '../../../shared/qr/QrStandard';
import QrToast, { useQrToast } from '../../../shared/qr/QrToast';
import './qr-generado.css';

async function defaultShipmentLoader(shipmentId: string): Promise<VisibleShipment | null> {
  const session = getSession();
  if (!session) return null;
  const rows = await getVisibleShipments(session, undefined, undefined, undefined, shipmentId);
  return (Array.isArray(rows) ? rows : []).find(row => row.id === shipmentId) ?? null;
}

async function defaultAddObservation(shipmentId: string, observacion: string): Promise<unknown> {
  const session = getSession();
  if (!session) throw new Error('Sesión no disponible');
  return savePickupObservation(session, shipmentId, observacion);
}

async function defaultSavePickupEvidence(
  shipmentId: string,
  payload: PickupEvidencePayload,
): Promise<VisibleShipment> {
  const session = getSession();
  if (!session) throw new Error('Sesión no disponible');
  return savePickupEvidence(session, shipmentId, payload);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

function readPickupPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecciona un archivo de imagen válido.'));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxSide = 1280;
      const scale = Math.min(1, maxSide / Math.max(image.width || 1, image.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.width || 1) * scale));
      canvas.height = Math.max(1, Math.round((image.height || 1) * scale));
      const context = canvas.getContext('2d');
      URL.revokeObjectURL(objectUrl);
      if (!context) {
        reject(new Error('No fue posible procesar la imagen.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No fue posible leer la imagen seleccionada.'));
    };
    image.src = objectUrl;
  });
}

type ShipmentContext = {
  shipmentId?: string;
  code?: string;
};

type Props = {
  embedded?: boolean;
  shipment?: ShipmentContext;
  onLoadShipment?: (shipmentId: string) => Promise<VisibleShipment | null>;
  onAddObservation?: (shipmentId: string, observacion: string) => Promise<unknown>;
  onSavePickupEvidence?: (shipmentId: string, payload: PickupEvidencePayload) => Promise<VisibleShipment>;
};

export default function QRGeneradoPage({
  embedded = false,
  shipment,
  onLoadShipment,
  onAddObservation,
  onSavePickupEvidence,
}: Props) {
  const { toast, showToast } = useQrToast();
  const [params] = useSearchParams();
  const queryShipmentId = params.get('shipment') || undefined;
  const shipmentId = embedded ? shipment?.shipmentId : queryShipmentId;

  const loaderRef = useRef(onLoadShipment);
  loaderRef.current = onLoadShipment ?? (!embedded && queryShipmentId ? defaultShipmentLoader : undefined);
  const noteRef = useRef(onAddObservation);
  noteRef.current = onAddObservation;
  const evidenceRef = useRef(onSavePickupEvidence);
  evidenceRef.current = onSavePickupEvidence;

  const [currentShipment, setCurrentShipment] = useState<VisibleShipment | null>(null);
  const [photo, setPhoto] = useState('');
  const [location, setLocation] = useState<PickupLocation | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [locationError, setLocationError] = useState('');
  const [savingEvidence, setSavingEvidence] = useState(false);
  const [evidenceVisible, setEvidenceVisible] = useState(false);
  const [qrVisible, setQrVisible] = useState(false);
  const [qrPayload, setQrPayload] = useState('');
  const [qrGeneratedAt, setQrGeneratedAt] = useState<string | null>(null);
  const [pickupDoneOpen, setPickupDoneOpen] = useState(false);
  const [pickupErrorOpen, setPickupErrorOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [checkingPickup, setCheckingPickup] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestRef = useRef(0);
  const cameraStartingRef = useRef(false);
  const noteShipmentIdRef = useRef<string | null>(null);
  const qrVisibleRef = useRef(false);
  const pickupValidatedRef = useRef(false);
  const shipmentIdRef = useRef<string | undefined>(shipmentId);
  const abandonedRef = useRef(false);

  useEffect(() => {
    qrVisibleRef.current = qrVisible;
  }, [qrVisible]);

  useEffect(() => {
    shipmentIdRef.current = shipmentId;
  }, [shipmentId]);

  useEffect(() => {
    return () => {
      abandonedRef.current = true;
      if (!qrVisibleRef.current || pickupValidatedRef.current) return;
      const activeSession = getSession();
      const targetId = shipmentIdRef.current;
      if (!activeSession || !targetId) return;
      // Si se abandona el QR sin validar la recogida, se descarta la evidencia.
      void discardPickupEvidence(activeSession, targetId).catch(error => {
        console.warn('No fue posible descartar la evidencia de recogida:', error);
      });
    };
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('qr-generado-standalone');
    return () => document.body.classList.remove('qr-generado-standalone');
  }, [embedded]);

  useEffect(
    () => () => {
      cameraRequestRef.current += 1;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    },
    [],
  );

  const revealQr = useCallback((
    target: VisibleShipment,
    targetLocation: PickupLocation | null,
    token: string,
    issuedAt: string,
  ) => {
    const payload = buildPickupPayload(target, targetLocation, token);
    if (!payload) return false;
    setQrPayload(payload);
    setQrVisible(true);
    qrVisibleRef.current = true;
    setEvidenceVisible(false);
    setQrGeneratedAt(issuedAt);
    return true;
  }, []);

  useEffect(() => {
    let cancelled = false;
    pickupValidatedRef.current = false;
    qrVisibleRef.current = false;
    setCurrentShipment(null);
    setPhoto('');
    setLocation(null);
    setPhotoError('');
    setLocationError('');
    setSavingEvidence(false);
    setEvidenceVisible(false);
    setQrVisible(false);
    setQrPayload('');
    setQrGeneratedAt(null);
    setPickupDoneOpen(false);
    setPickupErrorOpen(false);
    setNoteText('');

    const load = loaderRef.current;
    if (!shipmentId || !load) {
      setEvidenceVisible(true);
      return () => {
        cancelled = true;
      };
    }

    void load(shipmentId)
      .then(loaded => {
        if (cancelled) return;
        if (!loaded) {
          setEvidenceVisible(true);
          showToast('No se encontró el envío', 'error');
          return;
        }
        setCurrentShipment(loaded);
        const savedLocation = locationFromShipment(loaded);
        if (String(loaded.status || '').trim().toUpperCase() !== 'PENDIENTE_RECOGIDA') {
          // Si la recogida ya ocurrió, la evidencia debe conservarse.
          pickupValidatedRef.current = true;
        }
        if (loaded.pickup_evidence_at && savedLocation) {
          setLocation(savedLocation);
          const session = getSession();
          if (!session) {
            setEvidenceVisible(true);
            showToast('Sesión no disponible', 'error');
          } else {
            void issuePickupQr(session, loaded.id)
              .then(token => {
                if (!cancelled) revealQr(loaded, savedLocation, token.token, token.issued_at);
              })
              .catch(error => {
                if (!cancelled) {
                  setEvidenceVisible(true);
                  showToast(errorMessage(error, 'No se pudo emitir el QR de recogida'), 'error');
                }
              });
          }
        } else {
          setEvidenceVisible(true);
        }
        if (!loaded.carrier_id) showToast('El envío aún no tiene transportador asignado', 'info');
      })
      .catch(() => {
        if (cancelled) return;
        setEvidenceVisible(true);
        showToast('No se pudo cargar el QR del envío', 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [shipmentId, showToast, revealQr]);

  useEffect(() => {
    if (!pickupDoneOpen) return undefined;
    const focusTimer = window.setTimeout(() => noteInputRef.current?.focus(), 150);
    return () => window.clearTimeout(focusTimer);
  }, [pickupDoneOpen]);

  const stopPickupCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    cameraStartingRef.current = false;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // El navegador pudo haber detenido la reproducción.
      }
      video.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startPickupCamera = async () => {
    if (photo || cameraStartingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError('La cámara no está disponible. Usa “Subir foto” para adjuntar la imagen.');
      photoInputRef.current?.click();
      return;
    }

    cameraStartingRef.current = true;
    setPhotoError('');
    const requestId = cameraRequestRef.current + 1;
    cameraRequestRef.current = requestId;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (cameraRequestRef.current !== requestId) {
        stopMediaStream(stream);
        return;
      }
      const video = videoRef.current;
      if (!video) {
        stopMediaStream(stream);
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      setCameraActive(true);
      await video.play().catch(() => undefined);
    } catch (error) {
      stopPickupCamera();
      const name = error instanceof DOMException ? error.name : '';
      setPhotoError(
        name === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Puedes subir una foto desde el dispositivo.'
          : 'No fue posible iniciar la cámara. Usa “Subir foto”.',
      );
    } finally {
      cameraStartingRef.current = false;
    }
  };

  const capturePickupPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setPhotoError('La cámara todavía no está lista.');
      return;
    }
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      setPhotoError('No fue posible capturar la fotografía.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    stopPickupCamera();
    setPhoto(dataUrl);
    setPhotoError('');
    showToast('Fotografía de recogida capturada', 'success');
  };

  const handlePhotoFile = async (file: File) => {
    try {
      const dataUrl = await readPickupPhoto(file);
      stopPickupCamera();
      setPhoto(dataUrl);
      setPhotoError('');
      showToast('Fotografía de recogida cargada', 'success');
    } catch (error) {
      setPhotoError(errorMessage(error, 'No fue posible cargar la foto'));
    }
  };

  const changePhoto = () => {
    setPhoto('');
    setPhotoError('');
    stopPickupCamera();
  };

  const requestLocation = async () => {
    if (!navigator.geolocation) {
      setLocationError('Este navegador no permite obtener la ubicación.');
      return;
    }
    setLocationBusy(true);
    setLocationError('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      setLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
      showToast('Ubicación de recogida registrada', 'success');
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? Number((error as { code?: unknown }).code) : 0;
      const message =
        code === 1
          ? 'Permiso de ubicación denegado. Actívalo para generar el QR.'
          : code === 2
            ? 'La ubicación no está disponible. Verifica el GPS.'
            : code === 3
              ? 'Se agotó el tiempo para obtener la ubicación.'
              : 'No fue posible obtener la ubicación.';
      setLocationError(message);
    } finally {
      setLocationBusy(false);
    }
  };

  const locationText = formatPickupLocation(location);
  const hasPhoto = Boolean(photo);
  const hasLocation = Boolean(locationText);
  const canContinue = hasPhoto && hasLocation && !savingEvidence;

  const evidenceStatus = savingEvidence
    ? 'Guardando la foto y la ubicación…'
    : hasPhoto && hasLocation
      ? 'Todo listo. El QR incluirá la ubicación registrada.'
      : !hasPhoto && !hasLocation
        ? 'Completa la foto y la ubicación para continuar.'
        : !hasPhoto
          ? 'Falta tomar la fotografía del paquete.'
          : 'Falta registrar la ubicación de recogida.';

  const saveAndRevealQr = async () => {
    if (savingEvidence) return;
    if (!photo) {
      setPhotoError('Debes tomar o subir una fotografía del paquete.');
      return;
    }
    if (!location) {
      setLocationError('Debes registrar la ubicación de recogida.');
      return;
    }

    if (!shipmentId) {
      const demoPayload = `EC1.R.DEMO?lat=${Number(location.lat).toFixed(7)}&lng=${Number(location.lng).toFixed(7)}`;
      setQrPayload(demoPayload);
      setQrVisible(true);
      setEvidenceVisible(false);
      setQrGeneratedAt(new Date().toISOString());
      return;
    }

    setSavingEvidence(true);
    try {
      const saveEvidence = evidenceRef.current ?? defaultSavePickupEvidence;
      const updated = await saveEvidence(shipmentId, {
        photoDataUrl: photo,
        latitude: location.lat,
        longitude: location.lng,
        accuracyM: location.accuracy,
      });
      if (abandonedRef.current) {
        const activeSession = getSession();
        if (activeSession) {
          void discardPickupEvidence(activeSession, shipmentId).catch(error => {
            console.warn('No fue posible descartar la evidencia de recogida:', error);
          });
        }
        return;
      }
      if (updated) setCurrentShipment(updated);
      const target = updated ?? currentShipment;
      if (!target) throw new Error('No se pudo generar el código QR');
      const activeSession = getSession();
      if (!activeSession) throw new Error('Sesión no disponible');
      const token = await issuePickupQr(activeSession, target.id);
      const savedLocation = locationFromShipment(target) || location;
      setLocation(savedLocation);
      if (!revealQr(target, savedLocation, token.token, token.issued_at)) {
        throw new Error('No se pudo generar el código QR');
      }
      showToast('Foto y ubicación registradas. El QR ya está disponible.', 'success');
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo guardar la evidencia de recogida'), 'error');
    } finally {
      setSavingEvidence(false);
    }
  };

  const regeneratePickupQr = useCallback(async () => {
    if (!shipmentId) {
      setQrGeneratedAt(new Date().toISOString());
      return;
    }
    const activeSession = getSession();
    if (!activeSession) {
      showToast('Sesión no disponible', 'error');
      return;
    }
    try {
      const token = await issuePickupQr(activeSession, shipmentId);
      const target = currentShipment;
      if (!target) throw new Error('No se pudo cargar el envío');
      if (!revealQr(target, location, token.token, token.issued_at)) {
        throw new Error('No se pudo generar el código QR');
      }
      showToast('QR de recogida renovado por 15 minutos', 'success');
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo renovar el QR de recogida'), 'error');
    }
  }, [currentShipment, location, revealQr, shipmentId, showToast]);

  const finalizePickup = useCallback(() => {
    window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
    window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
    if (embedded) window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
    else window.history.back();
  }, [embedded]);

  const closePickupError = useCallback(() => {
    setPickupErrorOpen(false);
    if (embedded) window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
  }, [embedded]);

  const handleCompletePickup = async () => {
    if (checkingPickup) return;
    const load = loaderRef.current;
    if (!shipmentId || !load) {
      showToast('No se puede confirmar la recogida', 'error');
      return;
    }
    setCheckingPickup(true);
    try {
      const fresh = await load(shipmentId);
      const status = String(fresh?.status || '').trim().toUpperCase();
      if (status !== 'EN_TRANSITO') {
        setPickupErrorOpen(true);
        return;
      }
      const session = getSession();
      if (!session) {
        showToast('Sesión vencida: inicia sesión nuevamente', 'error');
        return;
      }
      await validatePickup(session, shipmentId);
      pickupValidatedRef.current = true;
      noteShipmentIdRef.current = shipmentId;
      setNoteText('');
      setPickupDoneOpen(true);
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo validar la recogida'), 'error');
    } finally {
      setCheckingPickup(false);
    }
  };

  const handleSaveNote = async () => {
    const observation = noteText.trim();
    const targetId = noteShipmentIdRef.current;
    if (!targetId || !observation || savingNote) return;
    setSavingNote(true);
    try {
      const saveNote = noteRef.current ?? defaultAddObservation;
      await saveNote(targetId, observation);
      showToast('Observación guardada', 'success');
      setPickupDoneOpen(false);
      finalizePickup();
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo guardar la observación'), 'error');
    } finally {
      setSavingNote(false);
    }
  };

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pickupErrorOpen) {
        closePickupError();
      } else if (pickupDoneOpen) {
        setPickupDoneOpen(false);
        finalizePickup();
      }
    };
    document.addEventListener('keydown', onKeydown);
    return () => document.removeEventListener('keydown', onKeydown);
  }, [closePickupError, finalizePickup, pickupDoneOpen, pickupErrorOpen]);

  return (
    <div className={`legacy-page qr-generado-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <QrToast toast={toast} />

      <main className="main-container">
        {evidenceVisible && (
          <div className="glass-card pickup-evidence-card" id="pickupEvidenceCard">
            <div className="qr-header">
              <span className="icon">📸</span>
              <h3>FOTO Y UBICACIÓN DE RECOGIDA</h3>
            </div>
            <p className="pickup-evidence-copy">
              Antes de mostrar el código de recogida debes fotografiar el paquete y registrar la ubicación.
              Las coordenadas se incluirán en el QR que leerá el transportador.
            </p>

            <div className="pickup-evidence-grid">
              <section className="pickup-evidence-step" aria-labelledby="pickupPhotoTitle">
                <div className="pickup-evidence-step-head">
                  <span className="pickup-evidence-step-number">1</span>
                  <div>
                    <h4 id="pickupPhotoTitle">Fotografía del paquete</h4>
                    <p>Toma la foto en el lugar de recogida, con el paquete completo y visible.</p>
                  </div>
                </div>

                {photo ? (
                  <div className="pickup-photo-preview" id="pickupPhotoPreviewWrap">
                    <img id="pickupPhotoPreview" src={photo} alt="Fotografía del paquete para la recogida" />
                    <button className="pickup-evidence-link" id="pickupPhotoChange" type="button" onClick={changePhoto}>
                      Cambiar foto
                    </button>
                  </div>
                ) : (
                  <div className="pickup-camera-stage" id="pickupCameraStage">
                    <video
                      id="pickupCameraVideo"
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      hidden={!cameraActive}
                      aria-label="Cámara para fotografiar el paquete"
                    />
                    {!cameraActive && (
                      <div className="pickup-camera-placeholder" id="pickupCameraPlaceholder">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                          <circle cx="12" cy="13" r="4" />
                        </svg>
                        <span>Inicia la cámara o sube una foto del paquete.</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="pickup-evidence-actions">
                  {!photo && !cameraActive && (
                    <button
                      className="btn btn-secondary pickup-evidence-action"
                      id="pickupCameraStart"
                      type="button"
                      onClick={() => {
                        void startPickupCamera();
                      }}
                    >
                      Iniciar cámara
                    </button>
                  )}
                  {!photo && cameraActive && (
                    <button
                      className="btn btn-secondary pickup-evidence-action"
                      id="pickupCameraCapture"
                      type="button"
                      onClick={capturePickupPhoto}
                    >
                      Capturar foto
                    </button>
                  )}
                  <label className="pickup-evidence-upload" htmlFor="pickupPhotoInput">
                    Subir foto
                  </label>
                  <input
                    ref={photoInputRef}
                    id="pickupPhotoInput"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void handlePhotoFile(file);
                    }}
                  />
                </div>
                {photoError && (
                  <p className="pickup-evidence-error" id="pickupPhotoError">
                    {photoError}
                  </p>
                )}
              </section>

              <section className="pickup-evidence-step" aria-labelledby="pickupLocationTitle">
                <div className="pickup-evidence-step-head">
                  <span className="pickup-evidence-step-number">2</span>
                  <div>
                    <h4 id="pickupLocationTitle">Ubicación de recogida</h4>
                    <p>Registra el GPS del lugar donde se entregará el paquete al transportador.</p>
                  </div>
                </div>
                <div className={`pickup-location-box${locationText ? ' is-ready' : ''}`} id="pickupLocationBox">
                  <span className="pickup-location-icon" aria-hidden="true">📍</span>
                  <div>
                    <strong id="pickupLocationTitleText">
                      {locationText ? 'Ubicación registrada' : 'Sin ubicación registrada'}
                    </strong>
                    <span id="pickupLocationDetailText">
                      {locationText || 'Presiona “Obtener ubicación” para capturar las coordenadas.'}
                    </span>
                  </div>
                </div>
                <div className="pickup-evidence-actions">
                  <button
                    className="btn btn-secondary pickup-evidence-action"
                    id="pickupLocationBtn"
                    type="button"
                    disabled={locationBusy}
                    onClick={() => {
                      void requestLocation();
                    }}
                  >
                    {locationBusy
                      ? 'Obteniendo ubicación…'
                      : locationText
                        ? 'Actualizar ubicación'
                        : 'Obtener ubicación'}
                  </button>
                </div>
                {locationError && (
                  <p className="pickup-evidence-error" id="pickupLocationError">
                    {locationError}
                  </p>
                )}
              </section>
            </div>

            <div className="pickup-evidence-footer">
              <span className="pickup-evidence-status" id="pickupEvidenceStatus">
                {evidenceStatus}
              </span>
              <button
                className="primary-cta pickup-evidence-continue"
                id="pickupEvidenceContinue"
                type="button"
                disabled={!canContinue}
                onClick={() => {
                  void saveAndRevealQr();
                }}
              >
                <span>{savingEvidence ? 'Guardando evidencia…' : 'Generar código QR'}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {qrVisible && (
          <div className="glass-card qr-card" id="qrCard">
            <QrStandardCard
              caseType="pickup"
              value={qrPayload}
              code={currentShipment?.code}
              subtitle={currentShipment ? `${currentShipment.origin} → ${currentShipment.destination}` : null}
              generatedAt={qrGeneratedAt}
              location={location}
              qrId="qrCode"
              cardId="qrStandardCard"
              timerId="qrTimer"
              timerTextId="timerText"
              onRegenerate={() => { void regeneratePickupQr(); }}
            />
          </div>
        )}

        {qrVisible && (
          <button className="primary-cta" id="completePickupBtn" type="button" disabled={checkingPickup} onClick={() => { void handleCompletePickup(); }}>
            <span>Validar Recogida</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </button>
        )}
      </main>

      <div
        className={`modal-overlay${pickupDoneOpen ? ' active' : ''}`}
        id="pickupDoneOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pickupDoneTitle"
        aria-hidden={!pickupDoneOpen}
      >
        <div className="modal">
          <div className="modal-header">
            <h3 id="pickupDoneTitle">
              <svg
                id="pickupDoneIcon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                onClick={() => {
                  setPickupDoneOpen(false);
                  finalizePickup();
                }}
              >
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              EL PAQUETE YA SE ENCUENTRA EN TRÁNSITO
            </h3>
            <button
              className="modal-close"
              id="pickupDoneClose"
              type="button"
              aria-label="Cerrar"
              onClick={() => {
                setPickupDoneOpen(false);
                finalizePickup();
              }}
            >
              ×
            </button>
          </div>
          <div className="modal-body">
            <p className="pickup-note-hint">La recogida quedó registrada. Puedes dejar una observación (opcional).</p>
            <textarea
              ref={noteInputRef}
              id="pickupNoteInput"
              className="pickup-note-input"
              rows={4}
              maxLength={1000}
              placeholder="Ej.: El transportista llegó puntual y el paquete iba bien embalado..."
              value={noteText}
              onChange={event => setNoteText(event.target.value)}
            />
          </div>
          <div className="modal-footer">
            <div className="pickup-note-actions">
              <button
                className="action-btn pickup-note-omitir"
                id="pickupNoteOmitir"
                type="button"
                onClick={() => {
                  setPickupDoneOpen(false);
                  finalizePickup();
                }}
              >
                <span className="action-btn-label">Omitir</span>
              </button>
              <button
                className="primary-cta pickup-note-save"
                id="pickupNoteSave"
                type="button"
                disabled={!noteText.trim() || savingNote}
                onClick={() => {
                  void handleSaveNote();
                }}
              >
                <span>Guardar observación</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`modal-overlay${pickupErrorOpen ? ' active' : ''}`}
        id="pickupErrorOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pickupErrorTitle"
        aria-hidden={!pickupErrorOpen}
        onClick={event => {
          if (event.target === event.currentTarget) closePickupError();
        }}
      >
        <div className="modal">
          <div className="modal-header">
            <h3 id="pickupErrorTitle">No se puede validar la recogida</h3>
            <button className="modal-close" id="pickupErrorClose" type="button" aria-label="Cerrar mensaje" onClick={closePickupError}>
              ×
            </button>
          </div>
          <div className="modal-body">
            <p className="pickup-error-message">
              No es posible completar el proceso de recogida el transportador a un no ha leido el QR de Recogida del envío
            </p>
          </div>
          <div className="modal-footer">
            <button className="primary-cta" id="pickupErrorDismiss" type="button" onClick={closePickupError}>
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
