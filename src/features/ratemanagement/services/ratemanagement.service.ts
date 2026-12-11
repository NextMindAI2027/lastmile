import {
  ACCOUNT_TYPES,
  CATEGORY_ORDER,
  CURRENCY_CONFIG,
  DEFAULT_TRM,
  PERSISTENCE_VERSION,
  STORAGE_KEYS,
  TRM_ENDPOINT,
  TRM_FALLBACK_ENDPOINT,
  USAGE_TYPES,
  createDefaultCurrency,
  createDefaultData,
  createDefaultRates,
  createId,
  type AccountTariffs,
  type AccountType,
  type AssignmentMap,
  type CategoryKey,
  type ChargeType,
  type CheckedKey,
  type CurrencyCode,
  type CurrencyState,
  type DefaultRate,
  type ExportSnapshot,
  type PersistedRateManagementState,
  type ProjectionMap,
  type RateManagementData,
  type RateUser,
  type TariffItem,
  type TrmSource,
  type UsageType,
} from '../models/ratemanagement.model';

const CATEGORY_SET = new Set<string>(CATEGORY_ORDER);
const USAGE_SET = new Set<string>(USAGE_TYPES);
const ACCOUNT_SET = new Set<string>(ACCOUNT_TYPES);
const CHARGE_TYPE_SET = new Set<string>(['fijo', 'porcentaje', 'mensual', 'por_envio']);

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento no disponible (modo privado, cuota, etc.) */
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeCurrency(value: unknown): CurrencyState {
  const fallback = createDefaultCurrency();
  if (!isRecord(value)) return fallback;
  const trm = Number(value.trm);
  return {
    currency: value.currency === 'USD' ? 'USD' : 'COP',
    trm: Number.isFinite(trm) && trm > 0 ? trm : DEFAULT_TRM,
    trmSource:
      value.trmSource === 'auto' || value.trmSource === 'manual' || value.trmSource === 'error'
        ? value.trmSource
        : 'manual',
    trmLastUpdate: typeof value.trmLastUpdate === 'string' ? value.trmLastUpdate : null,
  };
}

function sanitizeTariffItem(raw: unknown): TariffItem | null {
  if (!isRecord(raw)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const numericValue = Number(raw.value);
  const type: ChargeType =
    typeof raw.type === 'string' && CHARGE_TYPE_SET.has(raw.type) ? (raw.type as ChargeType) : 'fijo';
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createId(),
    name,
    value: Number.isFinite(numericValue) && numericValue >= 0 ? numericValue : 0,
    type,
    desc: typeof raw.desc === 'string' ? raw.desc : '',
    active: raw.active !== false,
  };
}

function sanitizeCategory(raw: unknown, fallback: TariffItem[]): TariffItem[] {
  if (!Array.isArray(raw)) return JSON.parse(JSON.stringify(fallback)) as TariffItem[];
  const result: TariffItem[] = [];
  const seen = new Set<string>();
  raw.forEach(entry => {
    const item = sanitizeTariffItem(entry);
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    result.push(item);
  });
  // Si el arreglo venía con datos pero ninguno era válido, se conserva el fallback.
  if (raw.length > 0 && result.length === 0) return JSON.parse(JSON.stringify(fallback)) as TariffItem[];
  return result;
}

function sanitizeData(raw: unknown, fallback: RateManagementData): RateManagementData {
  if (!isRecord(raw)) return JSON.parse(JSON.stringify(fallback)) as RateManagementData;
  const result = {} as RateManagementData;
  USAGE_TYPES.forEach(usage => {
    const rawUsage = isRecord(raw[usage]) ? (raw[usage] as Record<string, unknown>) : null;
    const accountResult = {} as AccountTariffs;
    ACCOUNT_TYPES.forEach(account => {
      const rawAccount = rawUsage && isRecord(rawUsage[account]) ? (rawUsage[account] as Record<string, unknown>) : null;
      const categoryResult = {} as Record<CategoryKey, TariffItem[]>;
      CATEGORY_ORDER.forEach(category => {
        categoryResult[category] = sanitizeCategory(
          rawAccount ? rawAccount[category] : undefined,
          fallback[usage][account][category],
        );
      });
      accountResult[account] = categoryResult;
    });
    result[usage] = accountResult;
  });
  return result;
}

