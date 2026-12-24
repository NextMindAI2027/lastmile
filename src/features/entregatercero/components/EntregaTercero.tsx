import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import SignaturePad from '../../confirmacionrecepcion/components/SignaturePad';
import qrcode from '../../../services/qrCode';
import {
  deliverToThirdParty,
  getGeoConfig,
  getShipmentReceipt,
  type AuthSession,
  type ShipmentReceipt,
  type VisibleShipment,
} from '../../../services/auth';
import './entrega-tercero.css';

export type ThirdPartyDeliveryTarget = {
  shipmentId: string;
  code: string;
  recipientName?: string;
  recipientEmail?: string;
};

type Props = ThirdPartyDeliveryTarget & {
  session: AuthSession;
  onClose: () => void;
  onDelivered: (shipment: VisibleShipment) => void;
};

type DeliveryLocation = {
  lat: number;
  lng: number;
  accuracy: number;
  address: string;
};

type ToastState = {
  message: string;
  type: 'success' | 'error' | 'info';
  id: number;
};

const MAX_PHOTO_WIDTH = 1280;
const PHOTO_QUALITY = 0.86;

function formatDeliveryDate(value: Date | null): string {
  if (!value || Number.isNaN(value.getTime())) return 'Se registrará al confirmar la entrega';
  return value.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCoordinates(location: DeliveryLocation): string {
  return `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)} (±${Math.round(location.accuracy)} m)`;
}

function formatNumber(value: string | number | null | undefined, suffix: string): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return `Sin dato ${suffix}`.trim();
  return `${number.toLocaleString('es-CO', { maximumFractionDigits: 2 })} ${suffix}`.trim();
}

function QrCode({ value, size = 200 }: { value: string; size?: number }) {
  const matrix = useMemo(() => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      const count = qr.getModuleCount();
      const margin = 4;
      let path = '';
      for (let row = 0; row < count; row += 1) {
        for (let column = 0; column < count; column += 1) {
          if (qr.isDark(row, column)) path += `M${column} ${row}h1v1h-1z`;
        }
      }
      return { count, margin, path };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return <p className="et-qr-error">No fue posible generar el código QR.</p>;
  }

  const dimension = matrix.count + matrix.margin * 2;
  return (
    <svg
      className="et-qr-svg"
      viewBox={`${-matrix.margin} ${-matrix.margin} ${dimension} ${dimension}`}
      width={size}
      height={size}
      role="img"
      aria-label="Código QR de la entrega"
    >
      <rect
        x={-matrix.margin}
        y={-matrix.margin}
        width={dimension}
        height={dimension}
        fill="#ffffff"
      />
      <path d={matrix.path} fill="#0a0e27" />
    </svg>
  );
}

