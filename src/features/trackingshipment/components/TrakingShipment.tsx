import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLeafletTrackingMap } from '../maps/leafletTrackingMap';
import type {
  TrackingMapProvider,
  TrackingMapSnapshot,
  TrackingPoint,
  TrackingShipmentData,
  TrackingTimelineState,
} from '../models/trackingshipment.model';
import {
  buildTrackingEta,
  buildTrackingMapSnapshot,
  buildTrackingRoute,
  buildTrackingTimeline,
  calculateTrackingProgress,
  deriveTrackingRouteState,
  estimatedTrackingArrivalAt,
  formatEstimatedRouteSeconds,
  isTrackingDelivered,
  normalizeTrackingStatus,
} from '../services/trackingshipment.service';
import './traking-shipment.css';

export interface TrakingShipmentProps {
  data: TrackingShipmentData;
  /** Indica si el usuario tiene activa la tarifa VAS "Tracking del envío". */
  trackingAddonActive: boolean;
  onBack: () => void;
  onContact?: () => void;
  onNotifications?: () => void;
  /**
   * Permite reemplazar Leaflet por otro proveedor de mapas (por ejemplo,
   * Google Maps) sin cambiar el componente ni su lógica de seguimiento.
   */
  mapProvider?: TrackingMapProvider;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

function timelineIcon(state: TrackingTimelineState) {
  if (state !== 'completed') return null;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

type GeolocationState = 'inactive' | 'requesting' | 'granted' | 'denied' | 'unavailable';

export default function TrakingShipment({
  data,
  trackingAddonActive,
  onBack,
  onContact,
  onNotifications,
  mapProvider = createLeafletTrackingMap,
}: TrakingShipmentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapHandleRef = useRef<ReturnType<TrackingMapProvider> | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [progress, setProgress] = useState(() => calculateTrackingProgress(data));
  const [speedKmh, setSpeedKmh] = useState(() =>
    normalizeTrackingStatus(data.status) === 'EN_TRANSITO' ? 68 : 0,
  );
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<TrackingPoint | null>(null);
  const [geolocationState, setGeolocationState] = useState<GeolocationState>('inactive');

  const status = normalizeTrackingStatus(data.status);
  const calculatedArrivalAt = estimatedTrackingArrivalAt(data);
  const delivered = isTrackingDelivered(status);
  const inTransit = status === 'EN_TRANSITO';
  const alert = ['INCIDENTE', 'NO_ENTREGADO', 'CANCELADA', 'VENCIDO'].includes(status);
  const basePlan = useMemo(() => buildTrackingRoute(data), [data]);
  const routeState = useMemo(() => deriveTrackingRouteState(basePlan, progress), [basePlan, progress]);
  const shipmentEta = useMemo(
    () => buildTrackingEta(data, basePlan, progress, speedKmh),
    [data, basePlan, progress, speedKmh],
  );
  const eta = trackingAddonActive
    ? shipmentEta
    : {
        timeLabel: 'Solo tu ubicación',
        caption: 'tarifa de seguimiento no activa',
        distanceLabel: '—',
        speedLabel: '—',
        progressPercent: 0,
        speedKmh: 0,
      };
  const timeline = useMemo(() => buildTrackingTimeline(data), [data]);
  const userMapSnapshot = useMemo<TrackingMapSnapshot>(
    () => ({
      lines: [],
      markers: userLocation
        ? [
            {
              id: 'user',
              kind: 'user',
              position: userLocation,
              title: 'Tu ubicación',
              description: 'Ubicación actual del usuario autenticado.',
            },
          ]
        : [],
      fitPoints: userLocation ? [userLocation] : [],
    }),
    [userLocation],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const requestUserLocation = useCallback(() => {
    if (trackingAddonActive) return;
    if (!('geolocation' in navigator)) {
      setGeolocationState('unavailable');
      return;
    }
    setGeolocationState('requesting');
    navigator.geolocation.getCurrentPosition(
      position => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGeolocationState('granted');
      },
      error => {
        setUserLocation(null);
        setGeolocationState(
          error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }, [trackingAddonActive]);

  useEffect(() => {
    if (!trackingAddonActive) requestUserLocation();
  }, [requestUserLocation, trackingAddonActive]);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    setProgress(calculateTrackingProgress(data));
    setSpeedKmh(normalizeTrackingStatus(data.status) === 'EN_TRANSITO' ? 68 : 0);
    setSheetCollapsed(false);
  }, [data]);

  useEffect(() => {
    if (!trackingAddonActive || !inTransit) return;
    const timer = window.setInterval(() => {
      setProgress(current => Math.min(1, current + 0.0015));
      setSpeedKmh(60 + Math.floor(Math.random() * 20));
    }, 2000);
    return () => window.clearInterval(timer);
  }, [inTransit, data.shipmentId, trackingAddonActive]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    const snapshot = trackingAddonActive
      ? buildTrackingMapSnapshot(data, basePlan, routeState, speedKmh)
      : userMapSnapshot;
    const handle = mapProvider(container, snapshot);
    mapHandleRef.current = handle;
    const handleResize = () => handle.invalidateSize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      handle.destroy();
      mapHandleRef.current = null;
    };
    // El mapa se remonta al cambiar de modo o al obtener la ubicación del
    // usuario. En modo ruta, las posiciones se actualizan con updateDriver.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data.shipmentId,
    mapProvider,
    trackingAddonActive,
    userLocation?.lat,
    userLocation?.lng,
  ]);

  useEffect(() => {
    if (!trackingAddonActive) return;
    mapHandleRef.current?.updateDriver(routeState.driver);
  }, [routeState.driver, trackingAddonActive]);

  const share = async () => {
    const url = `${window.location.origin}/seguimiento?shipmentId=${encodeURIComponent(data.shipmentId)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Seguimiento de envío ${data.code}`,
          text: 'Sigue mi envío en tiempo real',
          url,
        });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Enlace copiado al portapapeles');
    } catch {
      showToast('No fue posible copiar el enlace');
    }
  };

  const contact = () => {
    if (onContact) {
      onContact();
      return;
    }
    showToast('Abriendo chat con el transportador...');
  };

  const notifications = () => {
    if (onNotifications) {
      onNotifications();
      return;
    }
    showToast('No tienes notificaciones nuevas');
  };

  const frontInitials = data.carrierName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0))
    .join('')
    .toUpperCase() || 'TR';

  const locationTitle =
    geolocationState === 'requesting'
      ? 'Solicitando tu ubicación'
      : geolocationState === 'granted'
        ? 'Mostrando solo tu ubicación'
        : geolocationState === 'unavailable'
          ? 'No pudimos obtener tu ubicación'
          : geolocationState === 'denied'
            ? 'Activa tu ubicación'
            : 'Activa el GPS';

  const locationDescription =
    geolocationState === 'requesting'
      ? 'Permite el acceso al GPS para mostrar tu posición.'
      : geolocationState === 'granted'
        ? 'La tarifa «Traking del envío» no está activa. Se muestra únicamente tu ubicación.'
        : geolocationState === 'unavailable'
          ? 'Activa el GPS e inténtalo de nuevo.'
          : 'Activa el GPS y permite el acceso para ver tu posición en el mapa.';

  return (
    <div className="tracking-shipment">
      <div className="tracking-bg-blob tracking-blob-1" />
      <div className="tracking-bg-blob tracking-blob-2" />
      <div className="tracking-bg-blob tracking-blob-3" />

      <div className="tracking-app-layout">
        <header className="tracking-header">
          <button type="button" className="tracking-back-btn" onClick={onBack} aria-label="Volver">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="tracking-header-info">
            <div className="tracking-header-title">
              <span>Envío {data.code}</span>
              <span className={`tracking-status-badge${delivered ? ' is-delivered' : inTransit ? ' is-live' : alert ? ' is-alert' : ''}`}>
                {inTransit && <span className="tracking-live-dot" />}
                {data.statusLabel}
              </span>
            </div>
            <div className="tracking-header-subtitle">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              {data.origin} → {data.destination}
            </div>
          </div>
          <div className="tracking-header-actions">
            <button type="button" className="tracking-icon-btn" title="Compartir ubicación" onClick={() => void share()}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>
            <button type="button" className="tracking-icon-btn" title="Notificaciones" onClick={notifications}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </button>
          </div>
        </header>

        <div className="tracking-map-wrapper">
          <div ref={mapContainerRef} className="tracking-map" />

          {trackingAddonActive ? (
            <section className="tracking-eta-card" aria-label="Tiempo estimado de llegada">
              <div className="tracking-eta-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <div className="tracking-eta-content">
                <div className="tracking-eta-main">
                  <span className="tracking-eta-time">{eta.timeLabel}</span>
                  <span className="tracking-eta-label">{eta.caption}</span>
                </div>
                <div className="tracking-eta-details">
                  <div className="tracking-eta-detail">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                    <span>{eta.speedLabel}</span>
                  </div>
                  <div className="tracking-eta-detail">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>{eta.distanceLabel}</span>
                  </div>
                </div>
                <div className="tracking-eta-progress-bar">
                  <div className="tracking-eta-progress-fill" style={{ width: `${eta.progressPercent}%` }} />
                </div>
              </div>
            </section>
          ) : (
            <section className={`tracking-location-card is-${geolocationState}`} aria-live="polite">
              <span className="tracking-location-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
                </svg>
              </span>
              <div className="tracking-location-copy">
                <strong>{locationTitle}</strong>
                <span>{locationDescription}</span>
              </div>
              {geolocationState !== 'granted' && geolocationState !== 'requesting' && (
                <button type="button" className="tracking-location-btn" onClick={requestUserLocation}>
                  Activar GPS
                </button>
              )}
              {geolocationState === 'requesting' && <span className="tracking-location-spinner" aria-hidden="true" />}
            </section>
          )}

          {(trackingAddonActive || userLocation) && (
            <button
              type="button"
              className="tracking-center-btn"
              title="Centrar mapa"
              onClick={() => mapHandleRef.current?.centerRoute()}
              aria-label={trackingAddonActive ? 'Centrar mapa en la ruta' : 'Centrar en mi ubicación'}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
              </svg>
            </button>
          )}

          <button
            type="button"
            className="tracking-sheet-toggle"
            title="Mostrar u ocultar detalles"
            onClick={() => setSheetCollapsed(current => !current)}
            aria-label="Mostrar u ocultar detalles del envío"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <section className={`tracking-bottom-sheet${sheetCollapsed ? ' is-collapsed' : ''}`} aria-label="Detalles del envío">
            <button
              type="button"
              className="tracking-sheet-handle"
              onClick={() => setSheetCollapsed(current => !current)}
              aria-label={sheetCollapsed ? 'Mostrar detalles' : 'Ocultar detalles'}
            >
              <span className="tracking-sheet-handle-bar" />
            </button>
            <div className="tracking-sheet-content">
              <div className="tracking-driver-card">
                <div className="tracking-driver-avatar">{frontInitials}</div>
                <div className="tracking-driver-info">
                  <div className="tracking-driver-name">{data.carrierName}</div>
                  <div className="tracking-driver-meta">
                    <span className={`tracking-driver-status${inTransit ? ' is-live' : ''}`}>
                      {delivered ? 'Entrega completada' : data.statusLabel}
                    </span>
                    <span>•</span>
                    <span>{data.description}</span>
                  </div>
                </div>
                <div className="tracking-driver-actions">
                  <button
                    type="button"
                    className="tracking-driver-action-btn call"
                    title="Llamar"
                    onClick={() => showToast('El teléfono del transportador está disponible en el chat.')}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="tracking-driver-action-btn"
                    title="Mensaje"
                    onClick={contact}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="tracking-info-grid">
                <div className="tracking-info-item">
                  <div className="tracking-info-item-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    Salida
                  </div>
                  <div className="tracking-info-item-value">{formatTime(data.pickedUpAt)}</div>
                </div>
                <div className="tracking-info-item">
                  <div className="tracking-info-item-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    Hora estimada de llegada
                  </div>
                  <div className="tracking-info-item-value">
                    {formatDateTime(calculatedArrivalAt || data.suggestedDeliveryAt)}
                  </div>
                </div>
                <div className="tracking-info-item">
                  <div className="tracking-info-item-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                    Velocidad
                  </div>
                  <div className="tracking-info-item-value">{eta.speedLabel}</div>
                </div>
                <div className="tracking-info-item">
                  <div className="tracking-info-item-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    </svg>
                    Peso
                  </div>
                  <div className="tracking-info-item-value">
                    {data.weightKg != null ? `${data.weightKg.toLocaleString('es-CO')} kg` : '---'}
                  </div>
                </div>
                <div className="tracking-info-item is-wide">
                  <div className="tracking-info-item-label">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    Tiempo estimado del recorrido
                  </div>
                  <div className="tracking-info-item-value">
                    {formatEstimatedRouteSeconds(data.estimatedRouteSeconds)}
                    {calculatedArrivalAt && data.estimatedRouteSeconds != null
                      ? ` · ${formatDateTime(calculatedArrivalAt)}`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="tracking-timeline-section">
                <div className="tracking-timeline-title">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  Recorrido del envío
                  {data.estimatedRouteSeconds != null && (
                    <span className="tracking-route-estimate">
                      {formatEstimatedRouteSeconds(data.estimatedRouteSeconds)}
                    </span>
                  )}
                </div>
                <div className="tracking-timeline">
                  {timeline.map(entry => (
                    <div className={`tracking-timeline-item ${entry.state}`} key={entry.id}>
                      <div className={`tracking-timeline-dot ${entry.state}`}>
                        {timelineIcon(entry.state)}
                      </div>
                      <div className="tracking-timeline-content">
                        <div className="tracking-timeline-header">
                          <span className="tracking-timeline-label">{entry.label}</span>
                          <span className="tracking-timeline-time">{entry.timeLabel}</span>
                        </div>
                        <div className="tracking-timeline-desc">{entry.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="tracking-sheet-actions">
                <button type="button" className="tracking-btn tracking-btn-secondary" onClick={() => void share()}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                  Compartir
                </button>
                <button type="button" className="tracking-btn tracking-btn-primary" onClick={contact}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  Contactar
                </button>
              </div>
            </div>
          </section>

          {toast && (
            <div className="tracking-toast is-visible" role="status">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>{toast}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
