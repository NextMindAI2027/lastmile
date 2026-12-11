import { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateReturnDeliveryQr,
  generateReturnQr,
  getSession,
  type ReturnQrResult,
  type VisibleShipment,
} from '../../../services/auth';
import { QrStandardModal } from '../../../shared/qr/QrStandard';

type Props = {
  shipment: Pick<VisibleShipment, 'id' | 'code'>;
  variant?: 'receiver' | 'carrier';
  onClose: () => void;
  onValidate?: () => void | Promise<void>;
};

function locationFromBrowser(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Este navegador no permite obtener la ubicación.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });
}

function errorMessage(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === 'object' && 'code' in cause) {
    const code = Number((cause as { code?: unknown }).code);
    if (code === 1) return 'Permiso de ubicación denegado. Actívalo para generar el QR de devolución.';
    if (code === 2) return 'La ubicación no está disponible. Verifica el GPS.';
    if (code === 3) return 'Se agotó el tiempo para obtener la ubicación.';
  }
  return 'No fue posible generar el QR de devolución.';
}

export default function ReturnQrModal({
  shipment,
  variant = 'receiver',
  onClose,
  onValidate,
}: Props) {
  const [data, setData] = useState<ReturnQrResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const requestRef = useRef(0);

  const generate = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError('');
    setData(null);

    try {
      const position = await locationFromBrowser();
      if (requestRef.current !== requestId) return;
      const session = getSession();
      if (!session) throw new Error('La sesión expiró. Inicia sesión nuevamente.');
      const location = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM: position.coords.accuracy,
      };
      const result = variant === 'carrier'
        ? await generateReturnDeliveryQr(session, shipment.id, location)
        : await generateReturnQr(session, shipment.id, location);
      if (requestRef.current !== requestId) return;
      setData(result);
    } catch (cause) {
      if (requestRef.current === requestId) setError(errorMessage(cause));
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [shipment.id, variant]);

  useEffect(() => {
    void generate();
    return () => {
      requestRef.current += 1;
    };
  }, [generate]);

  const location = data
    ? {
        lat: Number(data.latitude),
        lng: Number(data.longitude),
        accuracy: data.accuracy_m,
      }
    : null;

  return (
    <QrStandardModal
      caseType={variant === 'carrier' ? 'return-delivery' : 'return'}
      value={data?.payload || ''}
      code={shipment.code}
      modalTitle={variant === 'carrier' ? 'Entrega de devolución' : 'Devolución'}
      modalSubtitle={variant === 'carrier'
        ? 'Código QR para el remitente'
        : 'Código QR para el transportador'}
      generatedAt={data?.generated_at}
      location={location}
      locationId="returnQrLocation"
      generatedAtId="returnQrGeneratedAt"
      qrId="returnQrCode"
      overlayId="returnQrOverlay"
      retryId="returnQrRetry"
      titleId="returnQrTitle"
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusMessage={error || 'Obteniendo tu ubicación y generando el QR de devolución…'}
      onRetry={() => { void generate(); }}
      onRegenerate={() => { void generate(); }}
      onClose={onClose}
      footer={data ? (
        <button
          className="mini-btn primary return-qr-validate qr-standard-primary"
          id="returnQrDone"
          type="button"
          disabled={validating}
          onClick={() => {
            if (onValidate) {
              setValidating(true);
              void Promise.resolve(onValidate()).finally(() => setValidating(false));
              return;
            }
            onClose();
          }}
        >
          {variant === 'carrier' ? 'VALIDAR ENTREGA DEVOLUCIÓN' : 'VALIDAR LA DEVOLUCIÓN DEL PAQUETE'}
        </button>
      ) : undefined}
    />
  );
}