export default function EntregaTercero({
  shipmentId,
  code,
  recipientName,
  recipientEmail,
  session,
  onClose,
  onDelivered,
}: Props) {
  const [receipt, setReceipt] = useState<ShipmentReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [validated, setValidated] = useState(false);
  const [documentValue, setDocumentValue] = useState('');
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDraft, setSignatureDraft] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [signatureSaved, setSignatureSaved] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [location, setLocation] = useState<DeliveryLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [requireDeliveryLocation, setRequireDeliveryLocation] = useState(false);
  const [deliveryTime, setDeliveryTime] = useState<Date | null>(null);
  const [discrepancyOpen, setDiscrepancyOpen] = useState(false);
  const [discrepancyText, setDiscrepancyText] = useState('');
  const [discrepancyNote, setDiscrepancyNote] = useState('');
  const [discrepancyError, setDiscrepancyError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const [deliveredShipment, setDeliveredShipment] = useState<VisibleShipment | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const documentRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const toastCounter = useRef(0);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    toastCounter.current += 1;
    setToast({ message, type, id: toastCounter.current });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    getGeoConfig(session)
      .then(config => {
        if (active) setRequireDeliveryLocation(Boolean(config.validate_delivery_location));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    getShipmentReceipt(session, shipmentId)
      .then((data) => {
        if (cancelled) return;
        setReceipt(data);
        if (!data.recipient_not_registered) {
          setLoadError('Este envío tiene un receptor registrado; la entrega se confirma con el QR del receptor.');
          return;
        }
        if (data.status === 'ENTREGADO') {
          setLoadError('Este envío ya figura como entregado.');
          return;
        }
        if (data.third_party_recipient_document) {
          setDocumentValue(data.third_party_recipient_document);
        }
      })
      .catch((cause) => {
        if (cancelled) return;
        setLoadError(
          cause instanceof Error ? cause.message : 'No fue posible cargar los datos del envío.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, shipmentId]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => {
      setCameraError('No fue posible iniciar la vista previa de la cámara.');
    });
  }, [cameraActive]);

  const isDelivered = delivered || Boolean(deliveredShipment);
  const recipientNameValue =
    receipt?.destination_contact?.trim() || recipientName?.trim() || 'Receptor no registrado';
  const recipientPhoneValue = receipt?.destination_phone?.trim() || 'No registrado';
  const recipientAddressValue = receipt?.destination?.trim() || 'No registrada';
  const packageValue = receipt
    ? `${receipt.description || 'Paquete'} · ${formatNumber(receipt.weight_kg, 'kg')} · ${formatNumber(receipt.length_cm, 'cm')} × ${formatNumber(receipt.width_cm, 'cm')} × ${formatNumber(receipt.height_cm, 'cm')}`
    : 'Cargando información del paquete';
  const shipmentCode = receipt?.code || code;
  const trackingCode = deliveredShipment?.code || shipmentCode;
  const deliveredAt = deliveredShipment?.actual_delivery_at
    ? new Date(deliveredShipment.actual_delivery_at)
    : deliveryTime;
  const trackingUrl = useMemo(
    () => `${window.location.origin}/confirmacionexitosa?shipmentId=${encodeURIComponent(shipmentId)}`,
    [shipmentId],
  );
  const locationLabel = location
    ? location.address || formatCoordinates(location)
    : 'No registrada';

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        codigoConsulta: trackingCode,
        linkConsulta: trackingUrl,
        pedido: {
          id: shipmentId,
          receptor: recipientNameValue,
          documento: documentValue.trim(),
          telefono: recipientPhoneValue,
          direccion: recipientAddressValue,
        },
        ubicacion: location
          ? {
              lat: location.lat,
              lng: location.lng,
              precision: `${Math.round(location.accuracy)}m`,
              direccion: location.address || null,
            }
          : null,
        estado: 'Entregado',
        horaEntrega: deliveredAt && !Number.isNaN(deliveredAt.getTime()) ? deliveredAt.toISOString() : null,
      }),
    [
      deliveredAt,
      documentValue,
      location,
      recipientAddressValue,
      recipientNameValue,
      recipientPhoneValue,
      shipmentId,
      trackingCode,
      trackingUrl,
    ],
  );

  const missingItems = useMemo(() => {
    const missing: string[] = [];
    if (!validated) missing.push('validar datos del receptor');
    if (documentValue.trim().length < 3) missing.push('documento del receptor');
    if (!signatureSaved) missing.push('firma del receptor');
    if (!photoDataUrl) missing.push('foto de evidencia');
    if (requireDeliveryLocation && !location) missing.push('ubicación GPS');
    return missing;
  }, [documentValue, location, photoDataUrl, requireDeliveryLocation, signatureSaved, validated]);
  const canConfirm = missingItems.length === 0 && !isDelivered && !submitting;

  const requestClose = useCallback(() => {
    if (submitting) return;
    if (isDelivered) {
      stopCamera();
      onClose();
      return;
    }
    const hasProgress =
      validated ||
      hasSignature ||
      signatureSaved ||
      Boolean(photoDataUrl) ||
      Boolean(location) ||
      Boolean(discrepancyNote);
    if (
      !hasProgress ||
      window.confirm('¿Desea salir? Los datos de la entrega que no se hayan confirmado se perderán.')
    ) {
      stopCamera();
      onClose();
    }
  }, [
    discrepancyNote,
    hasSignature,
    isDelivered,
    location,
    onClose,
    photoDataUrl,
    signatureSaved,
    stopCamera,
    submitting,
    validated,
  ]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (discrepancyOpen) {
        setDiscrepancyOpen(false);
        return;
      }
      if (successOpen) {
        setSuccessOpen(false);
        return;
      }
      if (!submitting) requestClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [discrepancyOpen, requestClose, submitting, successOpen]);

  const toggleValidation = () => {
    if (isDelivered) return;
    if (!validated && documentValue.trim().length < 3) {
      setError('Ingresa el documento de identidad del receptor antes de validar los datos.');
      showToast('Ingresa el documento de identidad del receptor.', 'error');
      documentRef.current?.focus();
      return;
    }
    setError('');
    setValidated((current) => !current);
  };

  const onValidationKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggleValidation();
  };

  const handleSignatureChange = useCallback(
    (hasValue: boolean) => {
      setHasSignature(hasValue);
      if (!hasValue) {
        setSignatureDraft('');
        setSignatureDataUrl('');
        setSignatureSaved(false);
        stopCamera();
      }
    },
    [stopCamera],
  );

  const handleSignatureExport = useCallback(
    (dataUrl: string) => {
      if (isDelivered) return;
      setSignatureDraft(dataUrl);
      if (signatureSaved) setSignatureSaved(false);
    },
    [isDelivered, signatureSaved],
  );

  const saveSignature = () => {
    if (isDelivered) return;
    if (!hasSignature || !signatureDraft) {
      showToast('Debe firmar antes de guardar.', 'error');
      return;
    }
    setSignatureDataUrl(signatureDraft);
    setSignatureSaved(true);
    showToast('Firma guardada. Ya puede capturar la foto de evidencia.', 'success');
  };

  const startCamera = async () => {
    if (isDelivered) return;
    if (!signatureSaved) {
      showToast('Debe guardar la firma antes de usar la cámara.', 'error');
      return;
    }
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Este dispositivo no permite acceder a la cámara.');
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      showToast('Cámara iniciada.', 'success');
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : '';
      const message =
        name === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Puede subir una foto desde el dispositivo.'
          : name === 'NotFoundError'
            ? 'No se encontró una cámara disponible. Puede subir una foto desde el dispositivo.'
            : cause instanceof Error
              ? cause.message
              : 'No fue posible acceder a la cámara.';
      setCameraError(message);
      showToast(message, 'error');
    }
  };

  const toggleCamera = () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    void startCamera();
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!cameraActive || !video || !video.videoWidth || !video.videoHeight) {
      showToast('La cámara todavía no está lista para capturar.', 'error');
      return;
    }
    const scale = Math.min(1, MAX_PHOTO_WIDTH / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      showToast('No fue posible capturar la fotografía.', 'error');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    setPhotoDataUrl(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
    stopCamera();
    showToast('Foto de evidencia capturada.', 'success');
  };

  const retakePhoto = () => {
    if (isDelivered) return;
    setPhotoDataUrl('');
    setCameraError('');
    void startCamera();
  };

  const handlePhotoUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!signatureSaved) {
      showToast('Debe guardar la firma antes de cargar la foto.', 'error');
      return;
    }
    if (!file.type.startsWith('image/')) {
      showToast('Selecciona un archivo de imagen válido.', 'error');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, MAX_PHOTO_WIDTH / image.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        setPhotoDataUrl(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
        showToast('Foto de evidencia cargada.', 'success');
      }
      URL.revokeObjectURL(objectUrl);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      showToast('No fue posible leer la imagen seleccionada.', 'error');
    };
    image.src = objectUrl;
  };

  const getLocation = async () => {
    if (isDelivered) return;
    if (!navigator.geolocation) {
      setLocationError('Su navegador no soporta geolocalización.');
      return;
    }
    setLocating(true);
    setLocationError('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      const base: DeliveryLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        address: '',
      };
      setLocation(base);
      setDeliveryTime(new Date());
      let address = '';
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${base.lat}&lon=${base.lng}&zoom=18&addressdetails=1`,
          { headers: { 'Accept-Language': 'es' } },
        );
        if (response.ok) {
          const data = (await response.json()) as { display_name?: string };
          address = data.display_name?.trim() || '';
        }
      } catch {
        address = '';
      }
      if (address) {
        setLocation((current) => (current ? { ...current, address } : current));
      }
      showToast('Ubicación obtenida correctamente.', 'success');
    } catch (cause) {
      const code = typeof cause === 'object' && cause !== null && 'code' in cause
        ? Number((cause as { code: unknown }).code)
        : 0;
      const message =
        code === 1
          ? 'Permiso de ubicación denegado.'
          : code === 2
            ? 'Ubicación no disponible. Verifique el GPS.'
            : code === 3
              ? 'Tiempo de espera agotado al obtener la ubicación.'
              : 'No fue posible obtener la ubicación.';
      setLocationError(message);
      showToast(message, 'error');
    } finally {
      setLocating(false);
    }
  };

  const openDiscrepancy = () => {
    if (isDelivered) return;
    setDiscrepancyText(discrepancyNote);
    setDiscrepancyError('');
    setDiscrepancyOpen(true);
  };

  const submitDiscrepancy = () => {
    const value = discrepancyText.trim();
    if (value.length < 5) {
      setDiscrepancyError('Describe brevemente la discrepancia encontrada.');
      return;
    }
    setDiscrepancyNote(value);
    setDiscrepancyOpen(false);
    setDiscrepancyError('');
    showToast('Discrepancia registrada; se incluirá en la observación de la entrega.', 'info');
  };

  const copyToClipboard = async (text: string, successMessage: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMessage, 'success');
        return;
      }
    } catch {
      if (typeof document.execCommand !== 'function') {
        showToast('No fue posible copiar el texto.', 'error');
        return;
      }
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      showToast(successMessage, 'success');
    } catch {
      showToast('No fue posible copiar el texto.', 'error');
    }
    document.body.removeChild(textarea);
  };

  const confirmDelivery = async () => {
    if (isDelivered || submitting) return;
    if (!validated) {
      showToast('Debe validar los datos del receptor.', 'error');
      return;
    }
    if (documentValue.trim().length < 3) {
      showToast('Ingresa el documento de identidad del receptor.', 'error');
      documentRef.current?.focus();
      return;
    }
    if (!signatureSaved || !signatureDataUrl) {
      showToast('Debe guardar la firma del receptor.', 'error');
      return;
    }
    if (!photoDataUrl) {
      showToast('Debe capturar la foto de evidencia.', 'error');
      return;
    }
    if (!window.confirm(
      `¿Confirma la entrega del paquete a ${recipientNameValue}?\n\nSe bloquearán la firma y la foto, se generará el código QR y el envío pasará a Entregado.`,
    )) {
      return;
    }

    setSubmitting(true);
    setError('');
    const notes = ['Datos del receptor verificados por el transportador.'];
    if (discrepancyNote.trim()) notes.push(`Discrepancia reportada: ${discrepancyNote.trim()}`);
    const deliveryTimestamp = new Date();
    setDeliveryTime(deliveryTimestamp);

    try {
      const shipment = await deliverToThirdParty(session, shipmentId, {
        recipientName: recipientNameValue,
        recipientDocument: documentValue.trim(),
        recipientPhone: receipt?.destination_phone || '',
        recipientRelationship: '',
        observacion: notes.join(' '),
        signatureDataUrl,
        photoDataUrls: [photoDataUrl],
        latitude: location?.lat ?? null,
        longitude: location?.lng ?? null,
        accuracyM: location?.accuracy ?? null,
        address: location?.address || '',
      });
      stopCamera();
      setDeliveredShipment(shipment);
      setDelivered(true);
      setSuccessOpen(true);
      onDelivered(shipment);
      showToast(`Entrega confirmada. Código: ${shipment.code}`, 'success');
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'No fue posible registrar la entrega a tercero.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const successRecipient = deliveredShipment?.third_party_recipient_name || recipientNameValue;
  const successDocument = deliveredShipment?.third_party_recipient_document || documentValue.trim();
  const successDeliveryDate = formatDeliveryDate(deliveredAt);
  const successLocation = locationLabel;
  const statusLabel = isDelivered ? 'Entregado' : 'En tránsito';

  const handleSuccessOverlay = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setSuccessOpen(false);
  };

  return createPortal(
    <div className="et-page" role="dialog" aria-modal="true" aria-labelledby="et-page-title">
      <div className="et-background" aria-hidden="true">
        <span className="et-blob et-blob-one" />
        <span className="et-blob et-blob-two" />
        <span className="et-blob et-blob-three" />
      </div>

      <div className="et-shell">
        <header className="et-header">
          <button
            type="button"
            className="et-back"
            onClick={requestClose}
            disabled={submitting}
            aria-label="Volver al panel"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>
          <div className="et-title-block">
            <h1 id="et-page-title">Entrega con Firma</h1>
            <p>
              Receptor no registrado · Envío <strong>{shipmentCode}</strong>
              {recipientEmail ? <> · {recipientEmail}</> : null}
            </p>
          </div>
        </header>

        {loading ? (
          <section className="et-card et-state-card">
            <span className="et-spinner" aria-hidden="true" />
            <p>Cargando los datos del envío…</p>
          </section>
        ) : loadError ? (
          <section className="et-card et-state-card et-state-error">
            <h2>No es posible iniciar la entrega</h2>
            <p>{loadError}</p>
            <button type="button" className="et-btn et-btn-secondary" onClick={onClose}>
              Volver al panel
            </button>
          </section>
        ) : (
          <>
            <section className="et-card" aria-labelledby="et-recipient-title">
              <div className="et-section-header">
                <span className="et-section-icon et-icon-shipment" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </span>
                <h2 id="et-recipient-title" className="et-section-title">Datos del Receptor</h2>
                <span className={`et-badge${validated ? ' is-completed' : ''}`}>
                  {validated ? 'Paso 1 completado' : 'Paso 1'}
                </span>
              </div>

              <div className="et-shipment-strip">
                <strong>Envío:</strong>
                <span className="et-mono">{shipmentCode}</span>
                <span className={`et-status${isDelivered ? ' is-delivered' : ''}`}>
                  <span className="et-status-dot" />
                  {statusLabel}
                </span>
              </div>

              <div className="et-info-grid">
                <div className={`et-info-item${validated ? ' is-verified' : ''}`}>
                  <span className="et-info-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    Nombre completo
                  </span>
                  <span className="et-info-value">{recipientNameValue}</span>
                </div>
                <div className={`et-info-item${validated ? ' is-verified' : ''}`}>
                  <span className="et-info-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72" />
                    </svg>
                    Teléfono
                  </span>
                  <span className="et-info-value">{recipientPhoneValue}</span>
                </div>
                <div className={`et-info-item et-info-wide${validated ? ' is-verified' : ''}`}>
                  <span className="et-info-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    Dirección de entrega
                  </span>
                  <span className="et-info-value">{recipientAddressValue}</span>
                </div>
                <div className={`et-info-item${validated ? ' is-verified' : ''}`}>
                  <span className="et-info-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    Documento de identidad
                  </span>
                  <input
                    ref={documentRef}
                    className="et-document-input"
                    value={documentValue}
                    onChange={(event) => setDocumentValue(event.target.value)}
                    maxLength={40}
                    placeholder="Cédula o documento"
                    inputMode="numeric"
                    disabled={isDelivered}
                    aria-label="Documento de identidad del receptor"
                  />
                </div>
                <div className={`et-info-item${validated ? ' is-verified' : ''}`}>
                  <span className="et-info-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    </svg>
                    Paquete
                  </span>
                  <span className="et-info-value">{packageValue}</span>
                </div>
              </div>

              <div
                className={`et-validation${validated ? ' is-checked' : ''}${isDelivered ? ' is-disabled' : ''}`}
                role="checkbox"
                aria-checked={validated}
                aria-disabled={isDelivered}
                tabIndex={isDelivered ? -1 : 0}
                onClick={toggleValidation}
                onKeyDown={onValidationKeyDown}
              >
                <span className="et-checkbox" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <span className="et-validation-content">
                  <span className="et-validation-title">
                    Confirmo que los datos del receptor son correctos <b>*</b>
                    <span className={`et-check-label${validated ? ' is-verified' : ''}`}>
                      {validated ? 'Verificado' : 'Pendiente'}
                    </span>
                  </span>
                  <span className="et-validation-description">
                    Verifico que los datos mostrados corresponden a la persona que recibe el paquete.
                    Al marcar esta casilla asumo la responsabilidad de la verificación.
                  </span>
                  <button
                    type="button"
                    className="et-discrepancy-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      openDiscrepancy();
                    }}
                    disabled={isDelivered}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 8v4M12 16h.01" />
                    </svg>
                    {discrepancyNote ? 'Editar discrepancia reportada' : 'Reportar discrepancia en los datos'}
                  </button>
                  {discrepancyNote ? (
                    <span className="et-discrepancy-note">
                      <strong>Discrepancia:</strong> {discrepancyNote}
                    </span>
                  ) : null}
                </span>
              </div>
            </section>

            <section
              className={`et-card et-step-card${isDelivered ? ' is-locked' : ''}${signatureSaved ? ' is-signature-saved' : ''}`}
              aria-labelledby="et-signature-title"
            >
              <div className="et-section-header">
                <span className="et-section-icon et-icon-signature" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m12 19 7-7 3 3-7 7-3-3z" />
                    <path d="M18 13 16.5 5.5 2 2l3.5 14.5L13 18l5-5z" />
                    <path d="m2 2 7.586 7.586" />
                    <circle cx="11" cy="11" r="2" />
                  </svg>
                </span>
                <h2 id="et-signature-title" className="et-section-title">Firma del Receptor</h2>
                <span className={`et-badge${signatureSaved ? ' is-completed' : ''}`}>
                  {signatureSaved ? 'Paso 2 completado' : 'Paso 2'}
                </span>
              </div>

              <div className="et-notice et-notice-warning">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
                <p>
                  Al firmar, <strong>{recipientNameValue}</strong> acepta haber recibido el paquete en las
                  condiciones acordadas. La firma queda como comprobante de entrega.
                </p>
              </div>

              <div className={`et-signature-shell${signatureSaved ? ' is-saved' : ''}`}>
                <SignaturePad onChange={handleSignatureChange} onExport={handleSignatureExport} />
              </div>

              <div className="et-signature-footer">
                <span className={`et-signature-state${signatureSaved ? ' is-saved' : ''}`}>
                  <span className="et-status-dot" />
                  {signatureSaved ? 'Firma guardada' : hasSignature ? 'Firma sin guardar' : 'Sin firma'}
                </span>
                <button
                  type="button"
                  className="et-btn et-btn-success"
                  onClick={saveSignature}
                  disabled={isDelivered || signatureSaved || !hasSignature}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  {signatureSaved ? 'Firma guardada' : 'Guardar firma'}
                </button>
              </div>
            </section>

            <section
              className={`et-card et-step-card${isDelivered ? ' is-locked' : ''}`}
              aria-labelledby="et-photo-title"
            >
              <div className="et-section-header">
                <span className="et-section-icon et-icon-photo" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </span>
                <h2 id="et-photo-title" className="et-section-title">Fotografía de Evidencia</h2>
                <span className={`et-badge${photoDataUrl ? ' is-completed' : ''}`}>
                  {photoDataUrl ? 'Paso 3 completado' : 'Paso 3'}
                </span>
              </div>

              <div className="et-recommendations">
                <strong>Recomendaciones para la foto</strong>
                <ul>
                  <li>El destinatario debe aparecer junto con el paquete.</li>
                  <li>Asegure buena iluminación y evite fotos oscuras o con contraluz.</li>
                  <li>El paquete debe verse completo, con etiquetas y número de envío.</li>
                  <li>Capture el rostro del destinatario para futura identificación.</li>
                  <li>La foto debe tomarse en el lugar de entrega.</li>
                </ul>
              </div>

              <div
                className={`et-camera${cameraActive ? ' is-active' : ''}${photoDataUrl ? ' has-photo' : ''}${!signatureSaved ? ' is-locked' : ''}`}
              >
                <video ref={videoRef} autoPlay playsInline muted className="et-camera-video" />
                {photoDataUrl ? (
                  <img className="et-camera-photo" src={photoDataUrl} alt="Foto de evidencia de la entrega" />
                ) : null}
                {!cameraActive && !photoDataUrl ? (
                  <div className="et-camera-placeholder">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <p>
                      {!signatureSaved
                        ? 'Primero debe guardar la firma del receptor para habilitar la cámara.'
                        : 'Presione Iniciar cámara para tomar la fotografía del paquete con el destinatario.'}
                    </p>
                  </div>
                ) : null}
              </div>

              {cameraError ? <p className="et-inline-error">{cameraError}</p> : null}

              <div className="et-camera-controls">
                <button
                  type="button"
                  className="et-btn et-btn-secondary"
                  onClick={toggleCamera}
                  disabled={!signatureSaved || isDelivered || Boolean(photoDataUrl)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                  {cameraActive ? 'Detener cámara' : 'Iniciar cámara'}
                </button>
                {cameraActive ? (
                  <button type="button" className="et-btn et-btn-primary" onClick={capturePhoto} disabled={isDelivered}>
                    Capturar foto
                  </button>
                ) : null}
                {photoDataUrl ? (
                  <button type="button" className="et-btn et-btn-secondary" onClick={retakePhoto} disabled={isDelivered}>
                    Retomar foto
                  </button>
                ) : null}
                <label className={`et-upload${!signatureSaved || isDelivered ? ' is-disabled' : ''}`}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={!signatureSaved || isDelivered}
                  />
                  Subir foto
                </label>
              </div>
            </section>

            <section className="et-card" aria-labelledby="et-location-title">
              <div className="et-section-header">
                <span className="et-section-icon et-icon-location" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <h2 id="et-location-title" className="et-section-title">Ubicación GPS y Hora de Entrega</h2>
                <span className={`et-badge${location ? ' is-completed' : ''}`}>
                  {location ? 'Paso 4 completado' : requireDeliveryLocation ? 'Paso 4 (obligatorio)' : 'Paso 4 (opcional)'}
                </span>
              </div>

              <div className="et-location-header">
                <div>
                  <strong>Ubicación GPS</strong>
                  <small>Opcional; se incluye en el código QR de la entrega.</small>
                </div>
                <button
                  type="button"
                  className="et-btn et-btn-secondary"
                  onClick={() => void getLocation()}
                  disabled={locating || isDelivered}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
                  </svg>
                  {locating ? 'Obteniendo…' : location ? 'Actualizar' : 'Obtener ubicación'}
                </button>
              </div>

              {location || locationError ? (
                <div className={`et-location-result${locationError ? ' is-error' : ''}`}>
                  {location ? (
                    <>
                      <div>
                        <span>Coordenadas</span>
                        <strong>{formatCoordinates(location)}</strong>
                      </div>
                      <div>
                        <span>Dirección aproximada</span>
                        <strong>{location.address || 'No disponible'}</strong>
                      </div>
                    </>
                  ) : (
                    <div>
                      <span>Ubicación</span>
                      <strong>{locationError}</strong>
                    </div>
                  )}
                </div>
              ) : null}

              <div className="et-delivery-time">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <div>
                  <span>Hora de entrega registrada</span>
                  <strong>{formatDeliveryDate(deliveredAt)}</strong>
                </div>
              </div>
            </section>

            <section className="et-card" aria-labelledby="et-qr-title">
              <div className="et-section-header">
                <span className="et-section-icon et-icon-qr" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                  </svg>
                </span>
                <h2 id="et-qr-title" className="et-section-title">Código QR de Entrega</h2>
                <span className={`et-badge${isDelivered ? ' is-completed' : ''}`}>
                  {isDelivered ? 'Paso 5 completado' : 'Paso 5'}
                </span>
              </div>

              {isDelivered ? (
                <div className="et-qr-content">
                  <div className="et-qr-canvas">
                    <QrCode value={qrPayload} size={200} />
                  </div>
                  <div className="et-qr-info">
                    <span className="et-qr-label">Código de consulta</span>
                    <strong className="et-track-code">{trackingCode}</strong>
                    <span className="et-qr-label">Enlace de consulta</span>
                    <a className="et-track-link" href={trackingUrl} target="_blank" rel="noreferrer">
                      {trackingUrl}
                    </a>
                    <div className="et-copy-row">
                      <button
                        type="button"
                        className="et-btn et-btn-secondary"
                        onClick={() => void copyToClipboard(trackingCode, 'Código copiado.')}
                      >
                        Copiar código
                      </button>
                      <button
                        type="button"
                        className="et-btn et-btn-secondary"
                        onClick={() => void copyToClipboard(trackingUrl, 'Enlace copiado.')}
                      >
                        Copiar enlace
                      </button>
                    </div>
                    <p>El QR contiene el pedido, el código de consulta, la ubicación GPS y la hora de entrega.</p>
                  </div>
                </div>
              ) : (
                <div className="et-qr-empty">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                  </svg>
                  <p>El código QR se generará automáticamente al confirmar la entrega.</p>
                </div>
              )}
            </section>

            <section className="et-card">
              <div className="et-final-action">
                <h2>Confirmar Entrega</h2>
                <p>
                  Al confirmar, el envío cambiará a <strong>Entregado</strong>, se bloquearán la firma y la
                  foto, y se generará el código QR con el enlace de consulta.
                </p>
                {error ? <p className="et-inline-error" role="alert">{error}</p> : null}
                <button
                  type="button"
                  className="et-btn et-confirm"
                  onClick={() => void confirmDelivery()}
                  disabled={!canConfirm}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  {isDelivered
                    ? 'Entrega ya confirmada'
                    : submitting
                      ? 'Registrando entrega…'
                      : canConfirm
                        ? 'Confirmar entrega y generar QR'
                        : `Falta: ${missingItems.join(', ')}`}
                </button>
              </div>
            </section>
          </>
        )}
      </div>

      {successOpen && isDelivered ? (
        <div className="et-modal-overlay" onMouseDown={handleSuccessOverlay}>
          <section className="et-modal" role="dialog" aria-modal="true" aria-labelledby="et-success-title">
            <button
              type="button"
              className="et-modal-close"
              onClick={() => setSuccessOpen(false)}
              aria-label="Cerrar confirmación de entrega"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <div className="et-success-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <h2 id="et-success-title">Entrega confirmada</h2>
            <p className="et-success-subtitle">
              El envío quedó registrado como <strong>Entregado</strong>.
            </p>

            <div className="et-tracking-box">
              <span>Código de consulta</span>
              <strong>{trackingCode}</strong>
              <a href={trackingUrl} target="_blank" rel="noreferrer">{trackingUrl}</a>
              <div className="et-copy-row">
                <button type="button" className="et-btn et-btn-secondary" onClick={() => void copyToClipboard(trackingCode, 'Código copiado.')}>
                  Copiar código
                </button>
                <button type="button" className="et-btn et-btn-secondary" onClick={() => void copyToClipboard(trackingUrl, 'Enlace copiado.')}>
                  Copiar enlace
                </button>
              </div>
            </div>

            <div className="et-success-details">
              <div><span>ID del envío</span><strong>{shipmentId}</strong></div>
              <div><span>Receptor</span><strong>{successRecipient}</strong></div>
              <div><span>Documento</span><strong>{successDocument}</strong></div>
              <div><span>Datos validados</span><strong className="is-ok">Verificados</strong></div>
              <div><span>Firma</span><strong className="is-ok">Capturada</strong></div>
              <div><span>Foto evidencia</span><strong className="is-ok">Tomada</strong></div>
              <div><span>Ubicación GPS</span><strong>{successLocation}</strong></div>
              <div><span>Hora de entrega</span><strong>{successDeliveryDate}</strong></div>
              <div><span>Estado</span><strong className="is-ok">Entregado</strong></div>
            </div>

            <div className="et-qr-canvas et-qr-modal">
              <QrCode value={qrPayload} size={190} />
            </div>
            <p className="et-qr-help">Escanee este código QR para consultar el envío.</p>

            <div className="et-modal-footer">
              <a className="et-btn et-btn-secondary" href={trackingUrl} target="_blank" rel="noreferrer">
                Ver comprobante
              </a>
              <button type="button" className="et-btn et-btn-primary" onClick={onClose}>
                Finalizar
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {discrepancyOpen ? (
        <div className="et-modal-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDiscrepancyOpen(false);
        }}>
          <section className="et-modal et-discrepancy-modal" role="dialog" aria-modal="true" aria-labelledby="et-discrepancy-title">
            <button
              type="button"
              className="et-modal-close"
              onClick={() => setDiscrepancyOpen(false)}
              aria-label="Cerrar reporte de discrepancia"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <h2 id="et-discrepancy-title">Reportar discrepancia</h2>
            <p>Describe qué dato no coincide con la persona o el lugar de entrega. Se incluirá en la observación del envío.</p>
            <label className="et-field">
              <span>Detalle de la discrepancia</span>
              <textarea
                value={discrepancyText}
                onChange={(event) => setDiscrepancyText(event.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Ej. El nombre del receptor no coincide con la persona presente."
              />
            </label>
            {discrepancyError ? <p className="et-inline-error" role="alert">{discrepancyError}</p> : null}
            <div className="et-modal-footer">
              <button type="button" className="et-btn et-btn-secondary" onClick={() => setDiscrepancyOpen(false)}>
                Cancelar
              </button>
              <button type="button" className="et-btn et-btn-danger" onClick={submitDiscrepancy}>
                Registrar discrepancia
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {toast ? (
        <div className={`et-toast is-${toast.type}`} role="status" aria-live="polite" key={toast.id}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {toast.type === 'success' ? <polyline points="20 6 9 17 4 12" /> : <path d="M12 8v4M12 16h.01" />}
          </svg>
          <span>{toast.message}</span>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
