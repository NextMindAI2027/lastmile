import { useEffect, useMemo, useRef } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { COLOMBIA_DEPARTMENTS } from '../../address/data/colombia';
import type { GeolocationZone } from '../../../services/auth';
import type { ParsedGeoJsonPolygon } from '../utils/geoeasyGeoJson';

type Props = {
  fileName: string;
  parsed: ParsedGeoJsonPolygon;
  zoneName: string;
  onZoneNameChange: (value: string) => void;
  department: string;
  city: string;
  onDepartmentChange: (value: string) => void;
  onCityChange: (value: string) => void;
  saving: boolean;
  saveError: string | null;
  result: GeolocationZone | null;
  onSave: () => void;
  onClose: () => void;
};

export default function GeoJsonZoneMapModal({
  fileName,
  parsed,
  zoneName,
  onZoneNameChange,
  department,
  city,
  onDepartmentChange,
  onCityChange,
  saving,
  saveError,
  result,
  onSave,
  onClose,
}: Props) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const departmentOptions = useMemo(
    () => Object.keys(COLOMBIA_DEPARTMENTS).sort((left, right) => left.localeCompare(right, 'es')),
    [],
  );
  const cityOptions = useMemo(() => {
    if (!department) return [];
    const cities = [...(COLOMBIA_DEPARTMENTS[department] ?? [])].sort((left, right) => left.localeCompare(right, 'es'));
    return city && !cities.includes(city) ? [city, ...cities] : cities;
  }, [department, city]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;
    const map = L.map(container, {
      zoomControl: true,
      attributionControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      subdomains: 'abc',
      maxZoom: 19,
    }).addTo(map);
    const layer = L.geoJSON(
      parsed.geometry as unknown as Parameters<typeof L.geoJSON>[0],
      {
        style: {
          color: '#6366f1',
          weight: 3,
          opacity: 0.95,
          fillColor: '#818cf8',
          fillOpacity: 0.28,
        },
      },
    ).addTo(map);
    const bounds = layer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 14 });
    }
    const timer = window.setTimeout(() => map.invalidateSize(), 60);
    return () => {
      window.clearTimeout(timer);
      map.remove();
    };
  }, [parsed.geometry]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const assignedUsers = result?.assigned_users ?? [];
  const visibleAssignedUsers = assignedUsers.slice(0, 5);

  return (
    <div className="geoeasy-geojson-modal-backdrop" role="presentation">
      <section
        className="geoeasy-geojson-modal"
        id="geoeasyGeoJsonModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="geoeasyGeoJsonModalTitle"
        data-geoeasy-geojson-modal="true"
      >
        <header className="geoeasy-geojson-modal-head">
          <div>
            <span className="geoeasy-geojson-kicker">Soporte · GeoEasy</span>
            <h2 id="geoeasyGeoJsonModalTitle">geoJSON</h2>
            <p id="geoeasyGeoJsonModalMeta">
              {fileName} · {parsed.geometry.type} · {parsed.pointCount} puntos · {parsed.ringCount} anillos
            </p>
          </div>
          <button
            type="button"
            className="geoeasy-geojson-modal-close"
            id="geoeasyGeoJsonModalClose"
            aria-label="Cerrar mapa"
            onClick={onClose}
          >
            ✕
          </button>
        </header>

        <div className="geoeasy-geojson-map-shell">
          <div
            ref={mapContainerRef}
            className="geoeasy-geojson-map"
            id="geoeasyGeoJsonMap"
            data-geoeasy-map="true"
          />
        </div>

        <footer className="geoeasy-geojson-footer">
          <div className="geoeasy-geojson-footer-fields">
            <label className="geoeasy-field geoeasy-geojson-name-field">
              <span>Nombre de la zona</span>
              <input
                id="geoeasyGeoJsonName"
                type="text"
                maxLength={160}
                value={zoneName}
                onChange={event => onZoneNameChange(event.target.value)}
                disabled={saving || Boolean(result)}
                placeholder="Nombre de la zona de geolocalización"
              />
            </label>
            <div className="geoeasy-geojson-location-fields">
              <label className="geoeasy-field geoeasy-geojson-name-field">
                <span>Departamento</span>
                <select
                  id="geoeasyGeoJsonDepartment"
                  value={department}
                  onChange={event => onDepartmentChange(event.target.value)}
                  disabled={saving || Boolean(result)}
                >
                  <option value="">-- Seleccione un departamento --</option>
                  {departmentOptions.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="geoeasy-field geoeasy-geojson-name-field">
                <span>Ciudad</span>
                <select
                  id="geoeasyGeoJsonCity"
                  value={city}
                  onChange={event => onCityChange(event.target.value)}
                  disabled={saving || Boolean(result) || !department}
                >
                  <option value="">-- Seleccione una ciudad --</option>
                  {cityOptions.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            {saveError && (
              <p className="geoeasy-error" id="geoeasyGeoJsonSaveError" role="alert">
                {saveError}
              </p>
            )}
            {result && (
              <div className="geoeasy-geojson-success" id="geoeasyGeoJsonResult" role="status">
                <strong>Zona creada: {result.name}</strong>
                <span>
                  {result.assigned_count} usuario{result.assigned_count === 1 ? '' : 's'} asignado
                  {result.assigned_count === 1 ? '' : 's'} por ubicación de registro.
                </span>
                {visibleAssignedUsers.length > 0 && (
                  <ul>
                    {visibleAssignedUsers.map(user => (
                      <li key={user.id}>{user.name} · {user.email}</li>
                    ))}
                    {assignedUsers.length > visibleAssignedUsers.length && (
                      <li>+{assignedUsers.length - visibleAssignedUsers.length} usuarios más</li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </div>
          <div className="geoeasy-geojson-footer-actions">
            <button
              type="button"
              className="btn btn-ghost"
              id="geoeasyGeoJsonCloseBtn"
              onClick={onClose}
            >
              Cerrar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              id="geoeasyGeoJsonSaveBtn"
              disabled={saving || Boolean(result) || !zoneName.trim() || !department || !city}
              onClick={onSave}
            >
              {saving ? 'Creando zona…' : result ? 'Zona creada' : 'Crear zona de geolocalización'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
