import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  TrackingMapHandle,
  TrackingMapMarkerConfig,
  TrackingMapProvider,
  TrackingPoint,
} from '../models/trackingshipment.model';

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function popupHtml(marker: TrackingMapMarkerConfig): string {
  return `
    <div class="tracking-popup">
      <div class="tracking-popup-title">${escapeHtml(marker.title)}</div>
      <div class="tracking-popup-desc">${escapeHtml(marker.description).replace(/\n/g, '<br>')}</div>
    </div>`;
}

function markerIcon(marker: TrackingMapMarkerConfig): L.DivIcon {
  if (marker.kind === 'user') {
    return L.divIcon({
      className: 'tracking-div-icon',
      html: `
        <div class="tracking-user-marker">
          <span class="tracking-user-marker-dot"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4"></circle>
            <path d="M4 21a8 8 0 0 1 16 0"></path>
          </svg>
        </div>
        <span class="tracking-marker-label tracking-user-marker-label">Tu ubicación</span>`,
      iconSize: [48, 65],
      iconAnchor: [24, 48],
      popupAnchor: [0, -48],
    });
  }

  if (marker.kind === 'driver') {
    return L.divIcon({
      className: 'tracking-div-icon',
      html: `
        <div class="tracking-driver-marker-container">
          <div class="tracking-driver-marker">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="1" y="3" width="15" height="13" rx="2"></rect>
              <path d="M16 8h4l3 3v5h-7"></path>
              <circle cx="5.5" cy="18.5" r="2.5"></circle>
              <circle cx="18.5" cy="18.5" r="2.5"></circle>
            </svg>
          </div>
        </div>`,
      iconSize: [48, 48],
      iconAnchor: [24, 24],
      popupAnchor: [0, -24],
    });
  }

  const origin = marker.kind === 'origin';
  return L.divIcon({
    className: 'tracking-div-icon',
    html: `
      <div class="tracking-marker-pin ${origin ? 'tracking-marker-origin' : 'tracking-marker-destination'}">
        <span class="tracking-marker-content">${origin ? '📦' : '🏠'}</span>
      </div>
      <span class="tracking-marker-label">${origin ? 'Origen' : 'Destino'}</span>`,
    iconSize: [40, 60],
    iconAnchor: [20, 50],
    popupAnchor: [0, -50],
  });
}

function toLatLng(point: TrackingPoint): L.LatLngTuple {
  return [point.lat, point.lng];
}

export const createLeafletTrackingMap: TrackingMapProvider = (container, snapshot) => {
  const map = L.map(container, {
    zoomControl: true,
    attributionControl: true,
  }).setView(toLatLng(snapshot.fitPoints[0] ?? { lat: 4.711, lng: -74.0721 }), 8);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    subdomains: 'abc',
    maxZoom: 19,
  }).addTo(map);

  snapshot.lines.forEach(line => {
    if (line.points.length < 2) return;
    L.polyline(line.points.map(toLatLng), {
      color: line.color,
      weight: line.weight,
      opacity: line.opacity,
      dashArray: line.dashArray,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);
  });

  const markers = new Map<string, L.Marker>();
  snapshot.markers.forEach(markerConfig => {
    const marker = L.marker(toLatLng(markerConfig.position), {
      icon: markerIcon(markerConfig),
    })
      .addTo(map)
      .bindPopup(popupHtml(markerConfig), {
        className: 'tracking-popup-shell',
        closeButton: false,
      });
    markers.set(markerConfig.id, marker);
  });

  const fitRoute = (animate = false) => {
    const points = snapshot.fitPoints.length >= 2
      ? snapshot.fitPoints
      : snapshot.markers.map(marker => marker.position);
    const compact = window.matchMedia('(max-width: 767px)').matches;
    // En móvil la ruta debe quedar en la franja visible sobre el bottom sheet;
    // en escritorio, a la derecha del panel de detalles.
    const paddingTopLeft: L.PointExpression = compact ? [20, 120] : [460, 100];
    const paddingBottomRight: L.PointExpression = compact
      ? [20, Math.max(200, Math.round(container.clientHeight * 0.62))]
      : [20, 30];

    if (points.length >= 1) {
      map.fitBounds(
        L.latLngBounds(points.map(toLatLng)).pad(points.length > 1 ? 0.2 : 0.04),
        { animate, paddingTopLeft, paddingBottomRight, maxZoom: points.length > 1 ? 15 : 14 },
      );
    }
  };

  fitRoute();
  const sizeTimer = window.setTimeout(() => map.invalidateSize(), 0);

  const handle: TrackingMapHandle = {
    updateDriver(position) {
      const driver = markers.get('driver');
      if (driver) driver.setLatLng(toLatLng(position));
    },
    centerRoute() {
      fitRoute(true);
    },
    invalidateSize() {
      map.invalidateSize();
    },
    destroy() {
      window.clearTimeout(sizeTimer);
      map.remove();
    },
  };

  return handle;
};
