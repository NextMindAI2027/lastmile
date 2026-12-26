import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  AdminDatabaseSettings,
  AdminDatabaseSslMode,
  AdminDatabaseTestResult,
  AdminEmailSettings,
  AdminEmailSettingsUpdate,
  AdminGlobalSettings,
  AdminMenuSettings,
  AdminSystemSettings,
  AuthSession,
  MenuAccountKey,
  MenuOptionKey,
  MenuRoleKey,
  MenuUsageKey,
} from '../../../services/auth';
import {
  MENU_ACCOUNT_KEYS,
  MENU_ROLE_KEYS,
  MENU_USAGE_KEYS,
  defaultMenuSettings,
  getAdminSettings,
  testAdminDatabaseConnection,
  updateAdminDatabaseSettings,
  updateAdminEmailSettings,
  updateAdminGlobalSettings,
  updateAdminMenuSettings,
} from '../../../services/auth';
import type { PanelAdminToastType } from '../models/paneladmin.model';
import { errorMessage } from '../utils/paneladmin.helpers';
import './admin-settings.css';

type Props = {
  session: AuthSession;
  onNotify: (message: string, type?: PanelAdminToastType) => void;
};

interface EmailFormState {
  enabled: boolean;
  is_transition_emails: boolean;
  smtp_host: string;
  smtp_port: string;
  smtp_username: string;
  smtp_password: string;
  clear_password: boolean;
  smtp_use_starttls: boolean;
  smtp_use_ssl: boolean;
  smtp_timeout_seconds: string;
  from_address: string;
  from_name: string;
}

interface GlobalFormState {
  is_doble_opt_in: boolean;
  is_guest: boolean;
  blockchain_on: boolean;
  validate_delivery_location: boolean;
  frontend_url: string;
  timezone: string;
}

const LATAM_TIMEZONES = [
  'America/Bogota',
  'America/Mexico_City',
  'America/Guatemala',
  'America/Costa_Rica',
  'America/Panama',
  'America/Lima',
  'America/Guayaquil',
  'America/Caracas',
  'America/La_Paz',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Montevideo',
  'America/Asuncion',
  'America/Sao_Paulo',
  'America/Santo_Domingo',
  'America/Puerto_Rico',
  'America/Havana',
  'America/Jamaica',
  'America/Port-au-Prince',
];

interface DatabaseFormState {
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  clear_password: boolean;
  ssl_mode: AdminDatabaseSslMode;
}

const SSL_MODES: AdminDatabaseSslMode[] = ['disable', 'prefer', 'require', 'verify-ca', 'verify-full'];

const MENU_OPTIONS: Array<{ key: MenuOptionKey; title: string; description: string }> = [
  {
    key: 'single_package',
    title: 'Envío de Paquetería a un destinatario',
    description: 'Un paquete para un solo destinatario.',
  },
  {
    key: 'multi_package',
    title: 'Envío de Paquetería varios paquetes a uno o varios destinatarios',
    description: 'Varios paquetes para uno o varios destinatarios mediante ruta.',
  },
  {
    key: 'cargo_single',
    title: 'Envío de Carga un Viaje',
    description: 'Carga para un solo viaje.',
  },
  {
    key: 'cargo_multiple',
    title: 'Envío de Carga Varios Viajes a uno o varios destinatarios',
    description: 'Carga para varios viajes y destinatarios.',
  },
];

const MENU_ROLES: Array<{ key: MenuRoleKey; label: string }> = [
  { key: 'remitente', label: 'Remitente' },
  { key: 'transportista', label: 'Transportador' },
  { key: 'receptor', label: 'Receptor' },
];

const MENU_ACCOUNT_LABELS: Record<MenuAccountKey, string> = {
  freemium: 'Freemium',
  premium: 'Premium',
};

const MENU_USAGE_LABELS: Record<MenuUsageKey, string> = {
  personal: 'Personal',
  empresarial: 'Empresarial',
};

