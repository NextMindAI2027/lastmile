import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ShipmentIncidentContextDto } from '../../../services/auth';
import IncidentAlertModal from '../components/IncidentAlertModal';
import IncidentCard from '../components/IncidentCard';
import IncidentToast from '../components/IncidentToast';
import IncidentTypeCard from '../components/IncidentTypeCard';
import {
  EMAIL_STATUS_LABELS,
  INCIDENT_CODE_OPTIONS,
  INCIDENT_TYPES,
  SEVERITY_NAMES,
  getHighestSeverity,
  severityFromValue,
} from '../models/incident.model';
import type {
  IncidentDto,
  IncidentToastState,
  IncidentTypeDefinition,
  LocationState,
  PhotoState,
  ToastType,
} from '../models/incident.model';
import { incidentApi } from '../services/incident.service';
import {
  compressPhoto,
  emailRecipientsLabel,
  formatBytes,
  formatDateLabel,
  geolocationError,
  getLocation,
  nextIncidentCode,
  shortLocationFromState,
  truncateLocation,
} from '../utils/incident-utils';
import './incident-page.css';

type ShipmentContext = {
  shipmentId?: string;
  code?: string;
  readOnly?: boolean;
};

type Props = {
  embedded?: boolean;
  shipment?: ShipmentContext;
  onClose?: () => void;
};

type LocationStatus = 'idle' | 'loading' | 'obtained' | 'error';

