import { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateRouteReturnDeliveryQr,
  generateRouteReturnQr,
  getSession,
  type RouteReturnQrResult,
} from '../../../services/auth';
import { QrStandardModal } from '../../../shared/qr/QrStandard';

type Props = {
  route: { id: string; code: string };
  recipient: { id: string; name: string };
  shipmentIds?: string[];
  variant?: 'receiver' | 'carrier';
  onClose: () => void;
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

export default function RouteReturnQrModal({
  route,
  recipient,
  shipmentIds,
  variant = 'receiver',
  onClose,
}: Props) {
  const [data, setData] = useState<RouteReturnQrResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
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
        ? await generateRouteReturnDeliveryQr(
            session,
            route.id,
            recipient.id,
            location,
            shipmentIds,
          )
        : await generateRouteReturnQr(
            session,
            route.id,
            recipient.id,
            location,
            shipmentIds,
          );
      if (requestRef.current !== requestId) return;
      setData(result);
    } catch (cause) {
      if (requestRef.current === requestId) setError(errorMessage(cause));
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [recipient.id, route.id, shipmentIds, variant]);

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
      caseType={variant === 'carrier' ? 'group-return-delivery' : 'group-return'}
      value={data?.payload || ''}
      code={data?.route_code || route.code}
      modalTitle={variant === 'carrier' ? 'Entrega de devolución de la parada' : 'Devolución de la parada'}
      modalSubtitle={`Parada ${recipient.name}${shipmentIds?.length ? ` · ${shipmentIds.length} paquete(s)` : ''}`}
      generatedAt={data?.generated_at}
      location={location}
      locationId="routeReturnQrLocation"
      generatedAtId="routeReturnQrGeneratedAt"
      qrId="routeReturnQrCode"
      overlayId="routeReturnQrOverlay"
      retryId="routeReturnQrRetry"
      titleId="routeReturnQrTitle"
      status={loading ? 'loading' : error ? 'error' : 'ready'}
      statusMessage={error || 'Obteniendo tu ubicación y generando el QR de devolución…'}
      onRetry={() => { void generate(); }}
      onRegenerate={() => { void generate(); }}
      onClose={onClose}
      extraMeta={data ? [
        { label: 'Parada', value: data.recipient_name },
      ] : []}
      footer={(
        <button className="shipping-route-secondary qr-standard-secondary" type="button" onClick={onClose}>
          Cerrar
        </button>
      )}
    />
  );
}
