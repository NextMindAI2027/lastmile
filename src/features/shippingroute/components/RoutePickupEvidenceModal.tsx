import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getSession, issueGroupPickupQr, savePickupEvidence } from '../../../services/auth';
import { QrStandardModal } from '../../../shared/qr/QrStandard';

export type RoutePickupPackage = {
  packageId: string;
  shipmentId: string;
  code: string;
  description?: string;
};

type Props = {
  recipientName: string;
  routeId: string;
  recipientId: string;
  carrierId?: string | null;
  groupCode: string;
  packages: RoutePickupPackage[];
  onClose: () => void;
  onSaved: (count: number) => void;
};

type PickupLocation = {
  lat: number;
  lng: number;
  accuracy: number | null;
};

function compactUuid(value: string) {
  const hex = String(value || '').replace(/-/g, '');
  if (hex.length !== 32) return '';
  const bytes = new Uint8Array(16);
  for (let index = 0; index < 16; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function buildGroupQrPayload(
  groupCode: string,
  carrierId: string,
  routeId: string,
  recipientId: string,
  shipmentIds: string[],
  location: PickupLocation | null,
  token: string,
) {
  const carrier = compactUuid(carrierId);
  const route = compactUuid(routeId);
  const recipient = compactUuid(recipientId);
  const ids = shipmentIds.map(compactUuid).filter(Boolean).join('.');
  if (!carrier || !route || !recipient || !ids) return '';
  const params = new URLSearchParams();
  params.set('r', route);
  params.set('t', recipient);
  params.set('s', ids);
  params.set('k', token);
  if (location) {
    params.set('lat', String(Number(location.lat).toFixed(7)));
    params.set('lng', String(Number(location.lng).toFixed(7)));
    if (location.accuracy != null && Number.isFinite(location.accuracy)) {
      params.set('acc', String(Math.round(location.accuracy)));
    }
  }
  return `EC1.RG.${groupCode}.${carrier}?${params.toString()}`;
}

function formatLocation(location: PickupLocation) {
  const accuracy = location.accuracy != null && Number.isFinite(location.accuracy)
    ? ` (±${Math.round(location.accuracy)} m)`
    : '';
  return `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}${accuracy}`;
}

export default function RoutePickupEvidenceModal({
  recipientName,
  routeId,
  recipientId,
  carrierId,
  groupCode,
  packages,
  onClose,
  onSaved,
}: Props) {
  const [photo, setPhoto] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [location, setLocation] = useState<PickupLocation | null>(null);
  const [locationError, setLocationError] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function disposeCamera() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function stopCamera() {
    disposeCamera();
    setCameraActive(false);
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      disposeCamera();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const startCamera = async () => {
    if (cameraStarting || cameraActive) return;
    setPhotoError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError('La cámara no está disponible. Usa “Subir foto” para adjuntar la imagen.');
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
        await videoRef.current.play().catch(() => {});
      } else {
        setCameraActive(true);
      }
    } catch (cause) {
      stopCamera();
      const name = (cause as { name?: string } | null)?.name;
      setPhotoError(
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
    stopCamera();
    setPhoto(dataUrl);
    setPhotoError('');
  };

  const handlePhotoFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Selecciona un archivo de imagen válido.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      stopCamera();
      setPhoto(String(reader.result || ''));
      setPhotoError('');
    };
    reader.onerror = () => setPhotoError('No fue posible cargar la imagen.');
    reader.readAsDataURL(file);
  };

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Este navegador no permite obtener la ubicación.');
      return;
    }
    setLocationLoading(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      position => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        });
        setLocationLoading(false);
      },
      error => {
        const code = Number(error?.code);
        setLocationError(
          code === 1
            ? 'Permiso de ubicación denegado. Actívalo para registrar la recogida.'
            : code === 2
              ? 'La ubicación no está disponible. Verifica el GPS.'
              : code === 3
                ? 'Se agotó el tiempo para obtener la ubicación.'
                : 'No fue posible obtener la ubicación.',
        );
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const saveEvidence = async () => {
    if (!photo || !location || saving) return;
    const session = getSession();
    if (!session) {
      setSaveError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    setSaving(true);
    setSaveError('');
    const payload = {
      photoDataUrl: photo,
      latitude: location.lat,
      longitude: location.lng,
      accuracyM: location.accuracy,
    };
    const failed: string[] = [];
    let savedCount = 0;
    for (const pkg of packages) {
      try {
        await savePickupEvidence(session, pkg.shipmentId, payload);
        savedCount += 1;
      } catch (cause) {
        failed.push(`${pkg.code}: ${cause instanceof Error ? cause.message : 'Error al guardar'}`);
      }
    }
    setSaving(false);
    if (failed.length > 0) {
      setSaveError(
        `Se registró la evidencia en ${savedCount} de ${packages.length} paquete(s). ${failed.join(' · ')}`,
      );
      return;
    }
    try {
      const token = await issueGroupPickupQr(session, routeId, recipientId);
      setQrToken(token.token);
      setSavedAt(token.issued_at);
      setSaved(true);
      onSaved(savedCount);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'No fue posible emitir el QR grupal');
    }
  };

  const groupQrValue = carrierId && location && packages.length > 0 && qrToken
    ? buildGroupQrPayload(groupCode, carrierId, routeId, recipientId, packages.map(pkg => pkg.shipmentId), location, qrToken)
    : '';

  const refreshGroupQr = async () => {
    const session = getSession();
    if (!session) {
      setSaveError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    setSaveError('');
    try {
      const token = await issueGroupPickupQr(session, routeId, recipientId);
      setQrToken(token.token);
      setSavedAt(token.issued_at);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'No fue posible renovar el QR grupal');
    }
  };

  if (saved) {
    return (
      <QrStandardModal
        caseType="group-pickup"
        value={groupQrValue}
        code={groupCode}
        modalTitle="Recogida preparada"
        modalSubtitle={`Parada ${recipientName} · ${packages.length} paquete(s)`}
        generatedAt={savedAt}
        location={location}
        locationId="routePickupQrLocation"
        generatedAtId="routePickupQrGeneratedAt"
        qrId="routePickupQrCode"
        overlayId="routePickupQrOverlay"
        titleId="routePickupTitle"
        status={saveError ? 'error' : groupQrValue ? 'ready' : 'error'}
        statusMessage={saveError || 'No se pudo generar el QR grupal: la ruta no tiene transportador asignado.'}
        onClose={onClose}
        onRegenerate={() => { void refreshGroupQr(); }}
        extraMeta={[
          { label: 'Parada', value: recipientName },
          { label: 'Paquetes', value: String(packages.length) },
        ]}
        footer={(
          <button type="button" className="shipping-route-primary qr-standard-primary" onClick={onClose}>
            Cerrar
          </button>
        )}
      >
        <ul className="qr-standard-package-list">
          {packages.map(pkg => (
            <li key={pkg.shipmentId}>
              <strong>{pkg.code}</strong>
              <span>{pkg.description || 'Paquete'}</span>
            </li>
          ))}
        </ul>
      </QrStandardModal>
    );
  }

  return createPortal(
    <div
      className="shipping-route-modal-overlay"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="shipping-route-modal route-pickup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="routePickupTitle"
      >
        <h2 id="routePickupTitle">Recogida de paquetes</h2>
        <p>
          Parada: {recipientName} · {packages.length} paquete(s) seleccionado(s).
        </p>

        <ul className="route-pickup-packages">
          {packages.map(pkg => (
            <li key={pkg.shipmentId}>
              <strong>{pkg.code}</strong>
              <span>{pkg.description || 'Paquete'}</span>
            </li>
          ))}
        </ul>

        <div className="route-pickup-section">
          <h3>Fotografía de recogida</h3>
          {photo ? (
            <div className="route-pickup-photo-preview">
              <img src={photo} alt="Fotografía de recogida" />
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => {
                  setPhoto('');
                  setPhotoError('');
                }}
              >
                Cambiar foto
              </button>
            </div>
          ) : (
            <>
              <div className="route-pickup-camera-wrap" hidden={!cameraActive}>
                <video ref={videoRef} className="route-pickup-camera" autoPlay muted playsInline />
              </div>
              <div className="route-pickup-actions">
                {cameraActive ? (
                  <>
                    <button type="button" className="shipping-route-primary" onClick={capturePhoto}>
                      Capturar foto
                    </button>
                    <button type="button" className="shipping-route-secondary" onClick={stopCamera}>
                      Cancelar cámara
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="shipping-route-primary"
                      onClick={() => void startCamera()}
                      disabled={cameraStarting}
                    >
                      {cameraStarting ? 'Abriendo cámara…' : 'Tomar foto'}
                    </button>
                    <button
                      type="button"
                      className="shipping-route-secondary"
                      onClick={() => fileRef.current?.click()}
                    >
                      Subir foto
                    </button>
                  </>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  handlePhotoFile(file);
                }}
              />
            </>
          )}
          {photoError && <p className="route-pickup-error" role="alert">{photoError}</p>}
        </div>

        <div className="route-pickup-section">
          <h3>Ubicación de recogida</h3>
          <div className={`route-pickup-location${location ? ' ready' : ''}`}>
            <div>
              <strong>{location ? 'Ubicación registrada' : 'Sin ubicación registrada'}</strong>
              <span>{location ? formatLocation(location) : 'Obtén las coordenadas de la recogida.'}</span>
            </div>
            <button
              type="button"
              className="shipping-route-secondary"
              onClick={captureLocation}
              disabled={locationLoading}
            >
              {locationLoading ? 'Obteniendo…' : location ? 'Actualizar ubicación' : 'Obtener ubicación'}
            </button>
          </div>
          {locationError && <p className="route-pickup-error" role="alert">{locationError}</p>}
        </div>

        {saveError && <p className="route-pickup-error" role="alert">{saveError}</p>}

        <div className="shipping-route-modal-actions">
          <button type="button" className="shipping-route-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button
            type="button"
            className="shipping-route-primary"
            onClick={() => void saveEvidence()}
            disabled={!photo || !location || saving}
          >
            {saving ? 'Guardando…' : 'Guardar evidencia'}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
