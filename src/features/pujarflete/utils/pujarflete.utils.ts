import type { DeliveryCountdown, DeliveryParts, PujarFleteServiceId } from '../models/pujarflete.model';

const pad = (value: number) => String(value).padStart(2, '0');

export const SERVICE_LABELS: Record<PujarFleteServiceId, string> = {
  insurance: 'Seguro',
  gpsTracking: 'Rastreo GPS',
  expressDelivery: 'Entrega express',
};

export function getDeliveryParts(value: string | null | undefined): DeliveryParts | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const hour12 = date.getHours() % 12 || 12;
  const isPm = date.getHours() >= 12;
  return {
    dateValue: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    dateText: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`,
    hour: pad(hour12),
    minute: pad(date.getMinutes()),
    meridiem: isPm ? 'p.m.' : 'a.m.',
    meridiemValue: isPm ? 'pm' : 'am',
  };
}

export function formatDeliveryAt(value: string | null | undefined): string {
  const parts = getDeliveryParts(value);
  return parts ? `${parts.dateText}, ${parts.hour}:${parts.minute} ${parts.meridiem}` : '---';
}

export function formatDistanceKm(value: string | number | null | undefined): string {
  if (value == null || value === '') return '---';
  const distance = Number(value);
  if (!Number.isFinite(distance)) return '---';
  return `${distance.toLocaleString('es-CO', { maximumFractionDigits: 2 })} km`;
}

export function getDeliveryCountdown(value: string | null | undefined, now = Date.now()): DeliveryCountdown {
  if (!value) return { visible: false, text: '', tone: 'normal' };
  const target = new Date(value).getTime();
  if (Number.isNaN(target)) return { visible: false, text: '', tone: 'normal' };

  const diffMs = target - now;
  if (diffMs <= 0) return { visible: true, text: 'Fecha vencida', tone: 'expired' };

  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const parts: string[] = [];
  if (days > 0) {
    parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);
    if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  } else if (hours > 0) {
    parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  } else {
    const minutes = Math.max(1, Math.floor(diffMs / 60_000));
    parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  }

  return {
    visible: true,
    text: `Faltan ${parts.join(' y ')}`,
    tone: diffMs <= 24 * 3_600_000 ? 'urgent' : 'normal',
  };
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCurrencyInput(digits: string): string {
  if (!digits) return '';
  return `$ ${Number.parseInt(digits, 10).toLocaleString('es-CO')}`;
}

/** Promedio de pujas en formato de moneda; 0 cuando no hay ofertas. */
export function formatAverageBid(value: number | null | undefined): string {
  const amount = Number(value);
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `$ ${safe.toLocaleString('es-CO')}`;
}

export function getEstimatedDelivery(daysRaw: string, hoursRaw: string, minutesRaw: string): string | null {
  if (minutesRaw.trim() === '') return null;
  const days = Number(daysRaw.trim() || '0');
  const hours = Number(hoursRaw.trim() || '0');
  const minutes = Number(minutesRaw.trim());
  if (![days, hours, minutes].every(Number.isFinite)) return null;
  if (days < 0 || days > 365 || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  if (days === 0 && hours === 0 && minutes === 0) return null;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`);
  parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  return parts.join(' ');
}

export function selectedServiceLabels(services: Record<PujarFleteServiceId, boolean>): string[] {
  return (Object.keys(SERVICE_LABELS) as PujarFleteServiceId[])
    .filter(id => services[id])
    .map(id => SERVICE_LABELS[id]);
}
