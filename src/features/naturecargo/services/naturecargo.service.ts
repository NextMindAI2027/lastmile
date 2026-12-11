import {
  DEFAULT_CARGO_NATURE,
  NATURECARGO_PERSISTENCE_VERSION,
  NATURECARGO_STORAGE_KEY,
  getVehicleTypesForNature,
  validateCargoNatureSelection,
  type CargoNatureId,
  type VehicleTypeId,
} from '../models/naturecargo.model';

export interface PersistedNatureCargoSelection {
  version: number;
  nature: CargoNatureId;
  vehicleTypes: VehicleTypeId[];
  confirmedAt: string;
}

/** Selección por defecto para cuentas que solo pueden usar Paquetería. */
export function createDefaultNatureCargoSelection(): PersistedNatureCargoSelection {
  return {
    version: NATURECARGO_PERSISTENCE_VERSION,
    nature: DEFAULT_CARGO_NATURE,
    vehicleTypes: getVehicleTypesForNature(DEFAULT_CARGO_NATURE),
    confirmedAt: new Date().toISOString(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Valida un registro leído de almacenamiento. Devuelve null cuando el
 * contenido no corresponde al catálogo actual de naturalezas y vehículos.
 */
export function validatePersistedNatureCargoSelection(raw: unknown): PersistedNatureCargoSelection | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== NATURECARGO_PERSISTENCE_VERSION) return null;

  const validation = validateCargoNatureSelection({
    nature: raw.nature,
    vehicleTypes: raw.vehicleTypes,
  });
  if (!validation.valid || !validation.nature) return null;

  const confirmedAt = typeof raw.confirmedAt === 'string' ? raw.confirmedAt : '';
  if (!confirmedAt || Number.isNaN(new Date(confirmedAt).getTime())) return null;

  return {
    version: NATURECARGO_PERSISTENCE_VERSION,
    nature: validation.nature,
    vehicleTypes: validation.vehicleTypes,
    confirmedAt,
  };
}

export function loadNatureCargoSelection(): PersistedNatureCargoSelection | null {
  try {
    const raw = window.localStorage.getItem(NATURECARGO_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    const validated = validatePersistedNatureCargoSelection(parsed);
    if (!validated) {
      window.localStorage.removeItem(NATURECARGO_STORAGE_KEY);
      return null;
    }
    return validated;
  } catch {
    return null;
  }
}

export function saveNatureCargoSelection(input: {
  nature: CargoNatureId;
  vehicleTypes: VehicleTypeId[];
}): PersistedNatureCargoSelection {
  const validation = validateCargoNatureSelection(input);
  if (!validation.valid || !validation.nature) {
    throw new Error(validation.errors[0] ?? 'La selección de naturaleza de carga no es válida.');
  }

  const record: PersistedNatureCargoSelection = {
    version: NATURECARGO_PERSISTENCE_VERSION,
    nature: validation.nature,
    vehicleTypes: validation.vehicleTypes,
    confirmedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(NATURECARGO_STORAGE_KEY, JSON.stringify(record));
  } catch {
    throw new Error('No fue posible guardar la selección de naturaleza de carga.');
  }

  return record;
}

export function clearNatureCargoSelection(): void {
  try {
    window.localStorage.removeItem(NATURECARGO_STORAGE_KEY);
  } catch {
    /* almacenamiento no disponible (modo privado, cuota, etc.) */
  }
}