export default function IncidentPage({ embedded = false, shipment, onClose }: Props) {
  const [params] = useSearchParams();
  const shipmentId = embedded ? shipment?.shipmentId : params.get('shipment') || undefined;
  const readOnly = embedded ? Boolean(shipment?.readOnly) : false;

  const [contextData, setContextData] = useState<ShipmentIncidentContextDto | null>(null);
  const [incidents, setIncidents] = useState<IncidentDto[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [editingIncident, setEditingIncident] = useState<IncidentDto | null>(null);
  const [incidentCode, setIncidentCode] = useState('');
  const [description, setDescription] = useState('');
  const [actions, setActions] = useState('');
  const [locationData, setLocationData] = useState<LocationState | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle');
  const [locationError, setLocationError] = useState('');
  const [locationErrorFlash, setLocationErrorFlash] = useState(false);
  const [photo, setPhoto] = useState<PhotoState | null>(null);
  const [toast, setToast] = useState<IncidentToastState | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const toastTimerRef = useRef<number | undefined>(undefined);
  const locationFlashTimerRef = useRef<number | undefined>(undefined);
  const locationRequestRef = useRef(0);
  const savingRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type, visible: true });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(current => (current ? { ...current, visible: false } : current));
    }, 4200);
  }, []);

  const resetFormState = useCallback(() => {
    locationRequestRef.current += 1;
    setEditingIncident(null);
    setSelectedTypes([]);
    setSelectedCategories([]);
    setIncidentCode('');
    setDescription('');
    setActions('');
    setLocationData(null);
    setLocationStatus('idle');
    setLocationError('');
    setLocationErrorFlash(false);
    setPhoto(null);
    setAlertOpen(false);
    setNow(new Date());
    if (photoInputRef.current) photoInputRef.current.value = '';
  }, []);

  const applyIncidentToForm = useCallback((incident: IncidentDto) => {
    const matched = INCIDENT_TYPES.filter(definition => incident.types.includes(definition.name));
    setEditingIncident(incident);
    setSelectedTypes(matched.map(definition => definition.type));
    setSelectedCategories(Array.from(new Set(matched.map(definition => definition.category))));
    setIncidentCode(incident.incident_code || '');
    setDescription(incident.description);
    setActions(incident.actions);

    if (incident.latitude !== null && incident.longitude !== null) {
      setLocationData({
        lat: Number(incident.latitude),
        lng: Number(incident.longitude),
        accuracy: Number(incident.accuracy_m ?? 0),
        address: incident.location_address || undefined,
      });
      setLocationStatus('obtained');
    } else {
      setLocationData(null);
      setLocationStatus('idle');
    }
    setLocationError('');
    setLocationErrorFlash(false);
    setPhoto(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
  }, []);

  useEffect(() => {
    let cancelled = false;
    resetFormState();
    setContextData(null);
    setIncidents([]);

    if (!shipmentId) {
      return () => {
        cancelled = true;
      };
    }

    incidentApi
      .load(shipmentId)
      .then(data => {
        if (cancelled) return;
        setContextData(data.context);
        const loaded = Array.isArray(data.incidents) ? data.incidents : [];
        setIncidents(loaded);
        if (loaded.length > 0) {
          applyIncidentToForm(loaded[0]);
        } else {
          setNow(new Date());
        }
      })
      .catch(error => {
        if (cancelled) return;
        showToast(
          error instanceof Error ? error.message : 'No fue posible cargar los incidentes',
          'error',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [shipmentId, resetFormState, applyIncidentToForm, showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAlertOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(locationFlashTimerRef.current);
      locationRequestRef.current += 1;
    },
    [],
  );

  const highestSeverity = useMemo(
    () =>
      editingIncident
        ? severityFromValue(editingIncident.severity)
        : getHighestSeverity(selectedTypes),
    [editingIncident, selectedTypes],
  );

  const selectedTypeNames = useMemo(
    () =>
      selectedTypes.map(
        type => INCIDENT_TYPES.find(definition => definition.type === type)?.name || type,
      ),
    [selectedTypes],
  );

  const descriptionValue = description.trim();
  const formValid =
    Boolean(descriptionValue) &&
    (editingIncident ? true : selectedTypes.length > 0 && Boolean(highestSeverity));
  const dirty = editingIncident
    ? descriptionValue !== editingIncident.description || actions.trim() !== editingIncident.actions
    : Boolean(descriptionValue) || selectedTypes.length > 0 || Boolean(photo);

  const preview = useMemo(
    () => ({
      id: editingIncident ? editingIncident.code : nextIncidentCode(incidents),
      type: selectedTypeNames.join(', '),
      severity: highestSeverity ? SEVERITY_NAMES[highestSeverity] : '-',
      shipment: contextData?.code || '---',
      recipient: contextData?.recipient_name || '-',
      location: shortLocationFromState(locationData),
    }),
    [editingIncident, incidents, selectedTypeNames, highestSeverity, contextData, locationData],
  );

  const captureLocation = useCallback(async (): Promise<boolean> => {
    const requestId = ++locationRequestRef.current;
    setLocationStatus('loading');
    setLocationError('');
    setLocationErrorFlash(false);

    try {
      const position = await getLocation();
      if (requestId !== locationRequestRef.current) return false;

      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const accuracy = position.coords.accuracy;
      let addressText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 6000);
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
          { headers: { 'Accept-Language': 'es' }, signal: controller.signal },
        );
        window.clearTimeout(timer);
        if (response.ok) {
          const data = (await response.json()) as { display_name?: string };
          if (data.display_name) addressText = data.display_name;
        }
      } catch {
        // Sin geocodificación inversa se conservan las coordenadas.
      }

      if (requestId !== locationRequestRef.current) return false;

      setLocationData({ lat, lng, accuracy, address: addressText });
      setLocationStatus('obtained');
      showToast('Ubicación GPS obtenida exitosamente', 'success');
      return true;
    } catch (error) {
      if (requestId !== locationRequestRef.current) return false;
      setLocationData(null);
      const message =
        error && typeof error === 'object' && 'code' in error
          ? geolocationError(error as GeolocationPositionError)
          : error instanceof Error
            ? error.message
            : 'No se pudo obtener la ubicación.';
      setLocationStatus('error');
      setLocationError(message);
      setLocationErrorFlash(true);
      window.clearTimeout(locationFlashTimerRef.current);
      locationFlashTimerRef.current = window.setTimeout(() => setLocationErrorFlash(false), 2000);
      showToast(message, 'error');
      return false;
    }
  }, [showToast]);

  const handleToggleType = (definition: IncidentTypeDefinition) => {
    if (editingIncident) return;
    const selected = selectedTypes.includes(definition.type);
    setSelectedTypes(current =>
      selected ? current.filter(type => type !== definition.type) : [...current, definition.type],
    );
    setSelectedCategories(current => {
      if (selected) return current.filter(category => category !== definition.category);
      return current.includes(definition.category)
        ? current
        : [...current, definition.category];
    });
  };

  const handleOpenAlert = async () => {
    if (!formValid) {
      showToast(
        'Completa los campos obligatorios y selecciona al menos un tipo de incidente',
        'error',
      );
      return;
    }
    if (!editingIncident && !locationData) {
      showToast('Obteniendo ubicación del transportador...', 'info');
      const obtained = await captureLocation();
      if (!obtained) {
        showToast('Activa el GPS y permite la ubicación para generar la alerta', 'error');
        return;
      }
    }
    setAlertOpen(true);
  };

  const submitIncident = async () => {
    if (readOnly || !shipmentId || !contextData || savingRef.current) return;
    if (!formValid || (!editingIncident && !highestSeverity)) {
      showToast('Completa la descripción y selecciona al menos un tipo de incidente', 'error');
      return;
    }
    if (!descriptionValue) {
      showToast('La descripción del incidente es obligatoria', 'error');
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      if (editingIncident) {
        const updated = await incidentApi.update(shipmentId, editingIncident.id, {
          description: descriptionValue,
          actions: actions.trim(),
        });
        setIncidents(current =>
          current.map(item => (item.id === updated.id ? updated : item)),
        );
        setAlertOpen(false);
        applyIncidentToForm(updated);
        showToast(`Incidente ${updated.code} actualizado correctamente`, 'success');
        return;
      }

      if (!highestSeverity) {
        showToast('Selecciona al menos un tipo de incidente', 'error');
        return;
      }
      if (!locationData) {
        showToast('La ubicación GPS es obligatoria para generar la alerta', 'error');
        return;
      }

      const created = await incidentApi.create(shipmentId, {
        types: selectedTypeNames,
        categories: selectedCategories,
        severity: highestSeverity,
        severity_label: SEVERITY_NAMES[highestSeverity],
        incident_code: incidentCode,
        description: descriptionValue,
        actions: actions.trim(),
        occurred_at: new Date().toISOString(),
        latitude: locationData.lat,
        longitude: locationData.lng,
        accuracy_m: locationData.accuracy,
        location_address: locationData.address || null,
        photo_data_url: photo?.dataUrl || null,
      });

      setIncidents(current => [created, ...current]);
      setAlertOpen(false);
      applyIncidentToForm(created);

      if (created.email_status === 'sent') {
        showToast(`Alerta ${created.code} enviada al remitente y destinatario`, 'success');
      } else if (created.email_status === 'disabled') {
        showToast(
          `Incidente ${created.code} registrado. El correo está deshabilitado en este entorno.`,
          'warning',
        );
      } else if (created.email_status === 'partial') {
        showToast(
          `Incidente ${created.code} registrado. El correo se envió parcialmente.`,
          'warning',
        );
      } else {
        showToast(`Incidente ${created.code} registrado, pero el correo no pudo enviarse.`, 'warning');
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : editingIncident
            ? 'No fue posible actualizar el incidente'
            : 'No fue posible registrar el incidente',
        'error',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleResend = async (incidentId: string) => {
    if (readOnly || !shipmentId) return;
    const incident = incidents.find(item => item.id === incidentId);
    if (!incident) return;
    try {
      const updated = await incidentApi.resend(shipmentId, incidentId);
      setIncidents(current => current.map(item => (item.id === updated.id ? updated : item)));
      const status = EMAIL_STATUS_LABELS[updated.email_status] || updated.email_status;
      showToast(
        `${status} para ${updated.code}`,
        updated.email_status === 'sent' ? 'success' : 'warning',
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'No fue posible reenviar el correo',
        'error',
      );
    }
  };

  const handleView = (incidentId: string) => {
    const incident = incidents.find(item => item.id === incidentId);
    if (!incident) return;
    showToast(
      `${incident.code}: ${incident.types.join(', ')} - ${incident.severity_label}`,
      'info',
    );
  };

  const handlePhoto = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Selecciona una imagen válida (JPG, PNG o WEBP)', 'error');
      return;
    }
    try {
      const processed = await compressPhoto(file);
      setPhoto(processed);
      showToast('Fotografía lista para adjuntar', 'success');
    } catch (error) {
      setPhoto(null);
      showToast(
        error instanceof Error ? error.message : 'No fue posible procesar la fotografía',
        'error',
      );
    }
  };

  const handleClearForm = () => {
    const current = editingIncident;
    if (!dirty) {
      showToast(current ? 'No hay cambios pendientes' : 'El formulario ya está vacío', 'info');
      return;
    }
    const message = current
      ? '¿Desea descartar los cambios y restaurar la descripción y acciones guardadas?'
      : '¿Desea limpiar el formulario? Los datos no guardados se perderán.';
    if (!window.confirm(message)) return;
    if (current) {
      applyIncidentToForm(current);
      showToast('Cambios descartados', 'info');
    } else {
      resetFormState();
      showToast('Formulario limpiado', 'info');
    }
  };

  const closePage = () => {
    if (!readOnly && dirty) {
      const confirmed = window.confirm('¿Desea volver? Los datos no guardados se perderán.');
      if (!confirmed) return;
    }
    setAlertOpen(false);
    if (onClose) onClose();
    else if (embedded) window.dispatchEvent(new CustomEvent('close-shipment-bids'));
    else window.history.back();
  };

  const coordinatesLabel = locationData
    ? `${locationData.lat.toFixed(6)}, ${locationData.lng.toFixed(6)} (±${Math.round(locationData.accuracy)}m)`
    : '-';
  const locationAddressLabel = locationData
    ? locationData.address || `${locationData.lat.toFixed(6)}, ${locationData.lng.toFixed(6)}`
    : '-';
  const locationValueLabel =
    locationStatus === 'error'
      ? locationError
      : locationData
        ? truncateLocation(locationAddressLabel)
        : 'Sin obtener';
  const locationValueColor =
    locationStatus === 'error' ? '#f87171' : locationData ? '#34d399' : 'var(--text)';
  const locationButtonText = editingIncident
    ? locationData
      ? 'Ubicación registrada'
      : 'Sin ubicación registrada'
    : locationStatus === 'loading'
      ? 'Obteniendo...'
      : locationStatus === 'error'
        ? 'Reintentar'
        : locationStatus === 'obtained'
          ? 'Actualizar'
          : 'Obtener Ubicación';
  const locationButtonClass = [
    'btn-get-location',
    locationStatus === 'loading' ? 'loading' : '',
    locationData ? 'obtained' : '',
    locationStatus === 'error' && locationErrorFlash ? 'error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`legacy-page incident-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <IncidentToast toast={toast} />

      <IncidentAlertModal
        open={alertOpen}
        editing={Boolean(editingIncident)}
        preview={preview}
        emailRecipients={emailRecipientsLabel(
          contextData?.sender_email,
          contextData?.recipient_email,
        )}
        submitting={saving}
        onClose={() => setAlertOpen(false)}
        onConfirm={() => void submitIncident()}
      />

      <div className="container">
        <div className="page-header">
          <button className="back-btn" id="backBtn" title="Volver" type="button" onClick={closePage}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="page-title">
            <h1>⚠️ Reporte de Incidentes</h1>
            <p>Registro y notificación de incidentes en logística de última milla</p>
          </div>
        </div>

        <div className="glass-card" id="incidentFormCard" hidden={readOnly}>
          <div className="section-header">
            <div className="section-icon incident">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <div className="section-title" id="incidentFormTitle">
              {editingIncident ? 'Actualizar Incidente' : 'Nuevo Reporte de Incidente'}
            </div>
          </div>

          <div className="incident-edit-banner" id="incidentEditBanner" hidden={!editingIncident}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>
              Ya existe un incidente para este envío. Solo puedes actualizar la Descripción
              Detallada y las Acciones Tomadas.
            </span>
          </div>

          <form
            id="incidentForm"
            onSubmit={event => {
              event.preventDefault();
            }}
          >
            <div className="auto-info-grid">
              <div className="auto-info-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  </svg>
                  ID del Envío
                </div>
                <div className="auto-info-value highlight" id="shipmentIdLabel">
                  {contextData?.code || '---'}
                </div>
              </div>

              <div className="auto-info-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  Fecha del Incidente
                </div>
                <div className="auto-info-value" id="incidentDateLabel">
                  {formatDateLabel(editingIncident ? new Date(editingIncident.occurred_at) : now)}
                </div>
              </div>

              <div className="auto-info-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="1" y="3" width="15" height="13" />
                    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                    <circle cx="5.5" cy="18.5" r="2.5" />
                    <circle cx="18.5" cy="18.5" r="2.5" />
                  </svg>
                  Transportador
                </div>
                <div className="auto-info-value" id="transporterLabel">
                  {contextData?.carrier_name || 'Sin asignar'}
                </div>
              </div>

              <div className="auto-info-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  Nombre del Destinatario
                </div>
                <div className="auto-info-value" id="recipientNameLabel">
                  {contextData?.recipient_name || '-'}
                </div>
              </div>

              <div className="auto-info-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72" />
                  </svg>
                  Teléfono de Contacto
                </div>
                <div className="auto-info-value" id="recipientPhoneLabel">
                  {contextData?.recipient_phone || 'Sin teléfono registrado'}
                </div>
              </div>

              <div className="auto-info-item location-item">
                <div className="auto-info-label">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  Ubicación GPS del Incidente
                </div>
                <div className="location-content">
                  <div className="location-value">
                    <div
                      className="auto-info-value"
                      id="locationValue"
                      style={{ fontSize: '0.85rem', color: locationValueColor }}
                    >
                      {locationValueLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={locationButtonClass}
                    id="getLocationBtn"
                    disabled={Boolean(editingIncident) || locationStatus === 'loading'}
                    onClick={() => void captureLocation()}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <circle cx="12" cy="12" r="3" />
                      <line x1="12" y1="2" x2="12" y2="4" />
                      <line x1="12" y1="20" x2="12" y2="22" />
                      <line x1="2" y1="12" x2="4" y2="12" />
                      <line x1="20" y1="12" x2="22" y2="12" />
                    </svg>
                    <span id="getLocationBtnText">{locationButtonText}</span>
                  </button>
                </div>
                <div
                  className={`location-details${locationData ? ' visible' : ''}`}
                  id="locationDetails"
                >
                  <div className="location-detail-row">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>Coordenadas:</span>
                    <span className="detail-value" id="locationCoords">
                      {coordinatesLabel}
                    </span>
                  </div>
                  <div className="location-detail-row">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    <span>Dirección aproximada:</span>
                    <span
                      className="detail-value"
                      id="locationAddress"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {locationAddressLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                Tipo de Incidente <span className="required">*</span>
              </label>
              <div className="incident-type-grid" id="incidentTypeGrid">
                {INCIDENT_TYPES.map(definition => (
                  <IncidentTypeCard
                    key={definition.type}
                    definition={definition}
                    selected={selectedTypes.includes(definition.type)}
                    locked={Boolean(editingIncident)}
                    onToggle={handleToggleType}
                  />
                ))}
              </div>
            </div>

            <div
              className={`severity-auto-display${highestSeverity ? ' visible' : ''}`}
              id="severityAutoDisplay"
            >
              <div
                className={`severity-auto-icon${highestSeverity ? ` ${highestSeverity}` : ''}`}
                id="severityAutoIcon"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <div className="severity-auto-info">
                <div className="severity-auto-label">Nivel de Severidad (automático)</div>
                <div className="severity-auto-value" id="severityAutoValue">
                  {highestSeverity ? SEVERITY_NAMES[highestSeverity] : '-'}
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="incidentCode">
                Código de Incidente
              </label>
              <select
                className="form-select"
                id="incidentCode"
                value={incidentCode}
                disabled={Boolean(editingIncident)}
                onChange={event => setIncidentCode(event.target.value)}
              >
                {INCIDENT_CODE_OPTIONS.map(option => (
                  <option key={option.value || 'empty'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="description">
                Descripción Detallada del Incidente <span className="required">*</span>
              </label>
              <textarea
                className="form-textarea"
                id="description"
                placeholder="Describa el incidente con el mayor detalle posible: qué sucedió, dónde, cómo se detectó, acciones inmediatas tomadas..."
                required
                value={description}
                onChange={event => setDescription(event.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="actions">
                Acciones Tomadas
              </label>
              <textarea
                className="form-textarea"
                id="actions"
                placeholder="Describa las acciones inmediatas que se tomaron para mitigar el incidente..."
                style={{ minHeight: 80 }}
                value={actions}
                onChange={event => setActions(event.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Fotografía del Incidente</label>
              <div className="incident-photo-card" id="incidentPhotoCard" hidden={Boolean(editingIncident)}>
                <input
                  ref={photoInputRef}
                  className="incident-photo-input"
                  id="incidentPhotoInput"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={Boolean(editingIncident)}
                  onChange={event => {
                    const file = event.target.files?.[0] ?? null;
                    void handlePhoto(file);
                  }}
                />
                <div className="incident-photo-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    id="takeIncidentPhotoBtn"
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span id="takeIncidentPhotoLabel">
                      {photo ? 'Cambiar Foto' : 'Tomar / Adjuntar Foto'}
                    </span>
                  </button>
                  <span className="incident-photo-meta">
                    Opcional. Se adjuntará al correo y al chat del envío.
                  </span>
                </div>
                <div className="incident-photo-preview" id="incidentPhotoPreview" hidden={!photo}>
                  <img id="incidentPhotoImage" alt="Fotografía del incidente" src={photo?.dataUrl} />
                  <div className="incident-photo-meta">
                    <div className="incident-photo-name" id="incidentPhotoName">
                      {photo?.name || 'foto_incidente.jpg'}
                    </div>
                    <div id="incidentPhotoSize">{photo ? formatBytes(photo.size) : '-'}</div>
                  </div>
                  <button
                    type="button"
                    className="incident-photo-remove"
                    id="removeIncidentPhotoBtn"
                    aria-label="Quitar fotografía"
                    onClick={() => {
                      setPhoto(null);
                      if (photoInputRef.current) photoInputRef.current.value = '';
                      showToast('Fotografía eliminada', 'info');
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                id="clearFormBtn"
                onClick={handleClearForm}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                <span>Limpiar</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                id="generateAlertBtn"
                disabled={!formValid || saving}
                onClick={() => void handleOpenAlert()}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 2L11 13" />
                  <path d="M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
                <span id="generateAlertBtnLabel">
                  {editingIncident ? 'Actualizar Incidente' : 'Generar Alerta'}
                </span>
              </button>
            </div>
          </form>
        </div>

        <div className="glass-card">
          <div className="section-header">
            <div className="section-icon list">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </div>
            <div className="section-title">Incidentes Reportados</div>
          </div>

          <div className="incident-readonly-note" id="incidentReadOnlyNote" hidden={!readOnly}>
            Vista de solo lectura. No es posible modificar el reporte de incidentes.
          </div>
          <div className="incident-list" id="incidentList">
            {incidents.length === 0 ? (
              <div className="empty-state visible">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <h3>No hay incidentes reportados</h3>
                <p>Los incidentes reportados aparecerán aquí con su nivel de severidad.</p>
              </div>
            ) : (
              incidents.map(incident => (
                <IncidentCard
                  key={incident.id}
                  incident={incident}
                  context={contextData}
                  readOnly={readOnly}
                  onResend={handleResend}
                  onView={handleView}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
