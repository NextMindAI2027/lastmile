import type { ConfirmacionRecepcionViewModel } from '../models/confirmacionrecepcion.model';

export function displayCode(code?: string): string {
  const value = String(code ?? '').trim();
  if (!value) return '#---';
  return value.startsWith('#') ? value : `#${value}`;
}

export function displayWeight(weight?: string | number): string {
  const value = String(weight ?? '').trim();
  if (!value) return 'Sin peso';
  return /kg$/i.test(value) ? value : `${value} kg`;
}

export function formatDeliveredAt(value?: string | null): string {
  const date = value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return safeDate.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export const confirmacionrecepcionService = {
  getPage(): Pick<ConfirmacionRecepcionViewModel, 'page'> {
    return { page: 'confirmacionrecepcion' };
  },
  displayCode,
  displayWeight,
  formatDeliveredAt,
};
