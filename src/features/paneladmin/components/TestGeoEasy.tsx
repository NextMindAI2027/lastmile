import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  createGeoGeofence,
  createGeolocationZone,
  createShipmentGeofence,
  geocodeAddress,
  getGeoConfig,
  getGeolocationZones,
  getShipmentGeofence,
  validateGeoLocation,
  type AuthSession,
  type GeoConfig,
  type GeoGeocodeResult,
  type GeoGeofenceResult,
  type GeoValidationResult,
  type GeolocationZone,
  type ShipmentGeofenceResult,
} from '../../../services/auth';
import AddressAbbreviationInput, { AddressAbbreviationTextarea } from '../../../shared/components/AddressAbbreviationInput';
import { COLOMBIA_DEPARTMENTS } from '../../address/data/colombia';
import { normalizeCityName } from '../../address/models/address.model';
import type { PanelAdminToastType } from '../models/paneladmin.model';
import { errorMessage, formatDateTime } from '../utils/paneladmin.helpers';
import { parseGeoJsonFile, type ParsedGeoJsonPolygon } from '../utils/geoeasyGeoJson';
import GeoJsonZoneMapModal from './GeoJsonZoneMapModal';
import GeoJsonZoneViewerModal from './GeoJsonZoneViewerModal';
import './test-geoeasy.css';

function normalizeDepartmentName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolveDepartmentOption(value: string): string {
  const normalized = normalizeDepartmentName(value);
  if (!normalized) return '';
  return Object.keys(COLOMBIA_DEPARTMENTS).find(
    item => normalizeDepartmentName(item) === normalized,
  ) ?? '';
}

function resolveCityOption(department: string, value: string): string {
  if (!department || !value.trim()) return '';
  const cities = COLOMBIA_DEPARTMENTS[department] ?? [];
  return cities.find(item => normalizeCityName(item) === normalizeCityName(value)) ?? '';
}

type Props = {
  session: AuthSession;
  onNotify: (message: string, type?: PanelAdminToastType) => void;
};

type ParsedNumber = {
  value?: number;
  invalid: boolean;
};

function parseOptionalNumber(raw: string): ParsedNumber {
  const value = raw.trim();
  if (!value) return { invalid: false };
  const parsed = Number(value);
  return Number.isFinite(parsed) ? { value: parsed, invalid: false } : { invalid: true };
}

function buildGeoPayload(
  addressRaw: string,
  latitudeRaw: string,
  longitudeRaw: string,
  radiusRaw: string,
  options: { requireCenter: boolean; defaultRadius?: number },
): { payload?: { address?: string; latitude?: number; longitude?: number; radius_m?: number }; error?: string } {
  const address = addressRaw.trim();
  const latitude = parseOptionalNumber(latitudeRaw);
  const longitude = parseOptionalNumber(longitudeRaw);
  const radius = parseOptionalNumber(radiusRaw);
  if (latitude.invalid || longitude.invalid) {
    return { error: 'La latitud y la longitud deben ser números válidos.' };
  }
  if ((latitude.value === undefined) !== (longitude.value === undefined)) {
    return { error: 'La latitud y la longitud deben enviarse juntas.' };
  }
  if (latitude.value !== undefined && (latitude.value < -90 || latitude.value > 90)) {
    return { error: 'La latitud debe estar entre -90 y 90.' };
  }
  if (longitude.value !== undefined && (longitude.value < -180 || longitude.value > 180)) {
    return { error: 'La longitud debe estar entre -180 y 180.' };
  }
  if (radius.invalid) return { error: 'El radio debe ser un número válido.' };
  const resolvedRadius = radius.value ?? options.defaultRadius;
  if (resolvedRadius !== undefined && (resolvedRadius <= 0 || resolvedRadius > 50_000)) {
    return { error: 'El radio debe ser mayor a 0 y menor o igual a 50.000 metros.' };
  }
  if (options.requireCenter && !address && latitude.value === undefined) {
    return { error: 'Ingresa una dirección o las coordenadas de latitud y longitud.' };
  }
  return {
    payload: {
      ...(address ? { address } : {}),
      ...(latitude.value !== undefined && longitude.value !== undefined
        ? { latitude: latitude.value, longitude: longitude.value }
        : {}),
      ...(resolvedRadius !== undefined ? { radius_m: resolvedRadius } : {}),
    },
  };
}

