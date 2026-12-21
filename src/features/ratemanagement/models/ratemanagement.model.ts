/**
 * Modelo de datos del componente Rate Management (Gestión Tarifas).
 *
 * Toda la configuración que antes vivía "quemada" en ProyecciónTarifas.html
 * (categorías, monedas, usuarios, tarifas por uso/cuenta) queda tipada aquí.
 */

export type UsageType = 'empresarial' | 'personal';
export type AccountType = 'freemium' | 'premium';
export type CurrencyCode = 'USD' | 'COP';
export type CategoryKey = 'comision' | 'vas' | 'suscripcion' | 'publicidad';
export type ChargeType = 'fijo' | 'porcentaje' | 'mensual' | 'por_envio';
export type TrmSource = 'auto' | 'manual' | 'error';

export interface TariffItem {
  id: string;
  name: string;
  /** Valor almacenado siempre en USD (o porcentaje cuando type === 'porcentaje'). */
  value: number;
  type: ChargeType;
  desc: string;
  active: boolean;
  /** Tope de usos libres antes de liquidar la tarifa (ej. VAS). */
  freeLimit: number;
}

export type CategoryTariffs = Record<CategoryKey, TariffItem[]>;
export type AccountTariffs = Record<AccountType, CategoryTariffs>;
export type RateManagementData = Record<UsageType, AccountTariffs>;

export interface RateUser {
  id: string;
  name: string;
  email: string;
  usage: UsageType;
  account: AccountType;
}

/** Fila de la tabla de tarifas asignadas por defecto. */
export interface DefaultRate {
  id: string;
  usage: UsageType;
  account: AccountType;
  category: CategoryKey;
  tariffName: string;
}

export interface CurrencyState {
  currency: CurrencyCode;
  trm: number;
  trmSource: TrmSource;
  trmLastUpdate: string | null;
}

/** Clave `${category}|${tariffId}` → envíos mensuales proyectados. */
export type ProjectionMap = Record<string, number>;

/** Clave `${usage}|${account}|${category}|${tariffId}`. */
export type CheckedKey = string;

/** userId → lista de claves `${category}|${tariffId}`. */
export type AssignmentMap = Record<string, string[]>;

export type CategoryTone = 'indigo' | 'purple' | 'amber' | 'rose';

export interface CategoryMeta {
  label: string;
  short: string;
  color: CategoryTone;
  icon: string;
}

export interface CurrencyMeta {
  symbol: string;
  label: string;
  locale: string;
  decimals: number;
  name: string;
}

export interface UsageAccountColumn {
  usage: UsageType;
  account: AccountType;
  label: string;
  sublabel: string;
}

export interface PersistedRateManagementState {
  data: RateManagementData;
  currency: CurrencyState;
  projections: ProjectionMap;
  checked: CheckedKey[];
  assignments: AssignmentMap;
  defaultRates: DefaultRate[];
}

export interface ServiceListItem {
  cat: CategoryKey;
  id: string;
  name: string;
  type: ChargeType;
  icon: string;
}

export interface ServiceProjectionTotal {
  value: number;
  isPercentage: boolean;
  hasProjection: boolean;
  projection: number;
  anyChecked: boolean;
}

export interface RowProjectionTotal {
  value: number;
  hasProjection: boolean;
}

export interface ExportSnapshot {
  exportedAt: string;
  currency: {
    code: CurrencyCode;
    trm: number;
    trmSource: TrmSource;
    trmLastUpdate: string | null;
    name: string;
  };
  currentView: { usage: UsageType; account: AccountType };
  projections: ProjectionMap;
  checked: CheckedKey[];
  users: RateUser[];
  assignments: AssignmentMap;
  defaultRates: DefaultRate[];
  data: RateManagementData;
}

export const CATEGORY_ORDER: CategoryKey[] = ['comision', 'vas', 'suscripcion', 'publicidad'];

export const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  comision: { label: 'Comisión por Envío', short: 'Comisión', color: 'indigo', icon: '📦' },
  vas: { label: 'VAS - Valores Agregados', short: 'VAS', color: 'purple', icon: '✨' },
  suscripcion: { label: 'Suscripción & Servicios', short: 'Suscripción', color: 'amber', icon: '⭐' },
  publicidad: { label: 'Publicidad en App', short: 'Publicidad', color: 'rose', icon: '📢' },
};

export const CHARGE_TYPE_LABELS: Record<ChargeType, string> = {
  fijo: 'Fijo',
  porcentaje: '%',
  mensual: '/mes',
  por_envio: '/envío',
};

export const CURRENCY_CONFIG: Record<CurrencyCode, CurrencyMeta> = {
  USD: { symbol: '$', label: 'USD', locale: 'en-US', decimals: 2, name: 'Dólar USA' },
  COP: { symbol: '$', label: 'COP', locale: 'es-CO', decimals: 0, name: 'Peso Colombiano' },
};

export const USAGE_ACCOUNT_COLUMNS: UsageAccountColumn[] = [
  { usage: 'empresarial', account: 'freemium', label: 'Empresarial', sublabel: 'Freemium' },
  { usage: 'empresarial', account: 'premium', label: 'Empresarial', sublabel: 'Premium' },
  { usage: 'personal', account: 'freemium', label: 'Personal', sublabel: 'Freemium' },
  { usage: 'personal', account: 'premium', label: 'Personal', sublabel: 'Premium' },
];

export const USAGE_TYPES: UsageType[] = ['empresarial', 'personal'];
export const ACCOUNT_TYPES: AccountType[] = ['freemium', 'premium'];