const MENU_MATRIX_COLUMNS: Array<{ account: MenuAccountKey; usage: MenuUsageKey }> =
  MENU_ACCOUNT_KEYS.flatMap(account =>
    MENU_USAGE_KEYS.map(usage => ({ account, usage })),
  );

function cloneMenuSettings(value: AdminMenuSettings): AdminMenuSettings {
  return JSON.parse(JSON.stringify(value)) as AdminMenuSettings;
}

function emailFormFrom(settings: AdminEmailSettings): EmailFormState {
  return {
    enabled: settings.enabled,
    is_transition_emails: settings.is_transition_emails,
    smtp_host: settings.smtp_host,
    smtp_port: String(settings.smtp_port),
    smtp_username: settings.smtp_username,
    smtp_password: '',
    clear_password: false,
    smtp_use_starttls: settings.smtp_use_starttls,
    smtp_use_ssl: settings.smtp_use_ssl,
    smtp_timeout_seconds: String(settings.smtp_timeout_seconds),
    from_address: settings.from_address,
    from_name: settings.from_name,
  };
}

function globalFormFrom(settings: AdminGlobalSettings): GlobalFormState {
  return {
    is_doble_opt_in: settings.is_doble_opt_in,
    is_guest: Boolean(settings.is_guest),
    blockchain_on: settings.blockchain_on,
    validate_delivery_location: Boolean(settings.validate_delivery_location),
    frontend_url: settings.frontend_url,
    timezone: settings.timezone || 'America/Bogota',
  };
}

function databaseFormFrom(settings: AdminDatabaseSettings): DatabaseFormState {
  return {
    host: settings.host,
    port: String(settings.port),
    database: settings.database,
    username: settings.username,
    password: '',
    clear_password: false,
    ssl_mode: settings.ssl_mode,
  };
}

