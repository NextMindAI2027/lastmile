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

export const appParameters = {
  /** URL del registro para invitados. */
  guestregistration: readParameter(
    import.meta.env.VITE_GUESTREGISTRATION,
    `${window.location.origin}/guestregistration`,
  ),
};
