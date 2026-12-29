export const ADDRESS_STANDARD_MESSAGE =
  'La dirección debe cumplir el estándar colombiano e incluir ciudad y departamento. Por favor, valide la dirección haciendo clic en el botón «Validar» que está al frente de la dirección.';

export const ADDRESS_FORMAT_MESSAGE =
  'Ingresa una dirección válida. Usa el estándar colombiano: CL 100 # 15-20.';

export const ADDRESS_FORMAT_HINT = 'Ej: CL 100 # 15-20';

export const MAX_ADDRESS_LINE_LENGTH = 300;

const STREET_TYPE_ALIASES: Record<string, string> = {
  CALLE: 'CL',
  CLL: 'CL',
  CL: 'CL',
  CARRERA: 'KR',
  CRA: 'KR',
  CR: 'KR',
  KRA: 'KR',
  KR: 'KR',
  AVENIDA: 'AV',
  AV: 'AV',
  DIAGONAL: 'DG',
  DG: 'DG',
  TRANSVERSAL: 'TV',
  TV: 'TV',
  AUTOPISTA: 'AU',
  AU: 'AU',
  AK: 'AK',
  AC: 'AC',
  CARRETERA: 'CT',
  CT: 'CT',
  CIRCULAR: 'CQ',
  CQ: 'CQ',
  CAMINO: 'CAM',
  CAM: 'CAM',
  KILOMETRO: 'KM',
  KM: 'KM',
  BARRIO: 'BQ',
  BQ: 'BQ',
  MANZANA: 'MZ',
  MZ: 'MZ',
  INTERIOR: 'IN',
  IN: 'IN',
  CIRCUNVALAR: 'CV',
  CV: 'CV',
};

const ADDRESS_COMPLEMENT_CODES = 'APARTAMENTO|INTERIOR|TORRE|BLOQUE|MANZANA|LOTE|LOCAL|OFICINA|PISO|AP|IN|TO|BL|MZ|LT|LC|OF|PI';
const ADDRESS_NUMBER_PART_PATTERN = '[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]{1,6}';
const ADDRESS_NUMBER_SUFFIX_PATTERN = `(?:\\s+(?!(?:${ADDRESS_COMPLEMENT_CODES})\\b)(?:[A-Za-z]{1,2}|BIS))?`;
const ADDRESS_COMPLEMENT_PATTERN = `(?:\\s+(?:${ADDRESS_COMPLEMENT_CODES})\\s*[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]{1,6})`;
const URBAN_ADDRESS_PATTERN = new RegExp(
  `^(?:CL|KR|AV|DG|TV|AU|AK|AC|CT|CQ|CV)(?:\\s+[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+){1,3}\\s*(?:#|No\\.?)\\s*(?:Km\\s*)?${ADDRESS_NUMBER_PART_PATTERN}(?:\\s+(?:[A-Za-z]{1,2}|BIS))?(?:\\s*-\\s*${ADDRESS_NUMBER_PART_PATTERN}${ADDRESS_NUMBER_SUFFIX_PATTERN})*(?:\\s+(?:N|S|E|W|BIS|Bis))?${ADDRESS_COMPLEMENT_PATTERN}?$`,
  'i',
);

const RURAL_ADDRESS_PATTERN = /^(?:CAM|KM|BQ|MZ|IN)(?:\s+[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+){1,6}$/i;

const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/;

export type AddressValidationResult = {
  value: string;
  normalized: string;
  addressLine: string;
  isEmpty: boolean;
  isValid: boolean;
  message: string | null;
};

function collapseWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function addressLineFromValue(value: string): string {
  return collapseWhitespace(value).split(',')[0]?.trim() ?? '';
}

export function normalizeAddressForValidation(value: string | null | undefined): string {
  const normalized = addressLineFromValue(String(value ?? ''));
  if (!normalized) return '';

  const avenueCalle = normalized.match(/^avenida\s+calle\b/i);
  if (avenueCalle) return `AC ${normalized.slice(avenueCalle[0].length).trim()}`;

  const avenueCarrera = normalized.match(/^avenida\s+carrera\b/i);
  if (avenueCarrera) return `AK ${normalized.slice(avenueCarrera[0].length).trim()}`;

  return normalized.replace(/^([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)\.?\s+/, (prefix, token: string) => {
    const key = token
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return `${STREET_TYPE_ALIASES[key] ?? key} `;
  });
}

export function validateAddress(value: string | null | undefined): AddressValidationResult {
  const raw = String(value ?? '').trim();
  const addressLine = addressLineFromValue(raw);
  if (!addressLine) {
    return {
      value: raw,
      normalized: '',
      addressLine: '',
      isEmpty: true,
      isValid: false,
      message: ADDRESS_FORMAT_MESSAGE,
    };
  }

  const normalized = normalizeAddressForValidation(addressLine);
  const valid =
    !CONTROL_CHARS_PATTERN.test(raw) &&
    normalized.length <= MAX_ADDRESS_LINE_LENGTH &&
    (URBAN_ADDRESS_PATTERN.test(normalized) || RURAL_ADDRESS_PATTERN.test(normalized));

  return {
    value: raw,
    normalized,
    addressLine: normalized,
    isEmpty: false,
    isValid: valid,
    message: valid ? null : ADDRESS_FORMAT_MESSAGE,
  };
}

export function isValidColombianAddress(value: string): boolean {
  return validateAddress(value).isValid;
}
