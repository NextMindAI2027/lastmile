import { COLOMBIA_DEPARTMENTS } from '../data/colombia';
import {
  ADDRESS_FORMAT_HINT,
  ADDRESS_FORMAT_MESSAGE,
  ADDRESS_STANDARD_MESSAGE,
  MAX_ADDRESS_LINE_LENGTH,
  isValidColombianAddress,
  normalizeAddressForValidation,
  validateAddress,
  type AddressValidationResult,
} from '../../../utils/address';

export {
  ADDRESS_FORMAT_HINT,
  ADDRESS_FORMAT_MESSAGE,
  ADDRESS_STANDARD_MESSAGE,
  MAX_ADDRESS_LINE_LENGTH,
  isValidColombianAddress,
  normalizeAddressForValidation,
  validateAddress,
  type AddressValidationResult,
};

export type AddressTarget = 'originAddress' | 'destinationAddress';

export type AddressValue = {
  departamento: string;
  ciudad: string;
  direccion: string;
  indicacion?: string;
};

/** Normaliza el nombre de una ciudad para comparaciones entre formularios. */
export function normalizeCityName(value: string | null | undefined): string {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (normalized === 'bogota' || normalized === 'bogota d.c.' || normalized === 'bogota dc') {
    return 'bogota d.c.';
  }
  return normalized.replace(/\s+/g, ' ');
}

/** Devuelve el departamento al que pertenece una ciudad del listado colombiano. */
export function findDepartmentForCity(city: string | null | undefined): string {
  const target = normalizeCityName(city);
  if (!target) return '';
  for (const [department, cities] of Object.entries(COLOMBIA_DEPARTMENTS)) {
    if (cities.some(item => normalizeCityName(item) === target)) return department;
  }
  return '';
}

/** Ajusta el nombre de la ciudad al valor usado por el componente Location. */
export function resolveCityForLocation(city: string | null | undefined): string {
  const trimmed = String(city ?? '').trim();
  return normalizeCityName(trimmed) === 'bogota d.c.' ? 'Bogotá D.C.' : trimmed;
}

export function formatAddressValue(value: AddressValue): string {
  return [
    value.direccion.trim(),
    value.indicacion?.trim() ?? '',
    value.ciudad.trim(),
    value.departamento.trim(),
  ].filter(Boolean).join(', ');
}

/** Dirección persistible que siempre incluye dirección, ciudad y departamento. */
export function formatStoredAddressValue(value: AddressValue): string {
  return [
    value.direccion.trim(),
    value.ciudad.trim(),
    value.departamento.trim(),
  ].filter(Boolean).join(', ');
}

export function hasCompleteAddress(value: AddressValue | null | undefined): value is AddressValue {
  return Boolean(
    value
    && value.direccion.trim()
    && value.ciudad.trim()
    && value.departamento.trim()
    && COLOMBIA_DEPARTMENTS[value.departamento],
  );
}

/** Interpreta una dirección guardada con formato "dirección, ciudad, departamento". */
export function parseAddressValue(value: string | null | undefined): AddressValue | null {
  const parts = String(value ?? '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;
  const departamento = parts[parts.length - 1];
  const ciudad = parts[parts.length - 2];
  if (!COLOMBIA_DEPARTMENTS[departamento] || !ciudad) return null;
  const streetParts = parts.slice(0, -2);
  const direccion = streetParts[0];
  if (!direccion) return null;
  return {
    departamento,
    ciudad,
    direccion,
    ...(streetParts.length > 1 ? { indicacion: streetParts.slice(1).join(', ') } : {}),
  };
}
