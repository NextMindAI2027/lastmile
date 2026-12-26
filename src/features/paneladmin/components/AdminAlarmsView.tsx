import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  AdminGeofenceDiagnostic,
  AdminSystemAlarm,
  AuthSession,
} from '../../../services/auth';
import { paneladminService } from '../services/paneladmin.service';
import { formatDateTime } from '../utils/paneladmin.helpers';
import { AdminEmptyRow } from './AdminTableParts';

type Props = {
  session: AuthSession;
  items: AdminSystemAlarm[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
};

type AlarmViewMode = 'list' | 'grid';

const GEOFENCE_ALARM_TYPE = 'delivery_outside_geofence';
const MOBILE_VIEW_QUERY = '(max-width: 640px)';

function initialAlarmViewMode(): AlarmViewMode {
  if (typeof window === 'undefined') return 'list';
  return window.matchMedia(MOBILE_VIEW_QUERY).matches ? 'grid' : 'list';
}

function priorityClass(priority: string): string {
  return priority
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function detailsText(details: Record<string, unknown> | null | undefined): string {
  if (!details || typeof details !== 'object') return '';
  const entries = Object.entries(details).filter(([, value]) => value !== null && value !== undefined && value !== '');
  if (!entries.length) return '';
  return entries
    .map(([key, value]) => {
      const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return `${key}: ${text}`;
    })
    .join(' · ');
}

function isGeofenceAlarm(item: AdminSystemAlarm): boolean {
  return item.alarm_type === GEOFENCE_ALARM_TYPE && Boolean(item.shipment_id);
}

function formatCoordinate(latitude: number | null, longitude: number | null): string {
  if (latitude === null || longitude === null) return 'No disponible';
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

function insideLabel(inside: boolean | null): string {
  if (inside === true) return 'Dentro de la geocerca';
  if (inside === false) return 'Fuera de la geocerca';
  return 'Sin datos';
}

export default function AdminAlarmsView({ session, items, loading, error, onRefresh }: Props) {
  const [diagnosticAlarm, setDiagnosticAlarm] = useState<AdminSystemAlarm | null>(null);
  const [diagnostic, setDiagnostic] = useState<AdminGeofenceDiagnostic | null>(null);
  const [diagnosticLoadingId, setDiagnosticLoadingId] = useState<string | null>(null);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const diagnosticRequest = useRef(0);
  const [viewMode, setViewMode] = useState<AlarmViewMode>(initialAlarmViewMode);
  const viewModeTouched = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_VIEW_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      if (viewModeTouched.current) return;
      setViewMode(event.matches ? 'grid' : 'list');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const toggleViewMode = () => {
    viewModeTouched.current = true;
    setViewMode(current => (current === 'list' ? 'grid' : 'list'));
  };

  const closeDiagnostic = () => {
    diagnosticRequest.current += 1;
    setDiagnosticAlarm(null);
    setDiagnostic(null);
    setDiagnosticLoadingId(null);
    setDiagnosticError(null);
  };

  useEffect(() => {
    if (!diagnosticAlarm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      diagnosticRequest.current += 1;
      setDiagnosticAlarm(null);
      setDiagnostic(null);
      setDiagnosticLoadingId(null);
      setDiagnosticError(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [diagnosticAlarm]);

  const handleOpenDiagnostic = async (alarm: AdminSystemAlarm) => {
    const requestId = ++diagnosticRequest.current;
    setDiagnosticAlarm(alarm);
    setDiagnostic(null);
    setDiagnosticError(null);
    setDiagnosticLoadingId(alarm.id);
    try {
      const result = await paneladminService.getAlarmGeofenceDiagnostic(session, alarm.id);
      if (diagnosticRequest.current !== requestId) return;
      setDiagnostic(result);
    } catch (cause) {
      if (diagnosticRequest.current !== requestId) return;
      setDiagnosticError(
        cause instanceof Error
          ? cause.message
          : 'No fue posible obtener el diagnóstico de geocerca',
      );
    } finally {
      if (diagnosticRequest.current === requestId) setDiagnosticLoadingId(null);
    }
  };

  const subtitle = loading
    ? 'Cargando alarmas del sistema...'
    : error
      ? 'Error al cargar las alarmas del sistema'
      : `${items.length} ${items.length === 1 ? 'alarma registrada' : 'alarmas registradas'}`;

  return (
    <div className="glass-card version-history-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <span className="icon">🚨</span>
            <span>Alarmas del sistema</span>
          </div>
          <div className="card-subtitle" id="adminAlarmsSubtitle">{subtitle}</div>
        </div>
        <div className="admin-toolbar">
          <button
            className="btn btn-ghost"
            id="adminAlarmsToggleView"
            type="button"
            onClick={toggleViewMode}
            aria-pressed={viewMode === 'grid'}
          >
            {viewMode === 'list' ? 'Ver cuadrícula' : 'Ver lista'}
          </button>
          <button
            className="btn btn-ghost"
            id="adminAlarmsRefresh"
            type="button"
            onClick={onRefresh}
          >
            Actualizar
          </button>
        </div>
      </div>
      {viewMode === 'grid' ? (
        <div className="admin-alarms-grid" id="adminAlarmsGrid">
          {error ? (
            <div className="alarm-grid-empty">{error}</div>
          ) : loading && !items.length ? (
            <div className="alarm-grid-empty">Cargando alarmas del sistema...</div>
          ) : !items.length ? (
            <div className="alarm-grid-empty">Sin alarmas registradas</div>
          ) : items.map(item => (
            <article className="alarm-card" key={item.id}>
              <div className="alarm-card-head">
                <span className={`alarm-priority ${priorityClass(item.priority)}`}>{item.priority}</span>
                <span className="alarm-card-date">{formatDateTime(item.created_at)}</span>
              </div>
              <div className="alarm-card-title">
                <div className="version-history-title">{item.title}</div>
                <span className="admin-muted">{item.alarm_type}</span>
              </div>
              <p className="alarm-card-description">{item.description || '—'}</p>
              <dl className="alarm-card-meta">
                <div>
                  <dt>Envío</dt>
                  <dd className="admin-mono">
                    {item.shipment_code || (item.shipment_id ? item.shipment_id.slice(0, 8) : '—')}
                  </dd>
                </div>
                <div>
                  <dt>Detalles</dt>
                  <dd>{detailsText(item.details) || '—'}</dd>
                </div>
              </dl>
              {isGeofenceAlarm(item) && (
                <div className="alarm-card-actions">
                  <button
                    type="button"
                    className="btn btn-ghost alarm-detail-button"
                    onClick={() => void handleOpenDiagnostic(item)}
                    disabled={diagnosticLoadingId === item.id}
                  >
                    {diagnosticLoadingId === item.id ? 'Validando...' : 'Ver detalle'}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
      <div className="admin-table-wrapper">
        <table className="admin-table admin-alarms-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Prioridad</th>
              <th>Alarma</th>
              <th>Descripción</th>
              <th>Envío</th>
              <th>Detalles</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody id="adminAlarmsBody">
            {error ? (
              <AdminEmptyRow colSpan={7}>{error}</AdminEmptyRow>
            ) : loading && !items.length ? (
              <AdminEmptyRow colSpan={7}>Cargando alarmas del sistema...</AdminEmptyRow>
            ) : !items.length ? (
              <AdminEmptyRow colSpan={7}>Sin alarmas registradas</AdminEmptyRow>
            ) : items.map(item => (
              <tr key={item.id}>
                <td className="admin-muted">{formatDateTime(item.created_at)}</td>
                <td>
                  <span className={`alarm-priority ${priorityClass(item.priority)}`}>{item.priority}</span>
                </td>
                <td>
                  <div className="version-history-title">{item.title}</div>
                  <span className="admin-muted">{item.alarm_type}</span>
                </td>
                <td>{item.description}</td>
                <td className="admin-mono">{item.shipment_code || (item.shipment_id ? item.shipment_id.slice(0, 8) : '—')}</td>
                <td className="admin-muted alarm-details-cell">{detailsText(item.details) || '—'}</td>
                <td className="alarm-action-cell">
                  {isGeofenceAlarm(item) ? (
                    <button
                      type="button"
                      className="btn btn-ghost alarm-detail-button"
                      onClick={() => void handleOpenDiagnostic(item)}
                      disabled={diagnosticLoadingId === item.id}
                    >
                      {diagnosticLoadingId === item.id ? 'Validando...' : 'Ver detalle'}
                    </button>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {diagnosticAlarm && createPortal(
        <div
          className="alarm-geofence-overlay"
          role="presentation"
          onClick={event => {
            if (event.target === event.currentTarget) closeDiagnostic();
          }}
        >
          <div
            className="alarm-geofence-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="alarmGeofenceTitle"
          >
            <div className="alarm-geofence-head">
              <div>
                <span className="alarm-geofence-eyebrow">Diagnóstico de geocerca</span>
                <h3 id="alarmGeofenceTitle">
                  Envío {diagnosticAlarm.shipment_code || diagnosticAlarm.shipment_id?.slice(0, 8) || '—'}
                </h3>
                <p className="alarm-geofence-subtitle">
                  Alarma: {diagnosticAlarm.title} · {formatDateTime(diagnosticAlarm.created_at)}
                </p>
              </div>
              <button
                type="button"
                className="alarm-geofence-close"
                aria-label="Cerrar diagnóstico"
                onClick={closeDiagnostic}
              >
                ✕
              </button>
            </div>

            {diagnosticLoadingId ? (
              <p className="alarm-geofence-state">Realizando diagnóstico de geocerca...</p>
            ) : diagnosticError ? (
              <p className="alarm-geofence-state alarm-geofence-error" role="alert">{diagnosticError}</p>
            ) : diagnostic ? (
              <>
                <dl className="alarm-geofence-grid">
                  <div className="alarm-geofence-item alarm-geofence-item-wide">
                    <dt>Dirección de entrega registrada</dt>
                    <dd>{diagnostic.delivery_address || 'No disponible'}</dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Estado del envío</dt>
                    <dd>{diagnostic.shipment_status || 'No disponible'}</dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Actor del intento</dt>
                    <dd>{diagnostic.actor_name || 'No registrado'}</dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Ubicación GPS recibida</dt>
                    <dd>
                      {diagnostic.captured_location
                        ? formatCoordinate(
                            diagnostic.captured_location.latitude,
                            diagnostic.captured_location.longitude,
                          )
                        : 'No recibida'}
                    </dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Precisión GPS</dt>
                    <dd>
                      {diagnostic.captured_location?.accuracy_m !== null
                        && diagnostic.captured_location?.accuracy_m !== undefined
                        ? `±${diagnostic.captured_location.accuracy_m.toFixed(1)} m`
                        : 'No registrada'}
                    </dd>
                  </div>
                  <div className="alarm-geofence-item alarm-geofence-item-wide">
                    <dt>Dirección correspondiente a la ubicación GPS</dt>
                    <dd>
                      {diagnostic.captured_location?.address
                        || 'No fue posible obtener la dirección de referencia'}
                    </dd>
                  </div>
                  {diagnostic.reported_address && (
                    <div className="alarm-geofence-item alarm-geofence-item-wide">
                      <dt>Dirección reportada en el intento</dt>
                      <dd>{diagnostic.reported_address}</dd>
                    </div>
                  )}
                  <div className="alarm-geofence-item">
                    <dt>Centro de la geocerca</dt>
                    <dd>
                      {formatCoordinate(
                        diagnostic.geofence.center_latitude,
                        diagnostic.geofence.center_longitude,
                      )}
                    </dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Radio de la geocerca</dt>
                    <dd>{diagnostic.geofence.radius_m.toFixed(0)} m</dd>
                  </div>
                  <div className="alarm-geofence-item alarm-geofence-item-wide">
                    <dt>Dirección de referencia de la geocerca</dt>
                    <dd>
                      {diagnostic.geofence.reference_address
                        || 'No fue posible obtener la dirección de referencia'}
                    </dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Distancia al centro</dt>
                    <dd>
                      {diagnostic.geofence.distance_km !== null
                        ? `${diagnostic.geofence.distance_km.toFixed(2)} km`
                        : 'No disponible'}
                    </dd>
                  </div>
                  <div className="alarm-geofence-item">
                    <dt>Resultado</dt>
                    <dd
                      className={
                        diagnostic.geofence.inside === false
                          ? 'alarm-geofence-outside'
                          : diagnostic.geofence.inside === true
                            ? 'alarm-geofence-inside'
                            : ''
                      }
                    >
                      {insideLabel(diagnostic.geofence.inside)}
                    </dd>
                  </div>
                </dl>
                <p className="alarm-geofence-conclusion">{diagnostic.conclusion}</p>
              </>
            ) : null}

            <div className="alarm-geofence-actions">
              <button type="button" className="btn btn-primary" onClick={closeDiagnostic}>
                Cerrar
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