function collectTariffKeys(data: RateManagementData): Set<string> {
  const keys = new Set<string>();
  USAGE_TYPES.forEach(usage => {
    ACCOUNT_TYPES.forEach(account => {
      CATEGORY_ORDER.forEach(category => {
        data[usage][account][category].forEach(item => keys.add(`${category}|${item.id}`));
      });
    });
  });
  return keys;
}

function sanitizeProjections(raw: unknown, validTariffKeys: Set<string>): ProjectionMap {
  const result: ProjectionMap = {};
  if (!isRecord(raw)) return result;
  Object.entries(raw).forEach(([key, value]) => {
    if (!validTariffKeys.has(key)) return;
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) result[key] = numeric;
  });
  return result;
}

function sanitizeChecked(raw: unknown, data: RateManagementData): CheckedKey[] {
  if (!Array.isArray(raw)) return [];
  const result = new Set<CheckedKey>();
  raw.forEach(entry => {
    if (typeof entry !== 'string') return;
    const parts = entry.split('|');
    if (parts.length !== 4) return;
    const [usage, account, category, id] = parts;
    if (!USAGE_SET.has(usage) || !ACCOUNT_SET.has(account) || !CATEGORY_SET.has(category)) return;
    const exists = data[usage as UsageType][account as AccountType][category as CategoryKey].some(item => item.id === id);
    if (exists) result.add(entry);
  });
  return Array.from(result);
}

function sanitizeAssignments(raw: unknown, validTariffKeys: Set<string>): AssignmentMap {
  const result: AssignmentMap = {};
  if (!isRecord(raw)) return result;
  Object.entries(raw).forEach(([userId, value]) => {
    if (!userId.trim() || !Array.isArray(value)) return;
    const validKeys = Array.from(
      new Set(value.filter((key): key is string => typeof key === 'string' && validTariffKeys.has(key))),
    );
    if (validKeys.length > 0) result[userId] = validKeys;
  });
  return result;
}

function sanitizeDefaultRates(raw: unknown): DefaultRate[] {
  const fallback = createDefaultRates();
  if (!Array.isArray(raw)) return fallback;
  const result: DefaultRate[] = [];
  const seen = new Set<string>();
  raw.forEach(entry => {
    if (!isRecord(entry)) return;
    const { usage, account, category } = entry;
    const tariffName = typeof entry.tariffName === 'string' ? entry.tariffName.trim() : '';
    if (
      typeof usage !== 'string' ||
      !USAGE_SET.has(usage) ||
      typeof account !== 'string' ||
      !ACCOUNT_SET.has(account) ||
      account === 'freemium' ||
      typeof category !== 'string' ||
      !CATEGORY_SET.has(category) ||
      !tariffName
    ) {
      return;
    }
    const signature = `${usage}|${account}|${category}|${tariffName}`.toLowerCase();
    if (seen.has(signature)) return;
    seen.add(signature);
    result.push({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : createId(),
      usage: usage as UsageType,
      account: account as AccountType,
      category: category as CategoryKey,
      tariffName,
    });
  });
  if (raw.length > 0 && result.length === 0) return fallback;
  return result;
}

/**
 * Carga y normaliza todo el estado persistido.
 *
 * Reglas de validación:
 * - La estructura de tarifas se reconstruye por uso/cuenta/categoría; las entradas
 *   inválidas se descartan y se conservan los valores por defecto cuando el bloque
 *   completo está corrupto.
 * - Solo se aceptan proyecciones de tarifas existentes y valores positivos.
 * - Solo se aceptan claves marcadas con formato y tarifa válidos.
 * - Solo se aceptan asignaciones a tarifas existentes.
 *
 * El resultado normalizado se vuelve a escribir para dejar el almacenamiento consistente.
 */
