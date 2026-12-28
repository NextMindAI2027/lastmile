import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  clearSession,
  getMyProfile,
  getMyProfilePhoto,
  getMyRates,
  getMyVehicles,
  getSession,
  getVisibleShipments,
  logout,
  updateMyProfile,
  updateMyVehicle,
  type AuthSession,
  type CarrierVehicleCrewMember,
  type CarrierVehicleDetails,
  type CarrierVehicleInput,
  type CarrierVehicleType,
  type UserProfile,
  type UserRateItem,
  type UserRatesResponse,
  type UserRole,
  type VisibleShipment,
} from '../../../services/auth';
import { getCities, type City } from '../../../services/locations';
import AddressModal from '../../address/components/AddressModal';
import AddressStandardWarning from '../../address/components/AddressStandardWarning';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import '../../address/components/address-field.css';
import { COLOMBIA_DEPARTMENTS } from '../../address/data/colombia';
import {
  findDepartmentForCity,
  formatStoredAddressValue,
  normalizeCityName,
  parseAddressValue,
  resolveCityForLocation,
  validateAddress,
  type AddressValue,
} from '../../address/models/address.model';
import { PHONE_VALIDATION_MESSAGE, isValidPhone, sanitizePhoneInput } from '../../../utils/phone';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CHARGE_TYPE_LABELS,
  type CategoryKey,
  type CurrencyCode,
} from '../../ratemanagement/models/ratemanagement.model';
import {
  formatCurrencyValue,
  toDisplayValue,
} from '../../ratemanagement/services/ratemanagement.service';
import Fas from '../../fas/Fas';
import Process from '../../process/Process';
import Terms from '../../registro/components/Terms';
import Support from '../../support/Support';
import MainNavigationToast, { useToast } from '../components/Toast';
import NotificationPreferencesPanel from '../../notificaciones/components/NotificationPreferencesPanel';
import SettingsMarkup from './SettingsMarkup';
import './settings-view.css';


type HistoryShipment = {
  shipmentId: string;
  id: string;
  zone: string;
  date: string;
  time24: string;
  dateLabel: string;
  status: 'delivered' | 'closed';
  statusLabel: string;
};

const roleLabels: Record<UserRole, string> = {
  remitente: 'Remitente',
  transportista: 'Transportador',
  receptor: 'Receptor',
  administrador: 'Administrador',
};

const vehicleTypeLabels: Record<CarrierVehicleType, string> = {
  camioneta: 'Camioneta',
  camion: 'Camión',
  tractomula: 'Tractomula',
  furgon: 'Furgón',
  moto: 'Moto',
  van: 'Van',
  otro: 'Otro',
};

function formatVehicleCapacity(value: string | number): string {
  const capacity = Number(value);
  return Number.isFinite(capacity)
    ? `${capacity.toLocaleString('es-CO')} kg`
    : `${value} kg`;
}

type AppTheme = 'dark' | 'light';

function getStoredTheme(): AppTheme {
  return window.localStorage.getItem('app-theme') === 'light' ? 'light' : 'dark';
}

function applyTheme(theme: AppTheme) {
  document.documentElement.dataset.theme = theme;
  window.localStorage.setItem('app-theme', theme);
}

type SettingsModalShellProps = {
  open: boolean;
  id: string;
  labelledBy: string;
  tone?: 'default' | 'danger';
  className?: string;
  onClose: () => void;
  children: ReactNode;
};

