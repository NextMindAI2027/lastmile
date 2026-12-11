export const CARGO_NATURE_IDS = [
  'paqueteria',
  'carga',
  'pesada',
  'especial',
  'altovalor',
  'urgente',
] as const;

export type CargoNatureId = (typeof CARGO_NATURE_IDS)[number];

export type CargoNatureAccent = 'pink' | 'amber' | 'rose' | 'slate' | 'yellow' | 'red';

export interface CargoNatureDefinition {
  id: CargoNatureId;
  icon: string;
  name: string;
  description: string;
  tags?: string[];
  accent: CargoNatureAccent;
}

export const VEHICLE_TYPE_IDS = [
  'van',
  'cargo_bike',
  'lev',
  'truck',
  'large_van',
  'refrigerated_truck',
  'temperature_drone',
  'specialized_van',
  'materials_truck',
  'dump_truck',
  'multirotor_drone',
  'lev_express',
  'armored_van',
  'express_van',
] as const;

export type VehicleTypeId = (typeof VEHICLE_TYPE_IDS)[number];

export interface VehicleTypeDefinition {
  id: VehicleTypeId;
  label: string;
}

/** Tipos de vehículo canónicos que pueden persistirse como modos de transporte. */
export const VEHICLE_TYPES: Record<VehicleTypeId, VehicleTypeDefinition> = {
  van: { id: 'van', label: 'Furgoneta (Van)' },
  cargo_bike: { id: 'cargo_bike', label: 'Bicicleta de Carga' },
  lev: { id: 'lev', label: 'Vehículo Eléctrico (LEV)' },
  truck: { id: 'truck', label: 'Camión (Truck)' },
  large_van: { id: 'large_van', label: 'Furgoneta Grande' },
  refrigerated_truck: { id: 'refrigerated_truck', label: 'Camión Refrigerado' },
  temperature_drone: { id: 'temperature_drone', label: 'Dron con Control Temp.' },
  specialized_van: { id: 'specialized_van', label: 'Furgoneta Especializada' },
  materials_truck: { id: 'materials_truck', label: 'Camión de Materiales' },
  dump_truck: { id: 'dump_truck', label: 'Volqueta' },
  multirotor_drone: { id: 'multirotor_drone', label: 'Dron Multirrotor' },
  lev_express: { id: 'lev_express', label: 'LEV Express' },
  armored_van: { id: 'armored_van', label: 'Furgoneta Blindada' },
  express_van: { id: 'express_van', label: 'Furgoneta Exprés' },
};

/** Modo de transporte mostrado para una naturaleza; conserva el tipo de vehículo persistible. */
export interface TransportModeOption {
  vehicleType: VehicleTypeId;
  icon: string;
  name: string;
  description: string;
}

/**
 * Orden de naturalezas visibles en el selector.
 * Carga Especial y Alto Valor quedan comentadas para que no aparezcan.
 */
export const CARGO_NATURE_ORDER: readonly CargoNatureId[] = [
  'paqueteria',
  'carga',
  'pesada',
  // 'especial',
  // 'altovalor',
  'urgente',
];

/** Naturaleza asignada por defecto cuando la cuenta no puede elegirla. */
export const DEFAULT_CARGO_NATURE: CargoNatureId = 'paqueteria';

export interface CargoNatureAccessUser {
  usage_type?: string | null;
  account_type?: string | null;
  account_type_id?: number | null;
}

/**
 * El selector de naturaleza solo se habilita para cuentas con tipo de uso
 * Empresarial y clase de cuenta Premium.
 */
export function canSelectCargoNature(user: CargoNatureAccessUser | null | undefined): boolean {
  if (!user) return false;

  const usage = String(user.usage_type ?? '').trim().toLowerCase();
  const account = String(user.account_type ?? '').trim().toLowerCase();
  const isPremium = account === 'premium' || (!account && user.account_type_id === 2);

  return usage === 'empresarial' && isPremium;
}