export function loadRateManagementState(): PersistedRateManagementState {
  const fallbackData = createDefaultData();
  const data = sanitizeData(readJson<unknown>(STORAGE_KEYS.data), fallbackData);
  const currency = sanitizeCurrency(readJson<unknown>(STORAGE_KEYS.currency));
  const validTariffKeys = collectTariffKeys(data);
  const projections = sanitizeProjections(readJson<unknown>(STORAGE_KEYS.projections), validTariffKeys);
  const checked = sanitizeChecked(readJson<unknown>(STORAGE_KEYS.checked), data);
  const assignments = sanitizeAssignments(readJson<unknown>(STORAGE_KEYS.assignments), validTariffKeys);
  const defaultRates = sanitizeDefaultRates(readJson<unknown>(STORAGE_KEYS.defaultRates));

  saveData(data);
  saveCurrency(currency);
  saveProjections(projections);
  saveChecked(checked);
  saveAssignments(assignments);
  saveDefaultRates(defaultRates);
  writeJson(STORAGE_KEYS.schema, PERSISTENCE_VERSION);
  try {
    // La lista de usuarios dejó de persistirse: ahora proviene del sistema.
    window.localStorage.removeItem(STORAGE_KEYS.legacyUsers);
  } catch {
    /* sin acceso a almacenamiento */
  }

  return { data, currency, projections, checked, assignments, defaultRates };
}

export function saveData(data: RateManagementData): void {
  writeJson(STORAGE_KEYS.data, data);
}

export function saveCurrency(currency: CurrencyState): void {
  writeJson(STORAGE_KEYS.currency, currency);
}

export function saveProjections(projections: ProjectionMap): void {
  writeJson(STORAGE_KEYS.projections, projections);
}

export function saveChecked(checked: Iterable<CheckedKey>): void {
  writeJson(STORAGE_KEYS.checked, Array.from(checked));
}

export function saveAssignments(assignments: AssignmentMap): void {
  writeJson(STORAGE_KEYS.assignments, assignments);
}

export function saveDefaultRates(defaultRates: DefaultRate[]): void {
  writeJson(STORAGE_KEYS.defaultRates, defaultRates);
}

export function assignmentsFromSets(source: Record<string, Set<string>>): AssignmentMap {
  const raw: AssignmentMap = {};
  Object.keys(source).forEach(userId => {
    raw[userId] = Array.from(source[userId]);
  });
  return raw;
}

export function setsFromAssignments(source: AssignmentMap): Record<string, Set<string>> {
  const result: Record<string, Set<string>> = {};
  Object.keys(source).forEach(userId => {
    result[userId] = new Set(Array.isArray(source[userId]) ? source[userId] : []);
  });
  return result;
}

export function formatCurrencyValue(value: number, currency: CurrencyCode): string {
  const config = CURRENCY_CONFIG[currency];
  try {
    return new Intl.NumberFormat(config.locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: config.decimals,
      maximumFractionDigits: config.decimals,
    }).format(value);
  } catch {
    return `${config.symbol}${value.toFixed(config.decimals)}`;
  }
}

export function toDisplayValue(valueUSD: number, currency: CurrencyCode, trm: number): number {
  return currency === 'USD' ? valueUSD : valueUSD * trm;
}

export function toUsdValue(valueDisplay: number, currency: CurrencyCode, trm: number): number {
  if (currency === 'USD') return valueDisplay;
  if (!trm || trm === 0) return valueDisplay;
  return valueDisplay / trm;
}

export function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export interface TrackingTariffUser {
  id?: string;
  usage_type?: string;
  account_type?: string;
  account_type_id?: number;
}

