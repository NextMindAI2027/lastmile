/**
 * Parámetros de la aplicación.
 *
 * Se leen de variables de entorno de Vite (prefijo VITE_) y conservan un valor
 * por defecto para que la aplicación funcione sin configuración adicional.
 */

function readParameter(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

function readBooleanParameter(value: string | undefined, fallback: boolean): boolean {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return fallback;
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

/** Activa la validación obligatoria del correo electrónico (doble opt-in). */
export const IsDobleOptIn = readBooleanParameter(import.meta.env.VITE_IS_DOBLE_OPT_IN, true);

export const EMAIL_NOT_VERIFIED_MESSAGE =
  'El corre electrónico registrado, no esta validado, verifique su correo electrónico para confirmar';

export const appParameters = {
  IsDobleOptIn,
  /** URL del registro para invitados. */
  guestregistration: readParameter(
    import.meta.env.VITE_GUESTREGISTRATION,
    `${window.location.origin}/guestregistration`,
  ),
};