export const CARGO_NATURES: Record<CargoNatureId, CargoNatureDefinition> = {
  paqueteria: {
    id: 'paqueteria',
    icon: '📦',
    name: 'Paquetería',
    description: 'Paquetes individuales < 32 kg',
    accent: 'pink',
  },
  carga: {
    id: 'carga',
    icon: '📫',
    name: 'Carga',
    description: 'Varios paquetes, vólumenes mayores o iguales a 32 Kg',
    accent: 'amber',
  },
  pesada: {
    id: 'pesada',
    icon: '🏋️',
    name: 'Carga Pesada',
    description: 'Peso y tamaño sustanciales (varios viajes)',
    tags: ['Camiones', 'Volquetas'],
    accent: 'slate',
  },
  especial: {
    id: 'especial',
    icon: '⚠️',
    name: 'Carga Especial',
    description: 'Requiere condiciones específicas',
    tags: ['Tóxica', 'Frágil', 'Perecedera', 'Refrigerada', 'Inflamable'],
    accent: 'rose',
  },
  altovalor: {
    id: 'altovalor',
    icon: '💎',
    name: 'Alto Valor',
    description: 'Electrónica, joyería, farmacéuticos',
    accent: 'yellow',
  },
  urgente: {
    id: 'urgente',
    icon: '⏱️',
    name: 'Carga Urgente',
    description: 'Tiempo para entrega crítico',
    accent: 'red',
  },
};

/**
 * Modos de transporte permitidos por naturaleza de carga.
 * Esta es la fuente de verdad que se valida antes de persistir.
 */
export const CARGO_NATURE_TRANSPORT_MODES: Record<CargoNatureId, readonly TransportModeOption[]> = {
  paqueteria: [
    { vehicleType: 'van', icon: '🚐', name: 'Furgoneta (Van)', description: '100-130 paquetes, 500-1,200 kg' },
    { vehicleType: 'cargo_bike', icon: '🚲', name: 'Bicicleta de Carga', description: '50-200 kg, 2-4 ruedas' },
    { vehicleType: 'lev', icon: '⚡', name: 'Vehículo Eléctrico (LEV)', description: 'Urbano sostenible, hasta 1,000 kg' },
  ],
  carga: [
    { vehicleType: 'truck', icon: '🚛', name: 'Camión (Truck)', description: 'FTL/LTL, hasta miles de kg' },
    { vehicleType: 'large_van', icon: '🚐', name: 'Furgoneta Grande', description: 'Carga voluminosa B2B' },
  ],
  especial: [
    { vehicleType: 'refrigerated_truck', icon: '🚛', name: 'Camión Refrigerado', description: 'Cadena de frío, perecederos' },
    { vehicleType: 'temperature_drone', icon: '✈️', name: 'Dron con Control Temp.', description: 'Farmacéuticos urgentes' },
    { vehicleType: 'specialized_van', icon: '🚐', name: 'Furgoneta Especializada', description: 'Equipamiento específico' },
  ],
  pesada: [
    { vehicleType: 'truck', icon: '🚛', name: 'Camión (Truck)', description: 'Muebles, electrodomésticos, maquinaria' },
    { vehicleType: 'materials_truck', icon: '🚛', name: 'Camión de Materiales', description: 'Materiales de Construcción' },
    { vehicleType: 'dump_truck', icon: '🚚', name: 'Volqueta', description: 'Transporte de escombros y residuos' },
  ],
  altovalor: [
    { vehicleType: 'multirotor_drone', icon: '✈️', name: 'Dron Multirrotor', description: 'Alta seguridad, velocidad' },
    { vehicleType: 'lev_express', icon: '⚡', name: 'LEV Express', description: 'Servicio exprés urbano' },
    { vehicleType: 'armored_van', icon: '🚐', name: 'Furgoneta Blindada', description: 'Seguridad reforzada' },
  ],
  urgente: [
    { vehicleType: 'multirotor_drone', icon: '✈️', name: 'Dron Multirrotor', description: 'Entrega inmediata, 2-20 kg' },
    { vehicleType: 'lev_express', icon: '⚡', name: 'LEV Express', description: 'Rápido y ágil en ciudad' },
    { vehicleType: 'express_van', icon: '🚐', name: 'Furgoneta Exprés', description: 'Servicio dedicado urgente' },
  ],
};