function normalizeTariffName(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function isTrackingTariffName(value: string): boolean {
  const normalized = normalizeTariffName(value);
  return normalized.includes('trackingdelenvio') || normalized.includes('trakingdelenvio');
}

function trackingUsageFor(user: TrackingTariffUser): UsageType {
  return user.usage_type === 'empresarial' ? 'empresarial' : 'personal';
}

function trackingAccountFor(user: TrackingTariffUser): AccountType {
  const label = String(user.account_type || '').trim().toLowerCase();
  if (label === 'premium') return 'premium';
  if (label === 'freemium') return 'freemium';
  return user.account_type_id === 2 ? 'premium' : 'freemium';
}

/**
 * Indica si el usuario tiene activa la tarifa VAS "Tracking del envío".
 *
 * Se revisan primero las asignaciones explícitas del usuario. Si no tiene
 * asignaciones válidas, se aplican las tarifas por defecto de su tipo de uso y
 * clase de cuenta. La tarifa también debe estar activa en el catálogo.
 */
export function userHasActiveTrackingAddon(
  user: TrackingTariffUser | null | undefined,
  state: PersistedRateManagementState = loadRateManagementState(),
): boolean {
  if (!user?.id) return false;
  const usage = trackingUsageFor(user);
  const account = trackingAccountFor(user);
  const assignedKeys = state.assignments[String(user.id)] ?? [];
  const validCategories = new Set<string>(CATEGORY_ORDER);
  let hasValidAssignment = false;

  for (const key of assignedKeys) {
    const [category, tariffId] = key.split('|');
    if (!validCategories.has(category)) continue;
    const item = state.data[usage][account][category as CategoryKey].find(candidate => candidate.id === tariffId);
    if (!item) continue;
    hasValidAssignment = true;
    if (category === 'vas' && item.active && isTrackingTariffName(item.name)) return true;
  }

  if (hasValidAssignment) return false;

  return state.defaultRates.some(row => {
    if (row.usage !== usage || row.account !== account || row.category !== 'vas') return false;
    if (!isTrackingTariffName(row.tariffName)) return false;
    const item = state.data[usage][account].vas.find(
      candidate => normalizeTariffName(candidate.name) === normalizeTariffName(row.tariffName),
    );
    return Boolean(item?.active);
  });
}

async function fetchRate(url: string): Promise<number | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    const body = (await response.json()) as { rates?: Record<string, number> };
    const rate = body?.rates?.COP;
    return typeof rate === 'number' && rate > 0 ? rate : null;
  } catch {
    return null;
  }
}

export interface TrmFetchResult {
  rate: number;
  source: TrmSource;
  fetchedAt: string;
}

/** Obtiene la TRM COP/USD con endpoint principal y de respaldo. */
export async function fetchTrm(): Promise<TrmFetchResult | null> {
  let rate = await fetchRate(TRM_ENDPOINT);
  if (rate === null) rate = await fetchRate(TRM_FALLBACK_ENDPOINT);
  if (rate === null) return null;
  return {
    rate: Math.round(rate * 100) / 100,
    source: 'auto',
    fetchedAt: new Date().toISOString(),
  };
}

export function buildExportSnapshot(params: {
  currency: CurrencyState;
  usage: UsageType;
  account: AccountType;
  projections: ProjectionMap;
  checked: Iterable<CheckedKey>;
  users: RateUser[];
  assignments: AssignmentMap;
  defaultRates: DefaultRate[];
  data: RateManagementData;
}): ExportSnapshot {
  return {
    exportedAt: new Date().toISOString(),
    currency: {
      code: params.currency.currency,
      trm: params.currency.trm,
      trmSource: params.currency.trmSource,
      trmLastUpdate: params.currency.trmLastUpdate,
      name: CURRENCY_CONFIG[params.currency.currency].name,
    },
    currentView: { usage: params.usage, account: params.account },
    projections: params.projections,
    checked: Array.from(params.checked),
    users: params.users,
    assignments: params.assignments,
    defaultRates: params.defaultRates,
    data: params.data,
  };
}

export function downloadJson(fileName: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
