export const MAX_COP_INTEGER_DIGITS = 12;

/** Formatea los dígitos de un monto en pesos colombianos para un campo de texto. */
export function formatCopInput(value: string | number | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, MAX_COP_INTEGER_DIGITS);
  return digits ? `$ ${Number.parseInt(digits, 10).toLocaleString('es-CO')}` : '';
}

/** Extrae el monto en pesos (entero) desde un valor formateado o numérico. */
export function parseCopInput(value: string | number | null | undefined): number | undefined {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return undefined;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Formatea un monto como moneda colombiana, conservando centavos si existen. */
export function formatCop(value: number | string | null | undefined): string {
  if (value == null || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Reparte un monto en pesos entre N partes usando centavos. El residuo se
 * asigna a las últimas partes para que la suma coincida con el total.
 */
export function splitCopAmount(total: number, parts: number): number[] {
  if (!Number.isFinite(total) || !Number.isInteger(parts) || parts <= 0) return [];
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / parts);
  const remainder = totalCents - baseCents * parts;
  return Array.from({ length: parts }, (_, index) => (
    baseCents + (index >= parts - remainder ? 1 : 0)
  ) / 100);
}
