import type { IncidentDto, PhotoState } from '../models/incident.model';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatDateLabel(value: Date): string {
  return `${pad(value.getDate())}/${pad(value.getMonth() + 1)}/${value.getFullYear()} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}

export function formatShortLocation(incident: IncidentDto): string {
  if (incident.location_address) {
    return incident.location_address.split(',').slice(0, 2).join(',').trim();
  }
  if (incident.latitude !== null && incident.longitude !== null) {
    return `${Number(incident.latitude).toFixed(4)}, ${Number(incident.longitude).toFixed(4)}`;
  }
  return 'No registrada';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('No fue posible leer la fotografía'));
    reader.readAsDataURL(file);
  });
}

export async function compressPhoto(file: File): Promise<PhotoState> {
  const raw = await readFileAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('La fotografía no es válida'));
    element.src = raw;
  });
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  const width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No fue posible procesar la fotografía');
  context.drawImage(image, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const content = dataUrl.split(',')[1] || '';
  const size = Math.round((content.length * 3) / 4);
  return {
    dataUrl,
    name: file.name ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : 'foto_incidente.jpg',
    size,
  };
}

export function getLocation(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Su navegador no soporta geolocalización.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });
}

export function geolocationError(error: GeolocationPositionError): string {
  if (error.code === 1) return 'Permiso de ubicación denegado. Habilítelo en el navegador.';
  if (error.code === 2) return 'Ubicación no disponible. Verifique el GPS.';
  if (error.code === 3) return 'Tiempo de espera agotado. Intente nuevamente.';
  return 'No se pudo obtener la ubicación.';
}

export function truncateLocation(value: string): string {
  return value.length > 60 ? `${value.substring(0, 60)}...` : value;
}

export function shortLocationFromState(
  location: { address?: string; lat: number; lng: number } | null,
): string {
  if (location?.address) {
    return location.address.split(',').slice(0, 2).join(',').trim();
  }
  if (location) {
    return `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
  }
  return 'No registrada';
}

export function emailRecipientsLabel(
  senderEmail: string | undefined,
  recipientEmail: string | null | undefined,
): string {
  const recipients = [senderEmail, recipientEmail]
    .map(value => (value || '').trim())
    .filter(Boolean);
  return recipients.length ? recipients.join(' · ') : 'Sin correos configurados en el envío';
}

export function nextIncidentCode(incidents: IncidentDto[]): string {
  const year = new Date().getFullYear();
  const count = incidents.filter(item => item.code.startsWith(`INC-${year}-`)).length;
  return `INC-${year}-${String(count + 1).padStart(4, '0')}`;
}