export const NATURECARGO_PERSISTENCE_VERSION = 1;
export const NATURECARGO_STORAGE_KEY = 'entrega-chain.naturecargo.selection';

/** Límite de peso para la naturaleza Paquetería. */
export const PAQUETERIA_WEIGHT_LIMIT_KG = 32;

/** Evento que emite el formulario de creación al superar el límite de peso. */
export const CARGO_NATURE_WEIGHT_EXCEEDED_EVENT = 'cargo-nature-weight-exceeded';

export interface CargoNatureWeightExceededDetail {
  weightKg: number;
}

const CARGO_NATURE_SET = new Set<string>(CARGO_NATURE_IDS);
const VEHICLE_TYPE_SET = new Set<string>(VEHICLE_TYPE_IDS);

export function isCargoNatureId(value: unknown): value is CargoNatureId {
  return typeof value === 'string' && CARGO_NATURE_SET.has(value);
}

export function isVehicleTypeId(value: unknown): value is VehicleTypeId {
  return typeof value === 'string' && VEHICLE_TYPE_SET.has(value);
}

export function getCargoNature(id: CargoNatureId): CargoNatureDefinition {
  return CARGO_NATURES[id];
}

export function getTransportModesForNature(id: CargoNatureId): readonly TransportModeOption[] {
  return CARGO_NATURE_TRANSPORT_MODES[id];
}

export function getVehicleTypesForNature(id: CargoNatureId): VehicleTypeId[] {
  return CARGO_NATURE_TRANSPORT_MODES[id].map(mode => mode.vehicleType);
}

export interface CargoNatureSelectionInput {
  nature: unknown;
  vehicleTypes: unknown;
}

export interface CargoNatureSelectionValidation {
  valid: boolean;
  nature: CargoNatureId | null;
  vehicleTypes: VehicleTypeId[];
  errors: string[];
}

/**
 * Valida que la naturaleza exista y que los tipos de vehículo correspondan
 * exactamente a los modos de transporte definidos para esa naturaleza.
 */
export function validateCargoNatureSelection(input: CargoNatureSelectionInput): CargoNatureSelectionValidation {
  const errors: string[] = [];
  const nature = isCargoNatureId(input.nature) ? input.nature : null;
  if (!nature) {
    errors.push('La naturaleza de la carga no es válida.');
  }

  if (!Array.isArray(input.vehicleTypes) || input.vehicleTypes.length === 0) {
    errors.push('Debe registrar al menos un modo de transporte.');
    return { valid: false, nature, vehicleTypes: [], errors };
  }

  const selected: VehicleTypeId[] = [];
  let hasInvalidType = false;
  input.vehicleTypes.forEach(value => {
    if (!isVehicleTypeId(value)) {
      hasInvalidType = true;
      return;
    }
    if (selected.includes(value)) {
      errors.push('Los modos de transporte no deben repetirse.');
      return;
    }
    selected.push(value);
  });

  if (hasInvalidType) {
    errors.push('Uno o más modos de transporte no son válidos.');
  }

  if (nature) {
    const expected = getVehicleTypesForNature(nature);
    const missing = expected.filter(vehicleType => !selected.includes(vehicleType));
    const extra = selected.filter(vehicleType => !expected.includes(vehicleType));

    if (missing.length > 0) {
      errors.push(`Faltan modos de transporte para ${CARGO_NATURES[nature].name}.`);
    }
    if (extra.length > 0) {
      errors.push(`Hay modos de transporte no permitidos para ${CARGO_NATURES[nature].name}.`);
    }
  }

  return {
    valid: errors.length === 0,
    nature,
    vehicleTypes: nature ? getVehicleTypesForNature(nature).filter(vehicleType => selected.includes(vehicleType)) : selected,
    errors,
  };
}
