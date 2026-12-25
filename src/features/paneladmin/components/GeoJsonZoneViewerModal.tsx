import { useEffect, useRef } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GeolocationZone } from '../../../services/auth';
import { formatDateTime } from '../utils/paneladmin.helpers';

type Props = {
  zone: GeolocationZone;
  onClose: () => void;
};

export default function GeoJsonZoneViewerModal({ zone, onClose }: Props) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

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
      zone.geojson as unknown as Parameters<typeof L.geoJSON>[0],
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
  }, [zone.geojson]);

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

  const locationLabel = [zone.department, zone.city].filter(Boolean).join(' · ');
  const assignedLabel = `${zone.assigned_count} ${zone.assigned_count === 1 ? 'usuario asignado' : 'usuarios asignados'}`;

  return (
    <div
      className="geoeasy-geojson-modal-backdrop"
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="geoeasy-geojson-modal"
        id="geoeasyGeoJsonViewModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="geoeasyGeoJsonViewModalTitle"
        data-geoeasy-geojson-view-modal="true"
      >
        <header className="geoeasy-geojson-modal-head">
          <div>
            <span className="geoeasy-geojson-kicker">Soporte · GeoEasy</span>
            <h2 id="geoeasyGeoJsonViewModalTitle">{zone.name}</h2>
            <p id="geoeasyGeoJsonViewModalMeta">
              {locationLabel ? `${locationLabel} · ` : ''}
              {zone.filename || 'archivo.geojson'} · {zone.geometry_type}
            </p>
          </div>
          <button
            type="button"
            className="geoeasy-geojson-modal-close"
            id="geoeasyGeoJsonViewClose"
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
            id="geoeasyGeoJsonViewMap"
            data-geoeasy-map="true"
          />
        </div>

        <footer className="geoeasy-geojson-footer">
          <div className="geoeasy-geojson-view-summary">
            <span><strong>Departamento:</strong> {zone.department || 'Sin dato'}</span>
            <span><strong>Ciudad:</strong> {zone.city || 'Sin dato'}</span>
            <span><strong>Asignados:</strong> {assignedLabel}</span>
            <span><strong>Creada:</strong> {formatDateTime(zone.created_at)}</span>
          </div>
          <div className="geoeasy-geojson-footer-actions">
            <button
              type="button"
              className="btn btn-primary"
              id="geoeasyGeoJsonViewCloseBtn"
              onClick={onClose}
            >
              Cerrar
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
