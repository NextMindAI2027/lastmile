/** Longitud estándar de los números de teléfono capturados en la app. */
export const PHONE_DIGITS_LENGTH = 10;

export const PHONE_VALIDATION_MESSAGE = 'El teléfono debe tener 10 números.';

/** Extrae únicamente los dígitos de un valor de teléfono. */
export function phoneDigits(value: string | null | undefined): string {
  return String(value ?? '').replace(/\D/g, '');
}

/** Normaliza lo escrito por el usuario a un máximo de 10 dígitos. */
export function sanitizePhoneInput(value: string | null | undefined): string {
  return phoneDigits(value).slice(0, PHONE_DIGITS_LENGTH);
}

/** Valida que el teléfono tenga exactamente 10 dígitos. */
export function isValidPhone(value: string | null | undefined): boolean {
  return phoneDigits(value).length === PHONE_DIGITS_LENGTH;
}

export function isBlankPhone(value: string | null | undefined): boolean {
  return phoneDigits(value).length === 0;
}