export const STORAGE_KEYS = {
  data: 'tarify-data',
  currency: 'tarify-currency',
  projections: 'tarify-projections',
  checked: 'tarify-checked',
  assignments: 'enviofacil-assignments',
  defaultRates: 'enviofacil-default-rates',
  schema: 'enviofacil-tarify-schema',
  legacyUsers: 'enviofacil-users',
} as const;

/** Versión del esquema persistido. Se incrementa al cambiar la forma de los datos. */
export const PERSISTENCE_VERSION = 4;

export const TRM_ENDPOINT = 'https://open.er-api.com/v6/latest/USD';
export const TRM_FALLBACK_ENDPOINT = 'https://api.exchangerate-api.com/v4/latest/USD';
export const DEFAULT_TRM = 4000;

export function createId(): string {
  return `id-${Math.random().toString(36).slice(2, 11)}`;
}

export function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createDefaultData(): RateManagementData {
  const base: CategoryTariffs = {
    comision: [
      { id: createId(), name: 'Envío estándar', value: 2.5, type: 'fijo', desc: 'Comisión por envío entregado en zona estándar', active: true, freeLimit: 0 },
      { id: createId(), name: 'Envío express', value: 4.75, type: 'fijo', desc: 'Comisión por envío entregado en menos de 24h', active: true, freeLimit: 0 },
      { id: createId(), name: 'Comisión internacional', value: 8.5, type: 'porcentaje', desc: 'Porcentaje sobre valor declarado', active: true, freeLimit: 0 },
    ],
    vas: [
      { id: createId(), name: 'Tracking del envío', value: 0.5, type: 'fijo', desc: 'Seguimiento en tiempo real', active: true, freeLimit: 2 },
      { id: createId(), name: 'Tracking Envío Adicional', value: 0.5, type: 'fijo', desc: 'Consulta de tracking adicional fuera del tope libre', active: true, freeLimit: 0 },
      { id: createId(), name: 'Seguro de envío', value: 1.5, type: 'porcentaje', desc: 'Cobertura sobre valor declarado', active: true, freeLimit: 0 },
      { id: createId(), name: 'Gestión de documentos adjuntos', value: 0.75, type: 'fijo', desc: 'Digitalización y gestión', active: true, freeLimit: 2 },
      { id: createId(), name: 'Chat por envío', value: 0.3, type: 'fijo', desc: 'Canal de comunicación por envío', active: true, freeLimit: 0 },
      { id: createId(), name: 'Evidencia de envío', value: 1.25, type: 'fijo', desc: 'Fotografías y firmas de entrega', active: true, freeLimit: 2 },
    ],
    suscripcion: [
      { id: createId(), name: 'Plan mensual', value: 29.99, type: 'mensual', desc: 'Suscripción básica a la plataforma', active: true, freeLimit: 0 },
      { id: createId(), name: 'Envíos por lote (Rutas)', value: 0.15, type: 'por_envio', desc: 'Optimización de rutas por lote', active: true, freeLimit: 0 },
      { id: createId(), name: 'Servicios básicos ilimitados', value: 49.99, type: 'mensual', desc: 'Sin límite de envíos en periodo', active: true, freeLimit: 0 },
    ],
    publicidad: [
      { id: createId(), name: 'Banner suscriptores', value: 15, type: 'mensual', desc: 'Espacio publicitario para suscriptores', active: true, freeLimit: 0 },
      { id: createId(), name: 'Publicidad terceros', value: 0.05, type: 'porcentaje', desc: 'Comisión por anuncios de terceros', active: true, freeLimit: 0 },
    ],
  };

  const result = {} as RateManagementData;
  USAGE_TYPES.forEach(usage => {
    result[usage] = {} as AccountTariffs;
    ACCOUNT_TYPES.forEach(account => {
      result[usage][account] = cloneData(base);
    });
  });
  USAGE_TYPES.forEach(usage => {
    result[usage].premium.comision[0].value = 1.99;
    result[usage].premium.comision[0].desc = 'Tarifa reducida para cuenta premium';
    result[usage].premium.suscripcion[0].value = 59.99;
    result[usage].premium.suscripcion[0].name = 'Plan premium mensual';
    result[usage].premium.publicidad = [];
  });
  return result;
}

export function createDefaultCurrency(): CurrencyState {
  return { currency: 'COP', trm: DEFAULT_TRM, trmSource: 'manual', trmLastUpdate: null };
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Tabla `defaultRates`: tarifas que se asignan por defecto a cada combinación
 * de tipo de uso y clase de cuenta.
 *
 * - Las cuentas Freemium no tienen tarifas asignadas por defecto.
 * - Las cuentas Premium: Envío estándar + los tres VAS solicitados.
 * - Tipo de uso Empresarial y clase Premium: además las tres tarifas de
 *   Suscripción & Servicios.
 */
export function createDefaultRates(): DefaultRate[] {
  const baseRows: Array<[CategoryKey, string]> = [
    ['comision', 'Envío estándar'],
    ['vas', 'Gestión de documentos adjuntos'],
    ['vas', 'Chat por envío'],
    ['vas', 'Evidencia de envío'],
  ];
  const empresarialRows: Array<[CategoryKey, string]> = [
    ['suscripcion', 'Plan premium mensual'],
    ['suscripcion', 'Envíos por lote (Rutas)'],
    ['suscripcion', 'Servicios básicos ilimitados'],
  ];
  const rows: DefaultRate[] = [];
  USAGE_TYPES.forEach(usage => {
    const account: AccountType = 'premium';
    const entries = usage === 'empresarial' ? [...baseRows, ...empresarialRows] : baseRows;
    entries.forEach(([category, tariffName]) => {
      rows.push({
        id: `dr-${usage}-${account}-${category}-${slugify(tariffName)}`,
        usage,
        account,
        category,
        tariffName,
      });
    });
  });
  return rows;
}