export default function AdminSettingsView({ session, onNotify }: Props) {
  const [settings, setSettings] = useState<AdminSystemSettings | null>(null);
  const [emailForm, setEmailForm] = useState<EmailFormState | null>(null);
  const [globalForm, setGlobalForm] = useState<GlobalFormState | null>(null);
  const [databaseForm, setDatabaseForm] = useState<DatabaseFormState | null>(null);
  const [menuForm, setMenuForm] = useState<AdminMenuSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<'email' | 'global' | 'geo' | 'database' | 'menu' | null>(null);
  const [testingDatabase, setTestingDatabase] = useState(false);
  const [databaseTest, setDatabaseTest] = useState<AdminDatabaseTestResult | null>(null);

  const applyLoadedSettings = useCallback((data: AdminSystemSettings) => {
    setSettings(data);
    setEmailForm(emailFormFrom(data.email));
    setGlobalForm(globalFormFrom(data.global_variables));
    setDatabaseForm(databaseFormFrom(data.database));
    setMenuForm(cloneMenuSettings(data.menu ?? defaultMenuSettings()));
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminSettings(session);
      applyLoadedSettings(data);
    } catch (cause) {
      const message = errorMessage(cause, 'No fue posible cargar la configuración del sistema');
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [applyLoadedSettings, session]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const saveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!emailForm) return;
    setSavingSection('email');
    try {
      const payload: AdminEmailSettingsUpdate = {
        enabled: emailForm.enabled,
        is_transition_emails: emailForm.is_transition_emails,
        smtp_host: emailForm.smtp_host.trim(),
        smtp_port: Number(emailForm.smtp_port),
        smtp_username: emailForm.smtp_username.trim(),
        clear_password: emailForm.clear_password,
        smtp_use_starttls: emailForm.smtp_use_starttls,
        smtp_use_ssl: emailForm.smtp_use_ssl,
        smtp_timeout_seconds: Number(emailForm.smtp_timeout_seconds),
        from_address: emailForm.from_address.trim(),
        from_name: emailForm.from_name.trim(),
      };
      if (emailForm.smtp_password) payload.smtp_password = emailForm.smtp_password;
      const updated = await updateAdminEmailSettings(session, payload);
      setSettings(current => (current ? { ...current, email: updated } : current));
      setEmailForm(emailFormFrom(updated));
      onNotify('Configuración de correo guardada correctamente', 'success');
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible guardar la configuración de correo'), 'error');
    } finally {
      setSavingSection(null);
    }
  };

  const saveGlobal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!globalForm) return;
    setSavingSection('global');
    try {
      const updated = await updateAdminGlobalSettings(session, {
        is_doble_opt_in: globalForm.is_doble_opt_in,
        is_guest: globalForm.is_guest,
        blockchain_on: globalForm.blockchain_on,
        validate_delivery_location: globalForm.validate_delivery_location,
        frontend_url: globalForm.frontend_url.trim(),
        timezone: globalForm.timezone.trim(),
      });
      setSettings(current => (current ? { ...current, global_variables: updated } : current));
      setGlobalForm(globalFormFrom(updated));
      onNotify('Variables globales actualizadas correctamente', 'success');
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible guardar las variables globales'), 'error');
    } finally {
      setSavingSection(null);
    }
  };

  const saveGeolocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!globalForm) return;
    setSavingSection('geo');
    try {
      const updated = await updateAdminGlobalSettings(session, {
        validate_delivery_location: globalForm.validate_delivery_location,
      });
      setSettings(current => (current ? { ...current, global_variables: updated } : current));
      setGlobalForm(globalFormFrom(updated));
      onNotify('Configuración de geolocalización actualizada correctamente', 'success');
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible guardar la configuración de geolocalización'), 'error');
    } finally {
      setSavingSection(null);
    }
  };

  const saveMenu = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!menuForm) return;
    setSavingSection('menu');
    try {
      const updated = await updateAdminMenuSettings(session, menuForm);
      setSettings(current => (current ? { ...current, menu: updated } : current));
      setMenuForm(cloneMenuSettings(updated));
      onNotify('Configuración del menú guardada correctamente', 'success');
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible guardar la configuración del menú'), 'error');
    } finally {
      setSavingSection(null);
    }
  };

  const toggleMenuItem = (
    option: MenuOptionKey,
    role: MenuRoleKey,
    account: MenuAccountKey,
    usage: MenuUsageKey,
    checked: boolean,
  ) => {
    setMenuForm(current => {
      if (!current) return current;
      const next = cloneMenuSettings(current);
      next[option][role][account][usage] = checked;
      return next;
    });
  };

  const setMenuOptionAll = (option: MenuOptionKey, enabled: boolean) => {
    setMenuForm(current => {
      if (!current) return current;
      const next = cloneMenuSettings(current);
      for (const role of MENU_ROLE_KEYS) {
        for (const account of MENU_ACCOUNT_KEYS) {
          for (const usage of MENU_USAGE_KEYS) {
            next[option][role][account][usage] = enabled;
          }
        }
      }
      return next;
    });
  };

  const databasePayload = () => {
    if (!databaseForm) return null;
    const payload = {
      host: databaseForm.host.trim(),
      port: Number(databaseForm.port),
      database: databaseForm.database.trim(),
      username: databaseForm.username.trim(),
      clear_password: databaseForm.clear_password,
      ssl_mode: databaseForm.ssl_mode,
      ...(databaseForm.password ? { password: databaseForm.password } : {}),
    };
    return payload;
  };

  const saveDatabase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = databasePayload();
    if (!payload) return;
    setSavingSection('database');
    try {
      const updated = await updateAdminDatabaseSettings(session, payload);
      setSettings(current => (current ? { ...current, database: updated } : current));
      setDatabaseForm(databaseFormFrom(updated));
      onNotify('Configuración de base de datos guardada correctamente', 'success');
    } catch (cause) {
      onNotify(errorMessage(cause, 'No fue posible guardar la configuración de base de datos'), 'error');
    } finally {
      setSavingSection(null);
    }
  };

  const testDatabase = async () => {
    const payload = databasePayload();
    if (!payload) return;
    setTestingDatabase(true);
    setDatabaseTest(null);
    try {
      const result = await testAdminDatabaseConnection(session, payload);
      setDatabaseTest(result);
    } catch (cause) {
      setDatabaseTest({
        ok: false,
        message: errorMessage(cause, 'No fue posible probar la conexión'),
      });
    } finally {
      setTestingDatabase(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-card admin-settings-state">
        <span className="admin-settings-spinner" aria-hidden="true" />
        <span>Cargando configuración del sistema...</span>
      </div>
    );
  }

  if (error || !settings || !emailForm || !globalForm || !databaseForm || !menuForm) {
    return (
      <div className="glass-card admin-settings-state">
        <div className="admin-settings-error" role="alert">{error || 'No hay configuración disponible'}</div>
        <button className="btn btn-primary" type="button" onClick={() => void loadSettings()}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="admin-settings-grid">
      <form className="glass-card admin-settings-card" id="adminEmailSettingsForm" onSubmit={event => void saveEmail(event)}>
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">✉️</span>
              <span>Configuración de emailing</span>
            </div>
            <div className="card-subtitle">Servidor SMTP y remitente de los correos del sistema</div>
          </div>
        </div>

        <div className="admin-settings-fields">
          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="emailEnabled"
              type="checkbox"
              checked={emailForm.enabled}
              onChange={event => setEmailForm({ ...emailForm, enabled: event.target.checked })}
            />
            <span>
              <strong>Servicio de correo habilitado</strong>
              <small>Activa el envío de correos (doble opt-in, incidentes y notificaciones).</small>
            </span>
          </label>

          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="emailIsTransitionEmails"
              type="checkbox"
              checked={emailForm.is_transition_emails}
              onChange={event => setEmailForm({ ...emailForm, is_transition_emails: event.target.checked })}
            />
            <span>
              <strong>IsTransitionEmails</strong>
              <small>Activa el envío de correos por transiciones de estado de los envíos (en tránsito y entregado).</small>
            </span>
          </label>

          <label className="admin-settings-field admin-settings-span-2">
            <span>Servidor SMTP</span>
            <input
              id="emailSmtpHost"
              type="text"
              value={emailForm.smtp_host}
              placeholder="smtp.gmail.com"
              onChange={event => setEmailForm({ ...emailForm, smtp_host: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Puerto SMTP</span>
            <input
              id="emailSmtpPort"
              type="number"
              min={1}
              max={65535}
              value={emailForm.smtp_port}
              onChange={event => setEmailForm({ ...emailForm, smtp_port: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Tiempo de espera (segundos)</span>
            <input
              id="emailTimeout"
              type="number"
              min={1}
              max={120}
              step={0.5}
              value={emailForm.smtp_timeout_seconds}
              onChange={event => setEmailForm({ ...emailForm, smtp_timeout_seconds: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Usuario SMTP</span>
            <input
              id="emailSmtpUsername"
              type="text"
              autoComplete="off"
              value={emailForm.smtp_username}
              placeholder="correo@dominio.com"
              onChange={event => setEmailForm({ ...emailForm, smtp_username: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Contraseña SMTP</span>
            <input
              id="emailSmtpPassword"
              type="password"
              autoComplete="new-password"
              value={emailForm.smtp_password}
              placeholder={settings.email.smtp_password_configured ? '•••••••• (dejar vacío para mantener)' : 'Sin configurar'}
              onChange={event => setEmailForm({ ...emailForm, smtp_password: event.target.value })}
            />
          </label>

          <label className="admin-settings-switch">
            <input
              id="emailStarttls"
              type="checkbox"
              checked={emailForm.smtp_use_starttls}
              onChange={event => setEmailForm({
                ...emailForm,
                smtp_use_starttls: event.target.checked,
                ...(event.target.checked ? { smtp_use_ssl: false } : {}),
              })}
            />
            <span>
              <strong>Usar STARTTLS</strong>
              <small>Recomendado para el puerto 587.</small>
            </span>
          </label>

          <label className="admin-settings-switch">
            <input
              id="emailSsl"
              type="checkbox"
              checked={emailForm.smtp_use_ssl}
              onChange={event => setEmailForm({
                ...emailForm,
                smtp_use_ssl: event.target.checked,
                ...(event.target.checked ? { smtp_use_starttls: false } : {}),
              })}
            />
            <span>
              <strong>Usar SSL</strong>
              <small>Habitual para el puerto 465.</small>
            </span>
          </label>

          <label className="admin-settings-switch">
            <input
              id="emailClearPassword"
              type="checkbox"
              checked={emailForm.clear_password}
              onChange={event => setEmailForm({ ...emailForm, clear_password: event.target.checked })}
            />
            <span>
              <strong>Limpiar contraseña</strong>
              <small>Elimina la contraseña SMTP guardada.</small>
            </span>
          </label>

          <label className="admin-settings-field">
            <span>Correo remitente</span>
            <input
              id="emailFromAddress"
              type="email"
              value={emailForm.from_address}
              placeholder="no-reply@dominio.com"
              onChange={event => setEmailForm({ ...emailForm, from_address: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Nombre del remitente</span>
            <input
              id="emailFromName"
              type="text"
              value={emailForm.from_name}
              onChange={event => setEmailForm({ ...emailForm, from_name: event.target.value })}
            />
          </label>
        </div>

        <div className="admin-settings-actions">
          <button className="btn btn-primary" id="saveEmailSettings" type="submit" disabled={savingSection !== null}>
            {savingSection === 'email' ? 'Guardando...' : 'Guardar emailing'}
          </button>
        </div>
      </form>

      <form className="glass-card admin-settings-card" id="adminGlobalSettingsForm" onSubmit={event => void saveGlobal(event)}>
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">🌐</span>
              <span>Variables globales</span>
            </div>
            <div className="card-subtitle">Parámetros generales de operación del sistema</div>
          </div>
        </div>

        <div className="admin-settings-fields">
          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="globalIsDobleOptIn"
              type="checkbox"
              checked={globalForm.is_doble_opt_in}
              onChange={event => setGlobalForm({ ...globalForm, is_doble_opt_in: event.target.checked })}
            />
            <span>
              <strong>IsDobleOptIn</strong>
              <small>Exige que los usuarios registrados validen su correo electrónico antes de acceder.</small>
            </span>
          </label>

          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="globalIsGuest"
              type="checkbox"
              checked={globalForm.is_guest}
              onChange={event => setGlobalForm({ ...globalForm, is_guest: event.target.checked })}
            />
            <span>
              <strong>isGuest</strong>
              <small>
                Si está activo, solo se pueden registrar usuarios mediante un enlace de invitación
                válido. Si está desactivado, el registro también está abierto sin invitación.
              </small>
            </span>
          </label>

          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="globalBlockchainOn"
              type="checkbox"
              checked={globalForm.blockchain_on}
              onChange={event => setGlobalForm({ ...globalForm, blockchain_on: event.target.checked })}
            />
            <span>
              <strong>Blockchain activo</strong>
              <small>Incluye el anclaje blockchain en los recibos generados.</small>
            </span>
          </label>

          <label className="admin-settings-field">
            <span>Zona horaria del sistema</span>
            <input
              id="globalTimezone"
              type="text"
              list="latamTimezones"
              value={globalForm.timezone}
              placeholder="America/Bogota"
              onChange={event => setGlobalForm({ ...globalForm, timezone: event.target.value })}
            />
            <datalist id="latamTimezones">
              {LATAM_TIMEZONES.map(zone => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
            <small>Latinoamérica y el Caribe (formato IANA, ej. America/Bogota).</small>
          </label>

          <label className="admin-settings-field">
            <span>URL pública del frontend</span>
            <input
              id="globalFrontendUrl"
              type="url"
              value={globalForm.frontend_url}
              placeholder="https://tudominio.com"
              onChange={event => setGlobalForm({ ...globalForm, frontend_url: event.target.value })}
            />
            <small>Se usa para construir los enlaces de confirmación enviados por correo.</small>
          </label>
        </div>

        <div className="admin-settings-actions">
          <button className="btn btn-primary" id="saveGlobalSettings" type="submit" disabled={savingSection !== null}>
            {savingSection === 'global' ? 'Guardando...' : 'Guardar variables globales'}
          </button>
        </div>
      </form>

      <form className="glass-card admin-settings-card admin-settings-span-2" id="adminGeoSettingsForm" onSubmit={event => void saveGeolocation(event)}>
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">📍</span>
              <span>Geolocalización</span>
            </div>
            <div className="card-subtitle">
              Validación de la ubicación de entrega contra la geocerca (geoEasy)
            </div>
          </div>
        </div>

        <div className="admin-settings-fields">
          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="globalValidateDeliveryLocation"
              type="checkbox"
              checked={globalForm.validate_delivery_location}
              onChange={event => setGlobalForm({
                ...globalForm,
                validate_delivery_location: event.target.checked,
              })}
            />
            <span>
              <strong>validateDeliveryLocation</strong>
              <small>
                Si está activo, al crear un envío se genera su geocerca con geoEasy (Nominatim + PostGIS ST_Buffer)
                y al entregar se valida la ubicación con ST_Contains. Si está desactivado, no se llama a geoEasy
                para validar la ubicación de entrega.
              </small>
            </span>
          </label>
        </div>

        <div className="admin-settings-actions">
          <button className="btn btn-primary" id="saveGeolocationSettings" type="submit" disabled={savingSection !== null}>
            {savingSection === 'geo' ? 'Guardando...' : 'Guardar geolocalización'}
          </button>
        </div>
      </form>

      <form className="glass-card admin-settings-card admin-settings-span-2" id="adminMenuSettingsForm" onSubmit={event => void saveMenu(event)}>
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">📋</span>
              <span>Menú</span>
            </div>
            <div className="card-subtitle">
              Activa o desactiva las opciones de creación de envíos por rol, tipo de cuenta y tipo de uso
            </div>
          </div>
        </div>

        <div className="admin-menu-options">
          {MENU_OPTIONS.map((option, index) => (
            <section className="admin-menu-option" key={option.key}>
              <div className="admin-menu-option-header">
                <div className="admin-menu-option-title">
                  <span className="admin-menu-option-number">{index + 1}</span>
                  <div>
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                  </div>
                </div>
                <div className="admin-menu-option-actions">
                  <button
                    type="button"
                    className="admin-menu-bulk-btn"
                    onClick={() => setMenuOptionAll(option.key, true)}
                  >
                    Activar todo
                  </button>
                  <button
                    type="button"
                    className="admin-menu-bulk-btn"
                    onClick={() => setMenuOptionAll(option.key, false)}
                  >
                    Desactivar todo
                  </button>
                </div>
              </div>

              <div className="admin-menu-table-wrap">
                <table className="admin-menu-table">
                  <thead>
                    <tr>
                      <th scope="col">Rol</th>
                      {MENU_MATRIX_COLUMNS.map(column => (
                        <th key={`${column.account}-${column.usage}`} scope="col">
                          {MENU_ACCOUNT_LABELS[column.account]} · {MENU_USAGE_LABELS[column.usage]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MENU_ROLES.map(role => (
                      <tr key={role.key}>
                        <th scope="row" className="admin-menu-role-label">{role.label}</th>
                        {MENU_MATRIX_COLUMNS.map(column => {
                          const checked = Boolean(
                            menuForm[option.key][role.key][column.account][column.usage],
                          );
                          const accessibleLabel = `${option.title}: ${role.label}, ${MENU_ACCOUNT_LABELS[column.account]}, ${MENU_USAGE_LABELS[column.usage]}`;
                          return (
                            <td key={`${role.key}-${column.account}-${column.usage}`}>
                              <label className="admin-menu-check">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  aria-label={accessibleLabel}
                                  title={accessibleLabel}
                                  onChange={event => toggleMenuItem(
                                    option.key,
                                    role.key,
                                    column.account,
                                    column.usage,
                                    event.target.checked,
                                  )}
                                />
                              </label>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>

        <div className="admin-settings-actions">
          <button className="btn btn-primary" id="saveMenuSettings" type="submit" disabled={savingSection !== null}>
            {savingSection === 'menu' ? 'Guardando...' : 'Guardar menú'}
          </button>
        </div>
      </form>

      <form className="glass-card admin-settings-card admin-settings-span-2" id="adminDatabaseSettingsForm" onSubmit={event => void saveDatabase(event)}>
        <div className="card-header">
          <div>
            <div className="card-title">
              <span className="icon">🗄️</span>
              <span>Configuración de base de datos</span>
            </div>
            <div className="card-subtitle">Conexión PostgreSQL utilizada por el sistema</div>
          </div>
          <span className={`admin-settings-db-status ${databaseTest ? (databaseTest.ok ? 'ok' : 'fail') : ''}`}>
            {databaseTest ? (databaseTest.ok ? 'Conexión verificada' : 'Conexión fallida') : 'Sin probar'}
          </span>
        </div>

        <div className="admin-settings-fields admin-settings-fields-3">
          <label className="admin-settings-field">
            <span>Host</span>
            <input
              id="dbHost"
              type="text"
              value={databaseForm.host}
              placeholder="localhost"
              onChange={event => setDatabaseForm({ ...databaseForm, host: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Puerto</span>
            <input
              id="dbPort"
              type="number"
              min={1}
              max={65535}
              value={databaseForm.port}
              onChange={event => setDatabaseForm({ ...databaseForm, port: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>SSL Mode</span>
            <select
              id="dbSslMode"
              value={databaseForm.ssl_mode}
              onChange={event => setDatabaseForm({
                ...databaseForm,
                ssl_mode: event.target.value as AdminDatabaseSslMode,
              })}
            >
              {SSL_MODES.map(mode => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </label>

          <label className="admin-settings-field">
            <span>Base de datos</span>
            <input
              id="dbName"
              type="text"
              value={databaseForm.database}
              placeholder="lastmiledata"
              onChange={event => setDatabaseForm({ ...databaseForm, database: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Usuario</span>
            <input
              id="dbUsername"
              type="text"
              autoComplete="off"
              value={databaseForm.username}
              onChange={event => setDatabaseForm({ ...databaseForm, username: event.target.value })}
            />
          </label>

          <label className="admin-settings-field">
            <span>Contraseña</span>
            <input
              id="dbPassword"
              type="password"
              autoComplete="new-password"
              value={databaseForm.password}
              placeholder={settings.database.password_configured ? '•••••••• (dejar vacío para mantener)' : 'Sin configurar'}
              onChange={event => setDatabaseForm({ ...databaseForm, password: event.target.value })}
            />
          </label>

          <label className="admin-settings-switch admin-settings-span-2">
            <input
              id="dbClearPassword"
              type="checkbox"
              checked={databaseForm.clear_password}
              onChange={event => setDatabaseForm({ ...databaseForm, clear_password: event.target.checked })}
            />
            <span>
              <strong>Limpiar contraseña</strong>
              <small>Elimina la contraseña de la base de datos guardada.</small>
            </span>
          </label>

          <div className="admin-settings-url admin-settings-span-2">
            <span>URL de conexión actual</span>
            <code>{settings.database.database_url}</code>
          </div>
        </div>

        {databaseTest && (
          <div className={`admin-settings-test-result ${databaseTest.ok ? 'ok' : 'fail'}`} role="status">
            {databaseTest.message}
          </div>
        )}

        <div className="admin-settings-actions">
          <button
            className="btn btn-ghost"
            id="testDatabaseConnection"
            type="button"
            onClick={() => void testDatabase()}
            disabled={testingDatabase || savingSection !== null}
          >
            {testingDatabase ? 'Probando...' : 'Probar conexión'}
          </button>
          <button className="btn btn-primary" id="saveDatabaseSettings" type="submit" disabled={savingSection !== null}>
            {savingSection === 'database' ? 'Guardando...' : 'Guardar base de datos'}
          </button>
        </div>
      </form>
    </div>
  );
}