function ResultBlock({ label, data }: { label: string; data: unknown }) {
  return (
    <div className="geoeasy-result">
      <span>{label}</span>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}

export default function TestGeoEasy({ session, onNotify }: Props) {
  const [config, setConfig] = useState<GeoConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);

  const [geocodeInput, setGeocodeInput] = useState('Calle 1 # 2-3, Bogotá, Colombia');
  const [geocodeLoading, setGeocodeLoading] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [geocodeResult, setGeocodeResult] = useState<GeoGeocodeResult | null>(null);

  const [fenceAddress, setFenceAddress] = useState('');
  const [fenceLatitude, setFenceLatitude] = useState('');
  const [fenceLongitude, setFenceLongitude] = useState('');
  const [fenceRadius, setFenceRadius] = useState('200');
  const [fenceLoading, setFenceLoading] = useState(false);
  const [fenceError, setFenceError] = useState<string | null>(null);
  const [fenceResult, setFenceResult] = useState<GeoGeofenceResult | null>(null);

  const [shipmentId, setShipmentId] = useState('');
  const [shipmentGetLoading, setShipmentGetLoading] = useState(false);
  const [shipmentGetError, setShipmentGetError] = useState<string | null>(null);
  const [shipmentGetResult, setShipmentGetResult] = useState<ShipmentGeofenceResult | null>(null);
  const [shipmentCenterAddress, setShipmentCenterAddress] = useState('');
  const [shipmentCenterLatitude, setShipmentCenterLatitude] = useState('');
  const [shipmentCenterLongitude, setShipmentCenterLongitude] = useState('');
  const [shipmentCenterRadius, setShipmentCenterRadius] = useState('');
  const [shipmentPostLoading, setShipmentPostLoading] = useState(false);
  const [shipmentPostError, setShipmentPostError] = useState<string | null>(null);
  const [shipmentPostResult, setShipmentPostResult] = useState<GeoGeofenceResult | null>(null);

  const [validateShipmentId, setValidateShipmentId] = useState('');
  const [validateLatitude, setValidateLatitude] = useState('');
  const [validateLongitude, setValidateLongitude] = useState('');
  const [validateLoading, setValidateLoading] = useState(false);
  const [validateError, setValidateError] = useState<string | null>(null);
  const [validateResult, setValidateResult] = useState<GeoValidationResult | null>(null);

  const [geojsonFile, setGeojsonFile] = useState<File | null>(null);
  const [geojsonFileName, setGeojsonFileName] = useState('');
  const [geojsonParsed, setGeojsonParsed] = useState<ParsedGeoJsonPolygon | null>(null);
  const [geojsonZoneName, setGeojsonZoneName] = useState('');
  const [geojsonZoneDepartment, setGeojsonZoneDepartment] = useState('');
  const [geojsonZoneCity, setGeojsonZoneCity] = useState('');
  const [geojsonModalOpen, setGeojsonModalOpen] = useState(false);
  const [geojsonParsing, setGeojsonParsing] = useState(false);
  const [geojsonError, setGeojsonError] = useState<string | null>(null);
  const [geojsonSaving, setGeojsonSaving] = useState(false);
  const [geojsonSaveError, setGeojsonSaveError] = useState<string | null>(null);
  const [geojsonResult, setGeojsonResult] = useState<GeolocationZone | null>(null);
  const [geojsonZones, setGeojsonZones] = useState<GeolocationZone[]>([]);
  const [geojsonZonesLoading, setGeojsonZonesLoading] = useState(false);
  const [geojsonZonesError, setGeojsonZonesError] = useState<string | null>(null);
  const [geojsonViewZone, setGeojsonViewZone] = useState<GeolocationZone | null>(null);

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    setConfigError(null);
    try {
      const data = await getGeoConfig(session);
      setConfig(data);
    } catch (cause) {
      setConfig(null);
      setConfigError(errorMessage(cause, 'No fue posible consultar la configuración de geoEasy.'));
    } finally {
      setConfigLoading(false);
    }
  }, [session]);

  const loadGeojsonZones = useCallback(async () => {
    setGeojsonZonesLoading(true);
    setGeojsonZonesError(null);
    try {
      const data = await getGeolocationZones(session);
      setGeojsonZones(Array.isArray(data) ? data : []);
    } catch (cause) {
      setGeojsonZonesError(errorMessage(cause, 'No fue posible consultar las zonas de geolocalización.'));
    } finally {
      setGeojsonZonesLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void loadConfig();
    void loadGeojsonZones();
  }, [loadConfig, loadGeojsonZones]);

  const runGeocode = async () => {
    const address = geocodeInput.trim();
    if (address.length < 3) {
      setGeocodeError('Ingresa una dirección de al menos 3 caracteres.');
      return;
    }
    setGeocodeLoading(true);
    setGeocodeError(null);
    try {
      const result = await geocodeAddress(session, address);
      setGeocodeResult(result);
      onNotify('Geocodificación ejecutada correctamente.', 'success');
    } catch (cause) {
      setGeocodeResult(null);
      setGeocodeError(errorMessage(cause, 'No fue posible geocodificar la dirección.'));
    } finally {
      setGeocodeLoading(false);
    }
  };

  const runFence = async () => {
    const built = buildGeoPayload(fenceAddress, fenceLatitude, fenceLongitude, fenceRadius, {
      requireCenter: true,
      defaultRadius: 200,
    });
    if (!built.payload) {
      setFenceError(built.error ?? 'Completa los datos de la geocerca.');
      return;
    }
    setFenceLoading(true);
    setFenceError(null);
    try {
      const result = await createGeoGeofence(session, built.payload);
      setFenceResult(result);
      onNotify('Geocerca creada correctamente.', 'success');
    } catch (cause) {
      setFenceResult(null);
      setFenceError(errorMessage(cause, 'No fue posible crear la geocerca.'));
    } finally {
      setFenceLoading(false);
    }
  };

  const runShipmentGet = async () => {
    const id = shipmentId.trim();
    if (!id) {
      setShipmentGetError('Ingresa el ID del envío.');
      return;
    }
    setShipmentGetLoading(true);
    setShipmentGetError(null);
    try {
      const result = await getShipmentGeofence(session, id);
      setShipmentGetResult(result);
      onNotify('Geocerca del envío consultada.', 'success');
    } catch (cause) {
      setShipmentGetResult(null);
      setShipmentGetError(errorMessage(cause, 'No fue posible consultar la geocerca del envío.'));
    } finally {
      setShipmentGetLoading(false);
    }
  };

  const runShipmentPost = async () => {
    const id = shipmentId.trim();
    if (!id) {
      setShipmentPostError('Ingresa el ID del envío.');
      return;
    }
    const built = buildGeoPayload(
      shipmentCenterAddress,
      shipmentCenterLatitude,
      shipmentCenterLongitude,
      shipmentCenterRadius,
      { requireCenter: false },
    );
    if (!built.payload) {
      setShipmentPostError(built.error ?? 'Revisa los datos del centro de la geocerca.');
      return;
    }
    setShipmentPostLoading(true);
    setShipmentPostError(null);
    try {
      const result = await createShipmentGeofence(session, id, built.payload);
      setShipmentPostResult(result);
      onNotify('Geocerca del envío guardada correctamente.', 'success');
    } catch (cause) {
      setShipmentPostResult(null);
      setShipmentPostError(errorMessage(cause, 'No fue posible guardar la geocerca del envío.'));
    } finally {
      setShipmentPostLoading(false);
    }
  };

  const runValidate = async () => {
    const built = buildGeoPayload('', validateLatitude, validateLongitude, '', { requireCenter: true });
    if (!built.payload || built.payload.latitude === undefined || built.payload.longitude === undefined) {
      setValidateError(built.error ?? 'Ingresa latitud y longitud válidas.');
      return;
    }
    const id = validateShipmentId.trim();
    setValidateLoading(true);
    setValidateError(null);
    try {
      const result = await validateGeoLocation(session, {
        ...(id ? { shipment_id: id } : {}),
        latitude: built.payload.latitude,
        longitude: built.payload.longitude,
      });
      setValidateResult(result);
      onNotify('Validación geoEasy ejecutada.', 'success');
    } catch (cause) {
      setValidateResult(null);
      setValidateError(errorMessage(cause, 'No fue posible validar la ubicación.'));
    } finally {
      setValidateLoading(false);
    }
  };

  const handleGeojsonFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setGeojsonError(null);
    setGeojsonSaveError(null);
    setGeojsonResult(null);
    setGeojsonFile(null);
    setGeojsonParsed(null);
    setGeojsonFileName('');
    setGeojsonZoneDepartment('');
    setGeojsonZoneCity('');
    setGeojsonModalOpen(false);
    setGeojsonParsing(true);
    try {
      const parsed = await parseGeoJsonFile(file);
      setGeojsonFile(file);
      setGeojsonFileName(file.name);
      setGeojsonParsed(parsed);
      setGeojsonZoneName(parsed.name);
      const parsedDepartment = resolveDepartmentOption(parsed.department);
      setGeojsonZoneDepartment(parsedDepartment);
      setGeojsonZoneCity(resolveCityOption(parsedDepartment, parsed.city));
      setGeojsonModalOpen(true);
    } catch (cause) {
      setGeojsonError(errorMessage(cause, 'No fue posible leer el archivo GeoJSON.'));
    } finally {
      setGeojsonParsing(false);
      input.value = '';
    }
  };

  const saveGeojsonZone = async () => {
    if (!geojsonFile || !geojsonParsed) {
      setGeojsonSaveError('Selecciona un archivo .geojson válido antes de crear la zona.');
      return;
    }
    const name = geojsonZoneName.trim() || geojsonParsed.name;
    if (!name) {
      setGeojsonSaveError('Ingresa un nombre para la zona de geolocalización.');
      return;
    }
    const department = geojsonZoneDepartment.trim();
    const city = geojsonZoneCity.trim();
    if (!department || !city) {
      setGeojsonSaveError('Selecciona el departamento y la ciudad de la zona de geolocalización.');
      return;
    }
    setGeojsonSaving(true);
    setGeojsonSaveError(null);
    try {
      const result = await createGeolocationZone(session, geojsonFile, name, department, city);
      setGeojsonResult(result);
      setGeojsonZoneName(result.name);
      setGeojsonZones(previous => [result, ...previous.filter(zone => zone.id !== result.id)]);
      const assignedLabel = result.assigned_count === 1 ? 'usuario' : 'usuarios';
      onNotify(
        `Zona "${result.name}" creada y asignada a ${result.assigned_count} ${assignedLabel}.`,
        'success',
      );
    } catch (cause) {
      setGeojsonSaveError(errorMessage(cause, 'No fue posible crear la zona de geolocalización.'));
    } finally {
      setGeojsonSaving(false);
    }
  };

  return (
    <div className="geoeasy-tester" id="testGeoEasy" data-component="testGeoEasy">
      <div className="glass-card geoeasy-intro-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">🌐</span>
              <span>GeoEasy · pruebas manuales</span>
            </div>
            <div className="card-subtitle">
              Ejecuta y revisa las respuestas de los métodos de geocodificación, geocercas y validación.
            </div>
          </div>
          <div className="admin-toolbar">
            <button className="btn btn-ghost" id="geoeasyConfigBtn" type="button" onClick={() => void loadConfig()} disabled={configLoading}>
              {configLoading ? 'Consultando…' : 'Probar GET /geo/config'}
            </button>
          </div>
        </div>
        <div className="geoeasy-config-panel">
          <p className="geoeasy-warning">
            Las pruebas de creación de geocercas por envío modifican datos reales del envío consultado.
          </p>
          {configError ? (
            <p className="geoeasy-error" role="alert">{configError}</p>
          ) : config ? (
            <div className="geoeasy-config-grid">
              <div><span>Validación de ubicación</span><strong>{config.validate_delivery_location ? 'Activa' : 'Inactiva'}</strong></div>
              <div><span>Radio por defecto</span><strong>{config.radius_m} m</strong></div>
            </div>
          ) : (
            <p className="geoeasy-muted">{configLoading ? 'Consultando configuración…' : 'Sin respuesta todavía.'}</p>
          )}
        </div>
      </div>

      <div className="geoeasy-grid">
        <section className="glass-card geoeasy-card">
          <div className="geoeasy-card-head">
            <div>
              <h3>Geocodificación</h3>
              <code className="geoeasy-method">POST /geo/geocode</code>
            </div>
            <span className="geoeasy-step">01</span>
          </div>
          <form onSubmit={event => { event.preventDefault(); void runGeocode(); }}>
            <label className="geoeasy-field">
              <span>Dirección</span>
              <AddressAbbreviationTextarea
                id="geoeasyGeocodeAddress"
                rows={2}
                maxLength={500}
                value={geocodeInput}
                onChange={event => setGeocodeInput(event.target.value)}
                placeholder="Ej: Calle 1 # 2-3, Bogotá, Colombia"
              />
            </label>
            {geocodeError && <p className="geoeasy-error" role="alert">{geocodeError}</p>}
            <div className="geoeasy-actions">
              <button className="btn btn-primary" id="geoeasyGeocodeBtn" type="submit" disabled={geocodeLoading}>
                {geocodeLoading ? 'Geocodificando…' : 'Geocodificar dirección'}
              </button>
            </div>
          </form>
          {geocodeResult && <ResultBlock label="Respuesta de geocodificación" data={geocodeResult} />}
        </section>

        <section className="glass-card geoeasy-card">
          <div className="geoeasy-card-head">
            <div>
              <h3>Crear geocerca circular</h3>
              <code className="geoeasy-method">POST /geo/geofence</code>
            </div>
            <span className="geoeasy-step">02</span>
          </div>
          <form onSubmit={event => { event.preventDefault(); void runFence(); }}>
            <label className="geoeasy-field">
              <span>Dirección (opcional si usas coordenadas)</span>
              <AddressAbbreviationInput
                id="geoeasyFenceAddress"
                type="text"
                maxLength={500}
                value={fenceAddress}
                onChange={event => setFenceAddress(event.target.value)}
                placeholder="Dirección a geocodificar"
              />
            </label>
            <div className="geoeasy-fields-row">
              <label className="geoeasy-field">
                <span>Latitud</span>
                <input
                  id="geoeasyFenceLatitude"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={fenceLatitude}
                  onChange={event => setFenceLatitude(event.target.value)}
                  placeholder="4.6097"
                />
              </label>
              <label className="geoeasy-field">
                <span>Longitud</span>
                <input
                  id="geoeasyFenceLongitude"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={fenceLongitude}
                  onChange={event => setFenceLongitude(event.target.value)}
                  placeholder="-74.0817"
                />
              </label>
              <label className="geoeasy-field">
                <span>Radio (m)</span>
                <input
                  id="geoeasyFenceRadius"
                  type="number"
                  step="any"
                  min={1}
                  max={50000}
                  value={fenceRadius}
                  onChange={event => setFenceRadius(event.target.value)}
                  placeholder="200"
                />
              </label>
            </div>
            {fenceError && <p className="geoeasy-error" role="alert">{fenceError}</p>}
            <div className="geoeasy-actions">
              <button className="btn btn-primary" id="geoeasyFenceBtn" type="submit" disabled={fenceLoading}>
                {fenceLoading ? 'Creando geocerca…' : 'Crear geocerca'}
              </button>
            </div>
          </form>
          {fenceResult && <ResultBlock label="Respuesta de geocerca" data={fenceResult} />}
        </section>

        <section className="glass-card geoeasy-card geoeasy-card-wide">
          <div className="geoeasy-card-head">
            <div>
              <h3>Geocerca de un envío</h3>
              <code className="geoeasy-method">GET /geo/shipments/&#123;id&#125;/geofence · POST /geo/shipments/&#123;id&#125;/geofence</code>
            </div>
            <span className="geoeasy-step">03</span>
          </div>
          <form onSubmit={event => { event.preventDefault(); void runShipmentGet(); }}>
            <label className="geoeasy-field">
              <span>ID del envío</span>
              <input
                id="geoeasyShipmentId"
                type="text"
                value={shipmentId}
                onChange={event => setShipmentId(event.target.value)}
                placeholder="UUID del envío"
              />
            </label>
            {shipmentGetError && <p className="geoeasy-error" role="alert">{shipmentGetError}</p>}
            <div className="geoeasy-actions">
              <button className="btn btn-ghost" id="geoeasyShipmentGetBtn" type="submit" disabled={shipmentGetLoading}>
                {shipmentGetLoading ? 'Consultando…' : 'Consultar geocerca'}
              </button>
            </div>
          </form>
          {shipmentGetResult && <ResultBlock label="Geocerca actual del envío" data={shipmentGetResult} />}

          <div className="geoeasy-divider" />
          <form onSubmit={event => { event.preventDefault(); void runShipmentPost(); }}>
            <p className="geoeasy-muted">
              Si dejas vacíos estos campos, se usará la dirección de entrega del envío.
            </p>
            <label className="geoeasy-field">
              <span>Dirección del centro (opcional)</span>
              <AddressAbbreviationInput
                id="geoeasyShipmentCenterAddress"
                type="text"
                maxLength={500}
                value={shipmentCenterAddress}
                onChange={event => setShipmentCenterAddress(event.target.value)}
                placeholder="Dirección alternativa"
              />
            </label>
            <div className="geoeasy-fields-row">
              <label className="geoeasy-field">
                <span>Latitud (opcional)</span>
                <input
                  id="geoeasyShipmentCenterLatitude"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={shipmentCenterLatitude}
                  onChange={event => setShipmentCenterLatitude(event.target.value)}
                  placeholder="4.6097"
                />
              </label>
              <label className="geoeasy-field">
                <span>Longitud (opcional)</span>
                <input
                  id="geoeasyShipmentCenterLongitude"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={shipmentCenterLongitude}
                  onChange={event => setShipmentCenterLongitude(event.target.value)}
                  placeholder="-74.0817"
                />
              </label>
              <label className="geoeasy-field">
                <span>Radio (m, opcional)</span>
                <input
                  id="geoeasyShipmentCenterRadius"
                  type="number"
                  step="any"
                  min={1}
                  max={50000}
                  value={shipmentCenterRadius}
                  onChange={event => setShipmentCenterRadius(event.target.value)}
                  placeholder="200"
                />
              </label>
            </div>
            {shipmentPostError && <p className="geoeasy-error" role="alert">{shipmentPostError}</p>}
            <div className="geoeasy-actions">
              <button className="btn btn-primary" id="geoeasyShipmentPostBtn" type="submit" disabled={shipmentPostLoading}>
                {shipmentPostLoading ? 'Guardando…' : 'Crear / actualizar geocerca del envío'}
              </button>
            </div>
          </form>
          {shipmentPostResult && <ResultBlock label="Respuesta de geocerca guardada" data={shipmentPostResult} />}
        </section>

        <section className="glass-card geoeasy-card">
          <div className="geoeasy-card-head">
            <div>
              <h3>Validar ubicación</h3>
              <code className="geoeasy-method">POST /geo/validate</code>
            </div>
            <span className="geoeasy-step">04</span>
          </div>
          <form onSubmit={event => { event.preventDefault(); void runValidate(); }}>
            <label className="geoeasy-field">
              <span>ID del envío (opcional)</span>
              <input
                id="geoeasyValidateShipmentId"
                type="text"
                value={validateShipmentId}
                onChange={event => setValidateShipmentId(event.target.value)}
                placeholder="Vacío para buscar todas las geocercas"
              />
            </label>
            <div className="geoeasy-fields-row">
              <label className="geoeasy-field">
                <span>Latitud *</span>
                <input
                  id="geoeasyValidateLatitude"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={validateLatitude}
                  onChange={event => setValidateLatitude(event.target.value)}
                  placeholder="4.6097"
                  required
                />
              </label>
              <label className="geoeasy-field">
                <span>Longitud *</span>
                <input
                  id="geoeasyValidateLongitude"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={validateLongitude}
                  onChange={event => setValidateLongitude(event.target.value)}
                  placeholder="-74.0817"
                  required
                />
              </label>
            </div>
            {validateError && <p className="geoeasy-error" role="alert">{validateError}</p>}
            <div className="geoeasy-actions">
              <button className="btn btn-primary" id="geoeasyValidateBtn" type="submit" disabled={validateLoading}>
                {validateLoading ? 'Validando…' : 'Validar ubicación'}
              </button>
            </div>
          </form>
          {validateResult && <ResultBlock label="Resultado de validación" data={validateResult} />}
        </section>

        <section className="glass-card geoeasy-card geoeasy-card-wide geoeasy-geojson-card" id="geoeasyGeoJsonCard" data-geoeasy-geojson-section="true">
          <div className="geoeasy-card-head">
            <div>
              <h3>geoJSON</h3>
              <code className="geoeasy-method">POST /geo/geolocation-zones · GET /geo/geolocation-zones</code>
            </div>
            <span className="geoeasy-step">05</span>
          </div>
          <form onSubmit={event => event.preventDefault()}>
            <p className="geoeasy-muted">
              Selecciona un archivo .geojson para visualizar su polígono en un mapa fullscreen.
              Desde el mapa podrás indicar el departamento y la ciudad de la zona, crearla y
              asignarla a los usuarios registrados que coincidan con esa ubicación y su GPS.
            </p>
            <label className="geoeasy-field">
              <span>Archivo .geojson</span>
              <input
                className="geoeasy-geojson-file"
                id="geoeasyGeoJsonFile"
                type="file"
                accept=".geojson,application/geo+json,application/json"
                onChange={event => void handleGeojsonFileChange(event)}
                disabled={geojsonParsing}
              />
            </label>
            {geojsonParsing && (
              <p className="geoeasy-muted" id="geoeasyGeoJsonParsing">Procesando archivo GeoJSON…</p>
            )}
            {geojsonError && (
              <p className="geoeasy-error" id="geoeasyGeoJsonError" role="alert">{geojsonError}</p>
            )}
            {geojsonFileName && !geojsonError && (
              <p className="geoeasy-geojson-selected" id="geoeasyGeoJsonSelected">
                Archivo seleccionado: <strong>{geojsonFileName}</strong>
                {geojsonParsed ? ` · ${geojsonParsed.geometry.type} · ${geojsonParsed.pointCount} puntos` : ''}
              </p>
            )}
          </form>
          <div className="geoeasy-divider" />
          <div className="geoeasy-geojson-history">
            <div className="geoeasy-geojson-history-head">
              <h4>Zonas de geolocalización creadas</h4>
              <button
                className="btn btn-ghost"
                id="geoeasyGeoJsonRefreshBtn"
                type="button"
                onClick={() => void loadGeojsonZones()}
                disabled={geojsonZonesLoading}
              >
                {geojsonZonesLoading ? 'Actualizando…' : 'Actualizar'}
              </button>
            </div>
            {geojsonZonesError && (
              <p className="geoeasy-error" role="alert">{geojsonZonesError}</p>
            )}
            {!geojsonZonesError && geojsonZones.length === 0 ? (
              <p className="geoeasy-muted">Aún no hay zonas creadas desde archivos GeoJSON.</p>
            ) : (
              <ul className="geoeasy-geojson-zones" id="geoeasyGeoJsonZones">
                {geojsonZones.map(zone => (
                  <li key={zone.id} className="geoeasy-geojson-zone-item" data-zone-id={zone.id}>
                    <div>
                      <strong>{zone.name}</strong>
                      <span>
                        {zone.department && zone.city ? `${zone.department} · ${zone.city} · ` : ''}
                        {zone.filename || 'archivo.geojson'} · {zone.geometry_type}
                      </span>
                    </div>
                    <div className="geoeasy-geojson-zone-meta">
                      <span className="geoeasy-geojson-assigned">
                        {zone.assigned_count} {zone.assigned_count === 1 ? 'usuario asignado' : 'usuarios asignados'}
                      </span>
                      <span>{formatDateTime(zone.created_at)}</span>
                      <button
                        type="button"
                        className="btn btn-ghost geoeasy-geojson-view-map-btn"
                        data-zone-map-id={zone.id}
                        onClick={() => setGeojsonViewZone(zone)}
                      >
                        Ver Mapa
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {geojsonModalOpen && geojsonParsed && (
        <GeoJsonZoneMapModal
          fileName={geojsonFileName}
          parsed={geojsonParsed}
          zoneName={geojsonZoneName}
          onZoneNameChange={setGeojsonZoneName}
          department={geojsonZoneDepartment}
          city={geojsonZoneCity}
          onDepartmentChange={value => {
            setGeojsonZoneDepartment(value);
            setGeojsonZoneCity('');
          }}
          onCityChange={setGeojsonZoneCity}
          saving={geojsonSaving}
          saveError={geojsonSaveError}
          result={geojsonResult}
          onSave={() => void saveGeojsonZone()}
          onClose={() => setGeojsonModalOpen(false)}
        />
      )}

      {geojsonViewZone && (
        <GeoJsonZoneViewerModal
          zone={geojsonViewZone}
          onClose={() => setGeojsonViewZone(null)}
        />
      )}
    </div>
  );
}