function SettingsModalShell({ open, id, labelledBy, tone = 'default', className = '', onClose, children }: SettingsModalShellProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      id={id}
      className="settings-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`settings-modal${tone === 'danger' ? ' settings-modal-danger' : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

type ThemeModalProps = {
  open: boolean;
  theme: AppTheme;
  onClose: () => void;
  onSelect: (theme: AppTheme) => void;
};

function ThemeModal({ open, theme, onClose, onSelect }: ThemeModalProps) {
  return (
    <SettingsModalShell open={open} id="themeModal" labelledBy="settingsThemeTitle" onClose={onClose}>
      <div className="settings-modal-ic" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      </div>
      <h3 id="settingsThemeTitle">Tema de la aplicación</h3>
      <p>Elige el aspecto que prefieres para BlockShip.</p>
      <div className="settings-modal-actions">
        <button
          type="button"
          id="themeDarkBtn"
          className={`settings-modal-btn${theme === 'dark' ? ' primary' : ''}`}
          aria-pressed={theme === 'dark'}
          onClick={() => onSelect('dark')}
        >
          Oscuro
        </button>
        <button
          type="button"
          id="themeLightBtn"
          className={`settings-modal-btn${theme === 'light' ? ' primary' : ''}`}
          aria-pressed={theme === 'light'}
          onClick={() => onSelect('light')}
        >
          Claro
        </button>
        <button type="button" id="cancelThemeBtn" className="settings-modal-btn" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </SettingsModalShell>
  );
}

type LogoutModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

function LogoutModal({ open, onClose, onConfirm }: LogoutModalProps) {
  return (
    <SettingsModalShell open={open} id="logoutModal" labelledBy="settingsLogoutTitle" tone="danger" onClose={onClose}>
      <div className="settings-modal-ic" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="m16 17 5-5-5-5M21 12H9" />
        </svg>
      </div>
      <h3 id="settingsLogoutTitle">Cerrar sesión</h3>
      <p>¿Seguro que quieres cerrar sesión? Tendrás que iniciar sesión de nuevo.</p>
      <div className="settings-modal-actions">
        <button type="button" id="confirmLogout" className="settings-modal-btn danger" onClick={onConfirm}>
          Cerrar sesión
        </button>
        <button type="button" id="cancelLogout" className="settings-modal-btn" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </SettingsModalShell>
  );
}

type AccountRateEntry = {
  category: CategoryKey;
  item: UserRateItem;
};

function formatAccountRateValue(item: UserRateItem, currency: CurrencyCode, trm: number): string {
  if (item.type === 'porcentaje') return `${item.value}%`;
  const displayValue = toDisplayValue(item.value, currency, trm);
  return `${formatCurrencyValue(displayValue, currency)} ${CHARGE_TYPE_LABELS[item.type] ?? ''}`.trim();
}

function formatVasRateCondition(item: UserRateItem, currency: CurrencyCode, trm: number): string {
  const rateValue = formatAccountRateValue(item, currency, trm);
  if (item.free_limit > 0) {
    const usesLabel = item.free_limit === 1 ? 'uso' : 'usos';
    return `No cobrado hasta ${item.free_limit} ${usesLabel} sin costo · Luego ${rateValue}`;
  }
  return `Se cobra desde el primer uso · ${rateValue}`;
}

function AccountRatesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rates, setRates] = useState<UserRatesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    const session = getSession();
    if (!session) {
      setRates(null);
      setLoading(false);
      setError('No hay una sesión activa para consultar tus tarifas.');
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getMyRates(session)
      .then(result => {
        if (cancelled) return;
        setRates(result);
      })
      .catch(cause => {
        if (cancelled) return;
        setRates(null);
        setError(cause instanceof Error ? cause.message : 'No fue posible cargar tus tarifas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, attempt]);

  const user = getSession()?.user ?? null;
  const usage = rates?.usage ?? (user?.usage_type === 'empresarial' ? 'empresarial' : 'personal');
  const account = rates?.account ?? (
    String(user?.account_type ?? '').toLowerCase() === 'premium'
    || (!user?.account_type && user?.account_type_id === 2)
      ? 'premium'
      : 'freemium'
  );
  const grouped = useMemo(() => {
    const map = new Map<CategoryKey, AccountRateEntry[]>();
    (rates?.items ?? []).forEach(item => {
      if (!CATEGORY_ORDER.includes(item.category)) return;
      const entries = map.get(item.category) ?? [];
      entries.push({ category: item.category, item });
      map.set(item.category, entries);
    });
    return map;
  }, [rates]);
  const usingDefaults = Boolean(rates?.items.length)
    && rates!.items.every(item => item.source === 'default');

  return (
    <SettingsModalShell
      open={open}
      id="accountRatesModal"
      labelledBy="settingsAccountRatesTitle"
      className="settings-modal-rates"
      onClose={onClose}
    >
      <div className="settings-rates-head">
        <div className="settings-rates-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2v20" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        </div>
        <div className="settings-rates-copy">
          <h3 id="settingsAccountRatesTitle">Tarifas</h3>
          <p>Tarifas asignadas a tu cuenta según tu tipo de uso y clase de cuenta.</p>
        </div>
        <button
          type="button"
          className="settings-modal-x-close"
          id="accountRatesCloseBtn"
          aria-label="Cerrar tarifas"
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="settings-rates-context">
        <span className="settings-rates-chip">{usage === 'empresarial' ? 'Uso Empresarial' : 'Uso Personal'}</span>
        <span className={`settings-rates-chip account-${account}`}>
          {account === 'premium' ? 'Cuenta Premium' : 'Cuenta Freemium'}
        </span>
        {rates && <span className="settings-rates-chip">{rates.currency}</span>}
      </div>

      {loading ? (
        <div className="settings-rates-empty">Cargando tarifas...</div>
      ) : error ? (
        <div className="settings-rates-empty">
          <span>{error}</span>
          <button
            type="button"
            className="settings-modal-btn"
            onClick={() => setAttempt(current => current + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : !user ? (
        <div className="settings-rates-empty">No hay una sesión activa para consultar tus tarifas.</div>
      ) : account === 'freemium' ? (
        <div className="settings-rates-empty">
          Las cuentas Freemium no tienen tarifas asignadas ni cobros.
        </div>
      ) : !rates ? (
        <div className="settings-rates-empty">No hay información de tarifas disponible.</div>
      ) : grouped.size === 0 ? (
        <div className="settings-rates-empty">
          {rates.configured
            ? 'No tienes tarifas asignadas por ahora. El administrador puede asignarte tarifas desde el panel.'
            : 'Aún no hay tarifas configuradas para tu cuenta.'}
        </div>
      ) : (
        <>
          <p className="settings-rates-source">
            {usingDefaults
              ? 'Tarifas por defecto configuradas para tu tipo de uso y clase de cuenta.'
              : 'Tarifas asignadas directamente a tu cuenta.'}
          </p>
          <div className="settings-rates-list">
            {CATEGORY_ORDER.filter(category => grouped.has(category)).map(category => (
              <section key={category} className="settings-rates-group">
                <h4>
                  <span>{CATEGORY_META[category].icon}</span>
                  {CATEGORY_META[category].label}
                </h4>
                {category === 'vas' && (
                  <p className="settings-rates-note">
                    Los valores agregados se cobran cuando se superan los valores sin costo por defecto.
                  </p>
                )}
                {(grouped.get(category) ?? []).map(({ item }) => {
                  const vasFree = category === 'vas' && item.free_limit > 0;
                  const rateValue = formatAccountRateValue(item, rates.currency, rates.trm);
                  return (
                    <div key={`${category}-${item.id}`} className="settings-rate-row">
                      <div className="settings-rate-copy">
                        <strong>{item.name}</strong>
                        <small>{item.desc || 'Sin descripción'}</small>
                        {category === 'vas' && (
                          <small className="settings-rate-condition">
                            {formatVasRateCondition(item, rates.currency, rates.trm)}
                          </small>
                        )}
                      </div>
                      <div className="settings-rate-meta">
                        <b>{vasFree ? formatCurrencyValue(0, rates.currency) : rateValue}</b>
                        <span className={item.source}>
                          {item.source === 'default' ? 'Por defecto' : 'Asignada'}
                        </span>
                        {!item.active && <em>Inactiva</em>}
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        </>
      )}

      <div className="settings-modal-actions settings-rates-actions">
        <button type="button" className="settings-modal-btn primary" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </SettingsModalShell>
  );
}

function vehicleCrewMeta(member: CarrierVehicleDetails['driver']): string {
  if (!member) return '';
  return [member.license ? `Lic. ${member.license}` : '', member.phone].filter(Boolean).join(' · ');
}

type VehicleCrewKind = 'driver' | 'helper';
type VehicleCrewDraft = {
  name: string;
  document: string;
  phone: string;
  license: string;
};

const EMPTY_VEHICLE_CREW_DRAFT: VehicleCrewDraft = {
  name: '',
  document: '',
  phone: '',
  license: '',
};

function VehiclesModal({
  open,
  onClose,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  onNotify?: (message: string, type: 'success' | 'error' | 'info') => void;
}) {
  const [vehicles, setVehicles] = useState<CarrierVehicleDetails[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [crewEditor, setCrewEditor] = useState<{ vehicleId: string; kind: VehicleCrewKind } | null>(null);
  const [crewDraft, setCrewDraft] = useState<VehicleCrewDraft>(EMPTY_VEHICLE_CREW_DRAFT);
  const [crewError, setCrewError] = useState<string | null>(null);
  const [crewSaving, setCrewSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const session = getSession();
    if (!session) {
      setVehicles(null);
      setLoading(false);
      setError('No hay una sesión activa para consultar tus vehículos.');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getMyVehicles(session)
      .then(data => {
        if (cancelled) return;
        setVehicles(Array.isArray(data) ? data : []);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setVehicles(null);
        setError(
          reason instanceof Error
            ? reason.message
            : 'No fue posible cargar los vehículos de tu cuenta.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, attempt]);

  useEffect(() => {
    if (open) return;
    setCrewEditor(null);
    setCrewDraft(EMPTY_VEHICLE_CREW_DRAFT);
    setCrewError(null);
    setCrewSaving(false);
  }, [open]);

  const targetVehicle = crewEditor && vehicles
    ? vehicles.find(vehicle => vehicle.id === crewEditor.vehicleId) ?? null
    : null;
  const editingCrewMember = crewEditor && targetVehicle
    ? (crewEditor.kind === 'driver' ? targetVehicle.driver : targetVehicle.helper)
    : null;
  const crewKindLabel = crewEditor?.kind === 'driver' ? 'conductor' : 'ayudante';

  const openCrewEditor = (vehicle: CarrierVehicleDetails, kind: VehicleCrewKind) => {
    const member = kind === 'driver' ? vehicle.driver : vehicle.helper;
    setCrewDraft({
      name: member?.name ?? '',
      document: member?.document ?? '',
      phone: sanitizePhoneInput(member?.phone ?? ''),
      license: member?.license ?? '',
    });
    setCrewError(null);
    setCrewSaving(false);
    setCrewEditor({ vehicleId: vehicle.id, kind });
  };

  const closeCrewEditor = () => {
    if (crewSaving) return;
    setCrewEditor(null);
    setCrewError(null);
  };

  const saveCrew = async () => {
    if (!crewEditor || !targetVehicle) return;
    const session = getSession();
    if (!session) {
      setCrewError('No hay una sesión activa para guardar los datos.');
      return;
    }
    const name = crewDraft.name.trim();
    const document = crewDraft.document.trim();
    const phone = crewDraft.phone.trim();
    const license = crewDraft.license.trim();
    if (name.length < 2) {
      setCrewError('Ingresa el nombre completo.');
      return;
    }
    if (document.length < 3) {
      setCrewError('Ingresa un documento válido.');
      return;
    }
    if (!phone) {
      setCrewError('Ingresa el teléfono.');
      return;
    }
    if (!isValidPhone(phone)) {
      setCrewError(PHONE_VALIDATION_MESSAGE);
      return;
    }
    if (crewEditor.kind === 'driver' && license.length < 3) {
      setCrewError('La licencia del conductor es obligatoria.');
      return;
    }

    const member: CarrierVehicleCrewMember = {
      name,
      document,
      phone,
      license: license || null,
    };
    const payload: CarrierVehicleInput = {
      vehicle_type: targetVehicle.vehicle_type,
      plate: targetVehicle.plate,
      capacity_kg: Number(targetVehicle.capacity_kg),
      model: targetVehicle.model,
      driver: crewEditor.kind === 'driver' ? member : targetVehicle.driver,
      helper: crewEditor.kind === 'helper' ? member : targetVehicle.helper,
    };

    setCrewSaving(true);
    setCrewError(null);
    try {
      const updated = await updateMyVehicle(session, targetVehicle.id, payload);
      setVehicles(current => (
        current
          ? current.map(vehicle => vehicle.id === updated.id ? updated : vehicle)
          : current
      ));
      setCrewEditor(null);
      onNotify?.(
        `${crewEditor.kind === 'driver' ? 'Conductor' : 'Ayudante'} ${editingCrewMember ? 'actualizado' : 'creado'} correctamente`,
        'success',
      );
    } catch (cause) {
      setCrewError(
        cause instanceof Error
          ? cause.message
          : 'No fue posible guardar los datos del integrante.',
      );
    } finally {
      setCrewSaving(false);
    }
  };

  return (
    <SettingsModalShell
      open={open}
      id="vehiclesModal"
      labelledBy="settingsVehiclesTitle"
      className="settings-modal-vehicles"
      onClose={onClose}
    >
      <div className="settings-vehicles-head">
        <div className="settings-vehicles-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1" y="3" width="15" height="13" rx="2" />
            <path d="M16 8h4l3 3v5h-7" />
            <circle cx="5.5" cy="18.5" r="2.5" />
            <circle cx="18.5" cy="18.5" r="2.5" />
          </svg>
        </div>
        <div>
          <h3 id="settingsVehiclesTitle">
            {crewEditor
              ? `${editingCrewMember ? 'Editar' : 'Crear'} ${crewKindLabel}`
              : 'Vehículos'}
          </h3>
          <p>
            {crewEditor && targetVehicle
              ? `${editingCrewMember ? 'Actualiza' : 'Completa'} los datos del ${crewKindLabel} para el vehículo ${targetVehicle.plate}.`
              : 'Vehículos asociados a tu perfil de transportador.'}
          </p>
        </div>
      </div>

      {crewEditor && targetVehicle ? (
        <form
          className="settings-crew-form"
          noValidate
          onSubmit={event => {
            event.preventDefault();
            void saveCrew();
          }}
        >
          <div className="settings-crew-vehicle">
            <span>Vehículo</span>
            <strong>{targetVehicle.plate}</strong>
          </div>
          <div className="settings-crew-grid">
            <label className="settings-crew-field settings-crew-field-wide">
              <span>Nombre completo *</span>
              <input
                id="settingsCrewName"
                type="text"
                value={crewDraft.name}
                onChange={event => setCrewDraft(current => ({ ...current, name: event.target.value }))}
                placeholder="Nombre completo"
                maxLength={180}
                autoFocus
                required
              />
            </label>
            <label className="settings-crew-field">
              <span>Documento *</span>
              <input
                id="settingsCrewDocument"
                type="text"
                value={crewDraft.document}
                onChange={event => setCrewDraft(current => ({ ...current, document: event.target.value }))}
                placeholder="Número de documento"
                maxLength={40}
                required
              />
            </label>
            <label className="settings-crew-field">
              <span>Teléfono *</span>
              <input
                id="settingsCrewPhone"
                type="tel"
                inputMode="numeric"
                value={crewDraft.phone}
                onChange={event => setCrewDraft(current => ({
                  ...current,
                  phone: sanitizePhoneInput(event.target.value),
                }))}
                placeholder="3001234567"
                maxLength={10}
                required
              />
            </label>
            <label className="settings-crew-field settings-crew-field-wide">
              <span>Licencia {crewEditor.kind === 'driver' ? '*' : '(opcional)'}</span>
              <input
                id="settingsCrewLicense"
                type="text"
                value={crewDraft.license}
                onChange={event => setCrewDraft(current => ({ ...current, license: event.target.value }))}
                placeholder={crewEditor.kind === 'driver' ? 'Número de licencia' : 'Si aplica'}
                maxLength={40}
                required={crewEditor.kind === 'driver'}
              />
            </label>
          </div>
          {crewError && <p className="settings-crew-error" role="alert">{crewError}</p>}
          <div className="settings-modal-actions settings-vehicles-actions">
            <button
              id="settingsCrewCancel"
              type="button"
              className="settings-modal-btn"
              onClick={closeCrewEditor}
              disabled={crewSaving}
            >
              Cancelar
            </button>
            <button
              id="settingsCrewSave"
              type="submit"
              className="settings-modal-btn primary"
              disabled={crewSaving}
            >
              {crewSaving ? 'Guardando…' : `Guardar ${crewKindLabel}`}
            </button>
          </div>
        </form>
      ) : (
        <>
          {loading ? (
            <div className="settings-vehicles-empty">Cargando vehículos...</div>
          ) : error ? (
            <div className="settings-vehicles-empty settings-vehicles-error" role="alert">
              {error}
            </div>
          ) : !vehicles || vehicles.length === 0 ? (
            <div className="settings-vehicles-empty">
              Aún no tienes vehículos asociados a tu cuenta.
            </div>
          ) : (
            <>
              <p className="settings-vehicles-count">
                {vehicles.length === 1
                  ? '1 vehículo registrado'
                  : `${vehicles.length} vehículos registrados`}
              </p>
              <div className="settings-vehicles-list">
                {vehicles.map(vehicle => (
                  <article className="settings-vehicle-card" key={vehicle.id}>
                    <div className="settings-vehicle-top">
                      <span className="settings-vehicle-plate">{vehicle.plate}</span>
                      <span className="settings-vehicle-type">
                        {vehicleTypeLabels[vehicle.vehicle_type] ?? vehicle.vehicle_type}
                      </span>
                    </div>
                    <div className="settings-vehicle-meta">
                      <span>Capacidad <strong>{formatVehicleCapacity(vehicle.capacity_kg)}</strong></span>
                      <span>Modelo <strong>{vehicle.model}</strong></span>
                    </div>
                    <div className="settings-vehicle-crew">
                      <div className={`settings-vehicle-crew-item${vehicle.driver ? '' : ' is-empty'}`}>
                        <span>Conductor</span>
                        <strong>{vehicle.driver?.name || 'Sin asignar'}</strong>
                        {vehicle.driver && vehicleCrewMeta(vehicle.driver) && (
                          <small>{vehicleCrewMeta(vehicle.driver)}</small>
                        )}
                      </div>
                      <div className={`settings-vehicle-crew-item${vehicle.helper ? '' : ' is-empty'}`}>
                        <span>Ayudante</span>
                        <strong>{vehicle.helper?.name || 'Sin asignar'}</strong>
                        {vehicle.helper && vehicleCrewMeta(vehicle.helper) && (
                          <small>{vehicleCrewMeta(vehicle.helper)}</small>
                        )}
                      </div>
                    </div>
                    <div className="settings-vehicle-crew-actions">
                      <button
                        type="button"
                        className="settings-vehicle-crew-create"
                        onClick={() => openCrewEditor(vehicle, 'driver')}
                      >
                        {vehicle.driver ? 'Editar conductor' : 'Crear conductor'}
                      </button>
                      <button
                        type="button"
                        className="settings-vehicle-crew-create"
                        onClick={() => openCrewEditor(vehicle, 'helper')}
                      >
                        {vehicle.helper ? 'Editar ayudante' : 'Crear ayudante'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <div className="settings-modal-actions settings-vehicles-actions">
            {error && !loading && (
              <button
                type="button"
                className="settings-modal-btn"
                onClick={() => setAttempt(current => current + 1)}
              >
                Reintentar
              </button>
            )}
            <button type="button" className="settings-modal-btn primary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </>
      )}
    </SettingsModalShell>
  );
}

type ProfileEditModalProps = {
  open: boolean;
  profile: UserProfile | null;
  photoUrl: string | null;
  cities: City[];
  onClose: () => void;
  onSaved: () => Promise<void>;
};

type ProfileFieldErrors = Partial<Record<'name' | 'phone' | 'address' | 'cityId' | 'department', string>>;

const PROFILE_FIELD_IDS = {
  name: 'settingsProfileNameInput',
  phone: 'settingsProfilePhoneInput',
  address: 'settingsProfileAddressInput',
  cityId: 'settingsProfileCityInput',
  department: 'settingsProfileDepartmentInput',
} as const;

function ProfileEditModal({ open, profile, photoUrl, cities, onClose, onSaved }: ProfileEditModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [address, setAddress] = useState('');
  const [cityId, setCityId] = useState('');
  const [department, setDepartment] = useState('');
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressWarningOpen, setAddressWarningOpen] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    const parsed = parseAddressValue(profile.address);
    const profileCity = cities.find(city => city.id === profile.city_id);
    setName(profile.name);
    setPhone(sanitizePhoneInput(profile.phone || ''));
    setCompany(profile.company || '');
    setAddress(parsed?.direccion || profile.address || '');
    setCityId(profile.city_id || '');
    setDepartment(
      parsed?.departamento
      || findDepartmentForCity(profileCity?.name || profile.city)
      || '',
    );
    setPhotoDraft(null);
    setError(null);
    setFieldErrors({});
    setAddressModalOpen(false);
    setAddressWarningOpen(false);
  }, [open, profile, cities]);

  const selectedCity = cities.find(city => city.id === cityId) ?? null;
  const addressInitialDepartment = department
    || findDepartmentForCity(selectedCity?.name || profile?.city)
    || 'Cundinamarca';
  const addressInitialCity = resolveCityForLocation(
    selectedCity?.name || profile?.city || 'Bogotá',
  );

  const addressNeedsStandard = () => (
    Boolean(address.trim()) && !validateAddress(address).isValid
  );

  const handleAddressValidated = (value: AddressValue) => {
    const matchedCity = cities.find(
      city => normalizeCityName(city.name) === normalizeCityName(value.ciudad),
    );
    setAddress(value.direccion);
    setDepartment(value.departamento);
    if (matchedCity) setCityId(matchedCity.id);
    setAddressModalOpen(false);
  };

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('La fotografía debe ser una imagen PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('La fotografía supera el límite de 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setPhotoDraft(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => setError('No fue posible leer la fotografía seleccionada.');
    reader.readAsDataURL(file);
  };

  const clearFieldError = (field: keyof ProfileFieldErrors) => {
    setFieldErrors(current => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (error) setError(null);
  };

  const validateForm = () => {
    const next: ProfileFieldErrors = {};
    const nameValue = name.trim();
    const phoneValue = phone.trim();
    const addressValue = address.trim();

    if (nameValue.length < 2) {
      next.name = 'Ingresa tu nombre completo (mínimo 2 caracteres).';
    }
    if (phoneValue && !isValidPhone(phoneValue)) {
      next.phone = PHONE_VALIDATION_MESSAGE;
    }
    if (!addressValue) {
      next.address = 'La dirección es obligatoria.';
    } else if (addressValue.length < 5) {
      next.address = 'La dirección debe tener al menos 5 caracteres.';
    }
    if (!cityId) {
      next.cityId = 'Selecciona una ciudad.';
    }
    if (!department) {
      next.department = 'Selecciona un departamento.';
    }

    return { next, nameValue, phoneValue, addressValue };
  };

  const fieldClass = (field: keyof ProfileFieldErrors) => (
    `settings-profile-field${fieldErrors[field] ? ' has-error' : ''}`
  );

  const fieldError = (field: keyof ProfileFieldErrors) => (
    fieldErrors[field] ? (
      <span
        className="settings-profile-field-error"
        id={`${PROFILE_FIELD_IDS[field]}Error`}
        role="alert"
      >
        {fieldErrors[field]}
      </span>
    ) : null
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    const session = getSession();
    if (!session) {
      setError('No hay una sesión activa.');
      return;
    }

    const { next, nameValue, phoneValue, addressValue } = validateForm();
    if (Object.keys(next).length > 0) {
      setFieldErrors(next);
      setError('Revisa los campos marcados.');
      return;
    }

    if (addressNeedsStandard()) {
      setFieldErrors({});
      setError(null);
      setAddressWarningOpen(true);
      return;
    }

    const normalizedAddress = validateAddress(addressValue).normalized;
    const cityName = selectedCity?.name || profile.city || '';
    if (!normalizedAddress || !cityName) {
      setError('Completa la dirección con ciudad y departamento.');
      return;
    }
    const storedAddress = formatStoredAddressValue({
      direccion: normalizedAddress,
      ciudad: cityName,
      departamento: department,
    });

    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await updateMyProfile(session, {
        name: nameValue,
        phone: phoneValue,
        company: company.trim(),
        address: storedAddress,
        city_id: cityId,
        ...(photoDraft ? { photo_data_url: photoDraft } : {}),
      });
      await onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No fue posible actualizar la información.');
    } finally {
      setSaving(false);
    }
  };

  const preview = photoDraft || photoUrl;
  const cityOptions = cities.some(city => city.id === cityId) || !cityId
    ? cities
    : [{ id: cityId, name: profile?.city || cityId, country_code: 'CO' }, ...cities];

  return (
    <SettingsModalShell
      open={open}
      id="profileEditModal"
      labelledBy="settingsProfileEditTitle"
      className="settings-modal-profile"
      onClose={onClose}
    >
      <div className="settings-profile-head">
        <div>
          <h3 id="settingsProfileEditTitle">Editar información</h3>
          <p>Actualiza tus datos personales. El correo electrónico no es modificable.</p>
        </div>
        <div className="settings-profile-photo">
          {preview ? <img src={preview} alt="Fotografía del usuario" /> : <span>Sin foto</span>}
          <label className="settings-photo-action">
            {preview ? 'Cambiar foto' : 'Agregar foto'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoChange} />
          </label>
        </div>
      </div>

      <form className="settings-profile-form" onSubmit={handleSubmit} noValidate>
        <label className="settings-profile-field">
          <span>Correo electrónico</span>
          <input type="email" value={profile?.email ?? ''} readOnly disabled autoComplete="email" />
        </label>
        <label className={fieldClass('name')}>
          <span>Nombre completo</span>
          <input
            id={PROFILE_FIELD_IDS.name}
            type="text"
            value={name}
            onChange={event => {
              setName(event.target.value);
              clearFieldError('name');
            }}
            autoComplete="name"
            required
            minLength={2}
            maxLength={160}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? `${PROFILE_FIELD_IDS.name}Error` : undefined}
          />
          {fieldError('name')}
        </label>
        <label className={fieldClass('phone')}>
          <span>Teléfono</span>
          <input
            id={PROFILE_FIELD_IDS.phone}
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={phone}
            onChange={event => {
              setPhone(sanitizePhoneInput(event.target.value));
              clearFieldError('phone');
            }}
            autoComplete="tel-national"
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? `${PROFILE_FIELD_IDS.phone}Error` : undefined}
          />
          {fieldError('phone')}
        </label>
        <label className="settings-profile-field">
          <span>Empresa</span>
          <input
            type="text"
            value={company}
            onChange={event => setCompany(event.target.value)}
            autoComplete="organization"
            maxLength={160}
          />
        </label>
        <div className={`${fieldClass('address')} settings-profile-field-wide`}>
          <span>Dirección</span>
          <div className="address-field-row">
            <AddressAbbreviationInput
              id={PROFILE_FIELD_IDS.address}
              type="text"
              value={address}
              onChange={event => {
                setAddress(event.target.value);
                clearFieldError('address');
              }}
              onBlur={event => {
                const next = event.relatedTarget as HTMLElement | null;
                if (next?.classList.contains('address-validate-btn')) return;
                if (addressNeedsStandard()) setAddressWarningOpen(true);
              }}
              autoComplete="street-address"
              required
              maxLength={250}
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.address)}
              aria-describedby={fieldErrors.address ? `${PROFILE_FIELD_IDS.address}Error` : undefined}
            />
            <button
              type="button"
              className="address-validate-btn"
              onClick={() => setAddressModalOpen(true)}
            >
              Validar
            </button>
          </div>
          {fieldError('address')}
        </div>
        <label className={fieldClass('cityId')}>
          <span>Ciudad</span>
          <select
            id={PROFILE_FIELD_IDS.cityId}
            value={cityId}
            onChange={event => {
              const nextCityId = event.target.value;
              const nextCity = cities.find(city => city.id === nextCityId);
              setCityId(nextCityId);
              if (nextCity) {
                setDepartment(findDepartmentForCity(nextCity.name) || department);
              }
              clearFieldError('cityId');
            }}
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.cityId)}
            aria-describedby={fieldErrors.cityId ? `${PROFILE_FIELD_IDS.cityId}Error` : undefined}
          >
            <option value="">Selecciona una ciudad</option>
            {cityOptions.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
          </select>
          {fieldError('cityId')}
        </label>
        <label className={fieldClass('department')}>
          <span>Departamento</span>
          <select
            id={PROFILE_FIELD_IDS.department}
            value={department}
            onChange={event => {
              setDepartment(event.target.value);
              clearFieldError('department');
            }}
            required
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.department)}
            aria-describedby={fieldErrors.department ? `${PROFILE_FIELD_IDS.department}Error` : undefined}
          >
            <option value="">Selecciona un departamento</option>
            {Object.keys(COLOMBIA_DEPARTMENTS)
              .sort((left, right) => left.localeCompare(right, 'es'))
              .map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          {fieldError('department')}
        </label>
        <label className="settings-profile-field">
          <span>País</span>
          <input
            type="text"
            value={profile?.country || 'Colombia'}
            readOnly
            disabled
            autoComplete="country-name"
          />
        </label>
        <div className="settings-profile-readonly">
          <span>{roleLabels[profile?.role ?? 'remitente']}</span>
          <span>{profile?.usage_type === 'empresarial' ? 'Uso Empresarial' : 'Uso Personal'}</span>
          <span>{profile?.account_type ?? 'Freemium'}</span>
        </div>

        {error && <p className="settings-profile-error" role="alert">{error}</p>}

        <div className="settings-profile-actions">
          <button type="button" className="settings-modal-btn" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="settings-modal-btn primary" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      <AddressStandardWarning
        open={addressWarningOpen}
        onClose={() => setAddressWarningOpen(false)}
        onCorrect={() => {
          setAddressWarningOpen(false);
          window.setTimeout(() => document.getElementById('settingsProfileAddressInput')?.focus(), 0);
        }}
        onValidate={() => {
          setAddressWarningOpen(false);
          setAddressModalOpen(true);
        }}
      />

      {addressModalOpen && (
        <AddressModal
          open
          targetLabel="residencia"
          initialValue={{
            departamento: addressInitialDepartment,
            ciudad: addressInitialCity,
            direccion: address,
          }}
          onClose={() => setAddressModalOpen(false)}
          onValidated={handleAddressValidated}
        />
      )}
    </SettingsModalShell>
  );
}

function timeToMinutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function time12ToMinutes(hour: string, minute: string, meridiem: string): number {
  const hour12 = Number(hour) % 12;
  return (meridiem === 'PM' ? hour12 + 12 : hour12) * 60 + Number(minute);
}

function formatTime12(hour: string, minute: string, meridiem: string): string {
  const paddedHour = String(hour).padStart(2, '0');
  const paddedMinute = String(minute).padStart(2, '0');
  return `${paddedHour}:${paddedMinute} ${meridiem === 'AM' ? 'a.m.' : 'p.m.'}`;
}

function formatFilterDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function buildDateFilterLabel(dateFrom: string, dateTo: string, timeFrom: string, timeTo: string): string {
  const parts: string[] = [];
  if (dateFrom) parts.push(`Desde ${formatFilterDate(dateFrom)} ${timeFrom}`);
  if (dateTo) parts.push(`Hasta ${formatFilterDate(dateTo)} ${timeTo}`);
  return parts.length ? parts.join(' · ') : `Horario ${timeFrom} – ${timeTo}`;
}

// Iconos constantes: no interpolan datos del envío. Los campos dinámicos se
// asignan con textContent para evitar XSS almacenado.
const HISTORY_SHIPMENT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>';
const HISTORY_CHEVRON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>';

function createHistoryRow(shipment: HistoryShipment): HTMLElement {
  const row = document.createElement('div');
  row.className = 'shipment';

  const icon = document.createElement('div');
  icon.className = 'shipment-ic';
  icon.innerHTML = HISTORY_SHIPMENT_ICON;

  const info = document.createElement('div');
  info.className = 'shipment-info';

  const idButton = document.createElement('button');
  idButton.type = 'button';
  idButton.className = 'sid shipment-timeline-trigger';
  idButton.dataset.shipmentTimeline = shipment.shipmentId;
  idButton.textContent = shipment.id;

  const zone = document.createElement('div');
  zone.className = 'szone';
  zone.textContent = shipment.zone;

  const statusRow = document.createElement('div');
  const status = document.createElement('span');
  status.className = `status ${shipment.status}`;
  status.textContent = shipment.statusLabel;
  statusRow.append(status);

  const date = document.createElement('div');
  date.className = 'sdate';
  date.textContent = shipment.dateLabel;

  info.append(idButton, zone, statusRow, date);

  const chevron = document.createElement('div');
  chevron.className = 'chev';
  chevron.innerHTML = HISTORY_CHEVRON_ICON;

  row.append(icon, info, chevron);
  return row;
}

function renderHistoryMessage(list: HTMLElement, title: string | null, message: string): void {
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  if (title) {
    const heading = document.createElement('h4');
    heading.textContent = title;
    empty.append(heading);
  }
  const paragraph = document.createElement('p');
  paragraph.textContent = message;
  empty.append(paragraph);
  list.replaceChildren(empty);
}

function toHistoryShipment(shipment: VisibleShipment): HistoryShipment | null {
  const status = String(shipment.status || '').toUpperCase();
  if (status !== 'ENTREGADO' && status !== 'CERRADO') return null;
  const relevantDate = shipment.actual_delivery_at || shipment.created_at;
  const parsedDate = new Date(relevantDate);
  if (Number.isNaN(parsedDate.getTime())) return null;
  const pad = (value: number) => String(value).padStart(2, '0');
  const isoDate = `${parsedDate.getFullYear()}-${pad(parsedDate.getMonth() + 1)}-${pad(parsedDate.getDate())}`;
  const time24 = parsedDate.toTimeString().slice(0, 5);
  return {
    shipmentId: shipment.id,
    id: shipment.code || shipment.id,
    zone: `${shipment.origin} → ${shipment.destination}`,
    date: isoDate,
    time24,
    dateLabel: parsedDate.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }),
    status: status === 'ENTREGADO' ? 'delivered' : 'closed',
    statusLabel: status === 'ENTREGADO' ? 'Entregada' : 'Cerrada',
  };
}

export default function SettingsView() {
  const root = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { toast, showToast } = useToast();
  const [theme, setTheme] = useState<AppTheme>(getStoredTheme);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [accountRatesModalOpen, setAccountRatesModalOpen] = useState(false);
  const [vehiclesModalOpen, setVehiclesModalOpen] = useState(false);
  const [notificationSettingsOpen, setNotificationSettingsOpen] = useState(false);
  const [fasOpen, setFasOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileCities, setProfileCities] = useState<City[]>([]);
  const [infoAvatarMount, setInfoAvatarMount] = useState<HTMLElement | null>(null);
  const profileRef = useRef<UserProfile | null>(null);

  useEffect(() => {
    applyTheme(theme);
    const summary = root.current?.querySelector<HTMLElement>('#themeSummary');
    if (summary) summary.textContent = theme === 'light' ? 'Claro' : 'Oscuro';
  }, [theme]);

  useEffect(() => {
    const container = root.current;
    if (!container) return;

    const viewTitles: Record<string, string> = {
      perfil: 'Perfil',
      info: 'Mi información',
      historial: 'Historial de entregas',
      config: 'Configuración',
      ayuda: 'Ayuda',
    };
    const viewStack = ['perfil'];
    let currentTabFilter = 'delivered';
    let shipments: HistoryShipment[] = [];
    let activeShipmentIdFilter = '';
    let activeDateFilter: { dateFrom: string; dateTo: string; timeFromMin: number; timeToMin: number; timeFromStr: string; timeToStr: string; label: string } | null = null;
    const listeners: Array<() => void> = [];

    const query = <T extends Element>(selector: string) => container.querySelector<T>(selector);
    const queryAll = <T extends Element>(selector: string) => Array.from(container.querySelectorAll<T>(selector));

    // El HTML del historial trae los selectores de hora vacíos: su script
    // original no se ejecuta al montar el marcado desde React, así que aquí
    // se llenan con 01-12 horas, 00-59 minutos y el rango completo por defecto.
    const timeSelectOptions = {
      hour: Array.from({ length: 12 }, (_, index) => String(index + 1)),
      minute: Array.from({ length: 60 }, (_, index) => String(index)),
    };
    const timeDefaults: Record<string, string> = {
      hourFrom: '12', minFrom: '0', ampmFrom: 'AM',
      hourTo: '11', minTo: '59', ampmTo: 'PM',
    };
    const fillTimeSelect = (id: string, values: string[]) => {
      const select = query<HTMLSelectElement>(`#${id}`);
      if (!select || select.options.length > 0) return;
      select.append(...values.map(value => new Option(value.padStart(2, '0'), value)));
    };
    const resetTimeSelects = () => {
      Object.entries(timeDefaults).forEach(([id, value]) => {
        const select = query<HTMLSelectElement>(`#${id}`);
        if (select) select.value = value;
      });
    };
    const readTimeRange = () => {
      const read = (suffix: 'From' | 'To') => {
        const hour = query<HTMLSelectElement>(`#hour${suffix}`)?.value ?? '12';
        const minute = query<HTMLSelectElement>(`#min${suffix}`)?.value ?? '0';
        const meridiem = query<HTMLSelectElement>(`#ampm${suffix}`)?.value ?? 'AM';
        return { hour, minute, meridiem };
      };
      const from = read('From');
      const to = read('To');
      return {
        timeFromMin: time12ToMinutes(from.hour, from.minute, from.meridiem),
        timeToMin: time12ToMinutes(to.hour, to.minute, to.meridiem),
        timeFromStr: formatTime12(from.hour, from.minute, from.meridiem),
        timeToStr: formatTime12(to.hour, to.minute, to.meridiem),
      };
    };
    fillTimeSelect('hourFrom', timeSelectOptions.hour);
    fillTimeSelect('hourTo', timeSelectOptions.hour);
    fillTimeSelect('minFrom', timeSelectOptions.minute);
    fillTimeSelect('minTo', timeSelectOptions.minute);
    resetTimeSelects();

    const updateHeader = () => {
      const current = viewStack[viewStack.length - 1];
      const title = query<HTMLElement>('#headerTitle');
      const back = query<HTMLElement>('#backBtn');
      const header = query<HTMLElement>('#header');
      if (title) title.textContent = viewTitles[current] ?? 'Perfil';
      if (back) back.style.display = current === 'perfil' ? 'none' : 'grid';
      // En la vista principal ya existe el header global de mainNavigation;
      // se oculta la barra interna duplicada.
      if (header) header.style.display = current === 'perfil' ? 'none' : 'flex';
    };
    const showView = (viewId: string) => {
      queryAll<HTMLElement>('.view').forEach(view => view.classList.remove('active'));
      query<HTMLElement>(`#view-${viewId}`)?.classList.add('active');
      container.classList.toggle('history-wide', viewId === 'historial');
      if (viewStack[viewStack.length - 1] !== viewId) viewStack.push(viewId);
      updateHeader();
      container.scrollIntoView({ block: 'start' });
    };
    const goBack = () => {
      if (viewStack.length <= 1) return;
      viewStack.pop();
      queryAll<HTMLElement>('.view').forEach(view => view.classList.remove('active'));
      query<HTMLElement>(`#view-${viewStack[viewStack.length - 1]}`)?.classList.add('active');
      container.classList.toggle('history-wide', viewStack[viewStack.length - 1] === 'historial');
      updateHeader();
    };
    const renderShipments = () => {
      const list = query<HTMLElement>('#shipmentList');
      if (!list) return;
      const filtered = shipments.filter(shipment => {
        if (currentTabFilter === 'delivered' && shipment.status !== 'delivered') return false;
        if (currentTabFilter === 'closed' && shipment.status !== 'closed') return false;
        if (activeShipmentIdFilter && !shipment.shipmentId.toLowerCase().includes(activeShipmentIdFilter.toLowerCase()) && !shipment.id.toLowerCase().includes(activeShipmentIdFilter.toLowerCase())) return false;
        if (!activeDateFilter) return true;
        if (activeDateFilter.dateFrom && shipment.date < activeDateFilter.dateFrom) return false;
        if (activeDateFilter.dateTo && shipment.date > activeDateFilter.dateTo) return false;
        const minutes = timeToMinutes(shipment.time24);
        const { timeFromMin, timeToMin } = activeDateFilter;
        // Un rango que cruza la medianoche (p. ej. 22:00 → 02:00) se lee como
        // "desde las 22:00 o antes de las 02:00".
        return timeFromMin <= timeToMin
          ? minutes >= timeFromMin && minutes <= timeToMin
          : minutes >= timeFromMin || minutes <= timeToMin;
      });
      if (filtered.length) {
        list.replaceChildren(...filtered.map(createHistoryRow));
      } else {
        renderHistoryMessage(list, 'Sin resultados', 'No hay entregas que coincidan con los filtros aplicados.');
      }
    };
    const updateSummary = () => {
      const summary = query<HTMLElement>('#filterSummary');
      const text = query<HTMLElement>('#filterSummaryText');
      if (!summary || !text) return;
      summary.classList.toggle('show', Boolean(activeDateFilter || activeShipmentIdFilter));
      const labels = [];
      if (activeShipmentIdFilter) labels.push(`ID: ${activeShipmentIdFilter}`);
      if (activeDateFilter) labels.push(activeDateFilter.label);
      text.textContent = labels.join(' · ');
    };
    const resetFilter = () => {
      queryAll<HTMLInputElement>('input[type="date"]').forEach(input => { input.value = ''; });
      const shipmentIdInput = query<HTMLInputElement>('#shipmentIdFilter');
      if (shipmentIdInput) shipmentIdInput.value = '';
      resetTimeSelects();
      activeDateFilter = null;
      activeShipmentIdFilter = '';
      updateSummary();
      renderShipments();
      void loadHistory();
    };
    const loadHistory = async (dateFrom = '', dateTo = '', shipmentId = '') => {
      const session = getSession();
      if (!session) return;
      const list = query<HTMLElement>('#shipmentList');
      if (list) renderHistoryMessage(list, null, 'Cargando historial de entregas...');
      try {
        const [deliveredShipments, closedShipments] = await Promise.all([
          getVisibleShipments(session, 'ENTREGADO', dateFrom || undefined, dateTo || undefined, shipmentId || undefined, true),
          getVisibleShipments(session, 'CERRADO', dateFrom || undefined, dateTo || undefined, shipmentId || undefined, true),
        ]);
        shipments = [...deliveredShipments, ...closedShipments]
          .map(toHistoryShipment)
          .filter((shipment): shipment is HistoryShipment => shipment !== null)
          .sort((left, right) => `${right.date}T${right.time24}`.localeCompare(`${left.date}T${left.time24}`));
        renderShipments();
      } catch (error) {
        shipments = [];
        renderShipments();
        const message = error instanceof Error ? error.message : 'No fue posible cargar el historial';
        console.error(message);
        showToast(message, 'error');
      }
    };
    const addListener = (element: Element | null, event: string, handler: EventListener) => {
      if (!element) return;
      element.addEventListener(event, handler);
      listeners.push(() => element.removeEventListener(event, handler));
    };

    const session = getSession();
    if (session) {
      const role = roleLabels[session.user.role] ?? session.user.role;
      query<HTMLElement>('.profile-info h2')?.replaceChildren(document.createTextNode(session.user.name));
      query<HTMLElement>('.profile-info p')?.replaceChildren(document.createTextNode(role));
      query<HTMLElement>('.info-header h2')?.replaceChildren(document.createTextNode(session.user.name));
      query<HTMLElement>('.info-header .role')?.replaceChildren(document.createTextNode(role));
    }

    // El transportador consulta los vehículos registrados en su cuenta desde
    // el menú principal de preferencias, sin salir del perfil.
    let vehiclesMenuItem: HTMLElement | null = null;
    if (session?.user.role === 'transportista') {
      const menuList = query<HTMLElement>('#view-perfil .menu-list');
      if (menuList) {
        vehiclesMenuItem = document.createElement('div');
        vehiclesMenuItem.className = 'menu-item';
        vehiclesMenuItem.dataset.vehiclesAction = 'open';
        vehiclesMenuItem.innerHTML = `
          <div class="mi orange">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="1" y="3" width="15" height="13" rx="2"></rect>
              <path d="M16 8h4l3 3v5h-7"></path>
              <circle cx="5.5" cy="18.5" r="2.5"></circle>
              <circle cx="18.5" cy="18.5" r="2.5"></circle>
            </svg>
          </div>
          <div class="label">Vehículos</div>
          <div class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"></path></svg></div>`;
        const historyItem = menuList.querySelector<HTMLElement>('[data-goto="historial"]');
        menuList.insertBefore(vehiclesMenuItem, historyItem ?? null);
        addListener(vehiclesMenuItem, 'click', () => setVehiclesModalOpen(true));
      }
    }

    queryAll<HTMLElement>('[data-goto]').forEach(item => addListener(item, 'click', () => showView(item.dataset.goto ?? 'perfil')));
    addListener(query('#backBtn'), 'click', goBack);
    queryAll<HTMLElement>('.tab').forEach(tab => addListener(tab, 'click', () => {
      queryAll('.tab').forEach(item => item.classList.remove('active'));
      tab.classList.add('active');
      currentTabFilter = tab.dataset.filter ?? 'all';
      renderShipments();
    }));
    const shipmentList = query<HTMLElement>('#shipmentList');
    addListener(shipmentList, 'click', event => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-shipment-timeline]');
      const shipmentId = target?.dataset.shipmentTimeline;
      if (!shipmentId) return;
      window.dispatchEvent(new CustomEvent('open-shipment-timeline', {
        bubbles: true,
        detail: { shipmentId },
      }));
    });
    addListener(query('#shipmentIdFilter'), 'input', event => {
      activeShipmentIdFilter = (event.target as HTMLInputElement).value.trim();
      updateSummary();
      renderShipments();
    });
    addListener(query('#applyFilter'), 'click', () => {
      const dateFrom = query<HTMLInputElement>('#dateFrom')?.value ?? '';
      const dateTo = query<HTMLInputElement>('#dateTo')?.value ?? '';
      const shipmentId = query<HTMLInputElement>('#shipmentIdFilter')?.value.trim() ?? '';
      const { timeFromMin, timeToMin, timeFromStr, timeToStr } = readTimeRange();
      const fullDay = timeFromMin === 0 && timeToMin === 1439;
      if (!dateFrom && !dateTo && !shipmentId && fullDay) {
        showToast('Define al menos un criterio de filtro', 'error');
        return;
      }
      activeShipmentIdFilter = shipmentId;
      activeDateFilter = dateFrom || dateTo || !fullDay
        ? {
            dateFrom,
            dateTo,
            timeFromMin,
            timeToMin,
            timeFromStr,
            timeToStr,
            label: buildDateFilterLabel(dateFrom, dateTo, timeFromStr, timeToStr),
          }
        : null;
      updateSummary();
      void loadHistory(dateFrom, dateTo, shipmentId);
    });
    addListener(query('#clearFilter'), 'click', resetFilter);
    addListener(query('#clearSummary'), 'click', resetFilter);
    addListener(query('[data-theme-action="open"]'), 'click', event => {
      event.preventDefault();
      event.stopPropagation();
      setThemeModalOpen(true);
    });
    const notificationSettingsTrigger = query<HTMLElement>(
      '[data-notification-settings-action="open"]',
    );
    if (notificationSettingsTrigger) {
      const openNotificationSettings = () => setNotificationSettingsOpen(true);
      addListener(notificationSettingsTrigger, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        openNotificationSettings();
      });
      addListener(notificationSettingsTrigger, 'keydown', event => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'Enter' && key !== ' ') return;
        event.preventDefault();
        openNotificationSettings();
      });
    }
    queryAll<HTMLElement>('[data-account-rates-action="open"]').forEach(item => {
      addListener(item, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        setAccountRatesModalOpen(true);
      });
    });
    const fasTrigger = query<HTMLElement>('[data-fas-action="open"]');
    if (fasTrigger) {
      const openFas = () => setFasOpen(true);
      addListener(fasTrigger, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        openFas();
      });
      addListener(fasTrigger, 'keydown', event => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'Enter' && key !== ' ') return;
        event.preventDefault();
        openFas();
      });
    }
    const processTrigger = query<HTMLElement>('[data-process-action="open"]');
    if (processTrigger) {
      const openProcess = () => setProcessOpen(true);
      addListener(processTrigger, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        openProcess();
      });
      addListener(processTrigger, 'keydown', event => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'Enter' && key !== ' ') return;
        event.preventDefault();
        openProcess();
      });
    }
    const supportTrigger = query<HTMLElement>('[data-support-action="open"]');
    if (supportTrigger) {
      const openSupport = () => setSupportOpen(true);
      addListener(supportTrigger, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        openSupport();
      });
      addListener(supportTrigger, 'keydown', event => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'Enter' && key !== ' ') return;
        event.preventDefault();
        openSupport();
      });
    }
    const termsTrigger = query<HTMLElement>('[data-terms-action="open"]');
    if (termsTrigger) {
      const openTerms = () => setTermsOpen(true);
      addListener(termsTrigger, 'click', event => {
        event.preventDefault();
        event.stopPropagation();
        openTerms();
      });
      addListener(termsTrigger, 'keydown', event => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'Enter' && key !== ' ') return;
        event.preventDefault();
        openTerms();
      });
    }
    const openProfileEdit = () => {
      if (!profileRef.current) {
        showToast('Cargando tu información...', 'info');
        void loadProfile();
        return;
      }
      setProfileEditOpen(true);
    };
    queryAll<HTMLElement>('[data-profile-edit="open"]').forEach(item => addListener(item, 'click', openProfileEdit));
    addListener(query('#logoutBtn'), 'click', () => setLogoutModalOpen(true));

    renderShipments();
    void loadHistory();
    updateHeader();
    return () => {
      listeners.forEach(remove => remove());
      vehiclesMenuItem?.remove();
    };
  }, [navigate]);

  const closeThemeModal = useCallback(() => setThemeModalOpen(false), []);
  const closeLogoutModal = useCallback(() => setLogoutModalOpen(false), []);
  const closeAccountRatesModal = useCallback(() => setAccountRatesModalOpen(false), []);
  const closeVehiclesModal = useCallback(() => setVehiclesModalOpen(false), []);
  const closeNotificationSettings = useCallback(
    () => setNotificationSettingsOpen(false),
    [],
  );
  const closeFas = useCallback(() => setFasOpen(false), []);
  const closeProcess = useCallback(() => setProcessOpen(false), []);
  const closeTerms = useCallback(() => setTermsOpen(false), []);
  const closeSupport = useCallback(() => setSupportOpen(false), []);
  const closeProfileEditModal = useCallback(() => setProfileEditOpen(false), []);

  const loadProfile = useCallback(async () => {
    const session = getSession();
    if (!session) return;
    try {
      const data = await getMyProfile(session);
      setProfile(data);
      const photo = await getMyProfilePhoto(session).catch(() => null);
      setProfilePhotoUrl(previous => {
        if (previous) URL.revokeObjectURL(previous);
        return photo;
      });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'No fue posible cargar la información del usuario',
        'error',
      );
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => () => {
    if (profilePhotoUrl) URL.revokeObjectURL(profilePhotoUrl);
  }, [profilePhotoUrl]);

  useEffect(() => {
    setInfoAvatarMount(root.current?.querySelector<HTMLElement>('#infoAvatarMount') ?? null);
  }, []);

  useEffect(() => {
    if (!profile || !root.current) return;
    const view = root.current.querySelector<HTMLElement>('#view-info');
    if (!view) return;
    const setText = (selector: string, value: string) => {
      const element = view.querySelector<HTMLElement>(selector);
      if (element) element.textContent = value;
    };
    setText('.info-header h2', profile.name);
    setText(
      '.info-header .role',
      `${roleLabels[profile.role] ?? profile.role} · ${profile.usage_type === 'empresarial' ? 'Empresarial' : 'Personal'} · ${profile.account_type}`,
    );
    setText('#infoName', profile.name);
    setText('#infoEmail', profile.email);
    setText('#infoPhone', profile.phone || '—');
    setText('#infoCompany', profile.company || '—');
    setText('#infoAddress', profile.address || '—');
    setText('#infoCity', [profile.city, profile.country].filter(Boolean).join(', ') || '—');
    view.querySelector('.info-avatar')?.classList.toggle('has-photo', Boolean(profilePhotoUrl));
  }, [profile, profilePhotoUrl]);

  useEffect(() => {
    if (!profileEditOpen || profileCities.length > 0) return;
    void getCities('CO')
      .then(setProfileCities)
      .catch(() => showToast('No fue posible cargar las ciudades', 'error'));
  }, [profileEditOpen, profileCities.length]);

  const handleProfileSaved = useCallback(async () => {
    setProfileEditOpen(false);
    await loadProfile();
    showToast('Información actualizada', 'success');
  }, [loadProfile]);
  const selectTheme = useCallback((nextTheme: AppTheme) => {
    setTheme(nextTheme);
    setThemeModalOpen(false);
  }, []);
  const confirmLogout = useCallback(async () => {
    const session = getSession();
    if (session) await logout(session);
    clearSession();
    setLogoutModalOpen(false);
    navigate('/login', { replace: true });
  }, [navigate]);

  return (
    <div ref={root} className="view active settings-component settings-view">
      <SettingsMarkup />
      {infoAvatarMount && profilePhotoUrl &&
        createPortal(
          <img src={profilePhotoUrl} alt="Fotografía del usuario" />,
          infoAvatarMount,
        )}
      <ThemeModal open={themeModalOpen} theme={theme} onClose={closeThemeModal} onSelect={selectTheme} />
      <SettingsModalShell
        open={notificationSettingsOpen}
        id="notificationSettingsModal"
        labelledBy="settingsNotificationsTitle"
        className="settings-notifications-modal"
        onClose={closeNotificationSettings}
      >
        <div className="settings-notifications-head">
          <div className="settings-notifications-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9z" />
              <path d="M10 21a2 2 0 0 0 4 0" />
            </svg>
          </div>
          <div className="settings-notifications-copy">
            <h3 id="settingsNotificationsTitle">Notificaciones</h3>
            <p>Elige qué avisos del proceso del envío quieres recibir.</p>
          </div>
          <button
            type="button"
            className="settings-notifications-close"
            id="notificationSettingsCloseBtn"
            aria-label="Cerrar notificaciones"
            onClick={closeNotificationSettings}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
            <span>Cerrar</span>
          </button>
        </div>
        <NotificationPreferencesPanel />
      </SettingsModalShell>
      <AccountRatesModal open={accountRatesModalOpen} onClose={closeAccountRatesModal} />
      <VehiclesModal
        open={vehiclesModalOpen}
        onClose={closeVehiclesModal}
        onNotify={showToast}
      />
      <Fas open={fasOpen} onClose={closeFas} />
      <Process open={processOpen} onClose={closeProcess} />
      {termsOpen && (
        <Terms accepted={false} onAccepted={closeTerms} onClose={closeTerms} />
      )}
      <Support open={supportOpen} onClose={closeSupport} />
      <ProfileEditModal
        open={profileEditOpen}
        profile={profile}
        photoUrl={profilePhotoUrl}
        cities={profileCities}
        onClose={closeProfileEditModal}
        onSaved={handleProfileSaved}
      />
      <LogoutModal open={logoutModalOpen} onClose={closeLogoutModal} onConfirm={confirmLogout} />
      <MainNavigationToast toast={toast} id="settingsViewToast" />
    </div>
  );
}
