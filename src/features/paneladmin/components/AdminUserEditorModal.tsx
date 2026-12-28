import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type {
  AdminProfile,
  AdminUser,
  AdminUserCreateInput,
  AdminUserRole,
  AdminUserUpdateInput,
  AuthSession,
} from '../../../services/auth';
import { getCities, type City } from '../../../services/locations';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import {
  findDepartmentForCity,
  formatStoredAddressValue,
  parseAddressValue,
  validateAddress,
} from '../../address/models/address.model';
import type { PanelAdminToastType } from '../models/paneladmin.model';
import { paneladminService } from '../services/paneladmin.service';
import { errorMessage, initialsOf, roleLabel } from '../utils/paneladmin.helpers';

const FALLBACK_PROFILES: AdminProfile[] = [
  { code: 'remitente', database_role: 'remitente', display_name: 'Remitente', description: '', is_active: true },
  { code: 'transportista', database_role: 'transportista', display_name: 'Transportista', description: '', is_active: true },
  { code: 'receptor', database_role: 'destinatario', display_name: 'Receptor', description: '', is_active: true },
  { code: 'administrador', database_role: 'admin', display_name: 'Administrador', description: '', is_active: true },
];

const FALLBACK_CITIES: City[] = [
  { id: 'BOG', name: 'Bogotá', country_code: 'CO' },
  { id: 'MDE', name: 'Medellín', country_code: 'CO' },
];

type FormState = {
  name: string;
  email: string;
  password: string;
  role: AdminUserRole;
  company: string;
  phone: string;
  address: string;
  city_id: string;
  usage_type: 'personal' | 'empresarial';
  account_type: 'freemium' | 'premium';
  is_active: boolean;
};

type Props = {
  session: AuthSession;
  user: AdminUser | null;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (message: string, type?: PanelAdminToastType) => void;
};

function normalizeRole(role: string | null | undefined): AdminUserRole {
  const normalized = String(role || '').toLowerCase();
  if (normalized === 'transportista') return 'transportista';
  if (normalized === 'receptor' || normalized === 'destinatario') return 'receptor';
  if (normalized === 'administrador' || normalized === 'admin') return 'administrador';
  return 'remitente';
}

function normalizeAccountType(value: string | null | undefined): 'freemium' | 'premium' {
  return String(value || '').toLowerCase() === 'premium' ? 'premium' : 'freemium';
}

function initialForm(user: AdminUser | null): FormState {
  return {
    name: user?.name || '',
    email: user?.email || '',
    password: '',
    role: normalizeRole(user?.role),
    company: user?.company || '',
    phone: user?.phone || '',
    address: parseAddressValue(user?.address)?.direccion || user?.address || '',
    city_id: user?.city_id || 'BOG',
    usage_type: user?.usage_type === 'empresarial' ? 'empresarial' : 'personal',
    account_type: normalizeAccountType(user?.account_type),
    is_active: user?.is_active ?? true,
  };
}

export default function AdminUserEditorModal({
  session,
  user,
  onClose,
  onSaved,
  onNotify,
}: Props) {
  const isEditing = Boolean(user);
  const isSelf = Boolean(user && user.id === session.user.id);
  const [form, setForm] = useState<FormState>(() => initialForm(user));
  const [profiles, setProfiles] = useState<AdminProfile[]>(FALLBACK_PROFILES);
  const [cities, setCities] = useState<City[]>(FALLBACK_CITIES);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, saving]);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);
    void Promise.allSettled([paneladminService.getProfiles(), getCities('CO')])
      .then(([profilesResult, citiesResult]) => {
        if (!active) return;
        if (profilesResult.status === 'fulfilled') {
          const activeProfiles = profilesResult.value.filter(profile => profile.is_active);
          if (activeProfiles.length) setProfiles(activeProfiles);
        }
        if (citiesResult.status === 'fulfilled' && citiesResult.value.length) {
          setCities(citiesResult.value);
        }
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProfile = useMemo(
    () => profiles.find(profile => profile.code === form.role),
    [form.role, profiles],
  );

  const roleOptions = useMemo(() => {
    if (profiles.some(profile => profile.code === form.role)) return profiles;
    return [
      {
        code: form.role,
        database_role: form.role === 'receptor' ? 'destinatario' : form.role === 'administrador' ? 'admin' : form.role,
        display_name: roleLabel(form.role),
        description: '',
        is_active: true,
      },
      ...profiles,
    ];
  }, [form.role, profiles]);

  const cityOptions = useMemo(() => {
    if (cities.some(city => city.id === form.city_id)) return cities;
    return [
      {
        id: form.city_id,
        name: user?.city || form.city_id,
        country_code: 'CO',
      },
      ...cities,
    ];
  }, [cities, form.city_id, user?.city]);

  const selectedCity = cityOptions.find(city => city.id === form.city_id) ?? null;
  const department = findDepartmentForCity(selectedCity?.name) || '';

  const setField = <Key extends keyof FormState>(key: Key, value: FormState[Key]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (form.name.trim().length < 2) {
      setError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    if (!form.email.trim()) {
      setError('El correo electrónico es obligatorio');
      return;
    }
    if (!isEditing && form.password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (form.usage_type === 'empresarial' && (!form.company.trim() || !form.phone.trim())) {
      setError('Empresa y teléfono son obligatorios para el uso empresarial');
      return;
    }
    const addressInput = form.address.trim();
    let storedAddress = '';
    if (addressInput) {
      const addressValidation = validateAddress(addressInput);
      if (!addressValidation.isValid) {
        setError('La dirección debe cumplir el estándar colombiano e incluir ciudad y departamento');
        return;
      }
      if (!selectedCity || !department) {
        setError('Selecciona una ciudad y un departamento válidos');
        return;
      }
      storedAddress = formatStoredAddressValue({
        direccion: addressValidation.normalized,
        ciudad: selectedCity.name,
        departamento: department,
      });
    }

    setSaving(true);
    try {
      if (isEditing && user) {
        const input: AdminUserUpdateInput = {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          role: form.role,
          company: form.company.trim(),
          phone: form.phone.trim(),
          address: storedAddress,
          city_id: form.city_id,
          usage_type: form.usage_type,
          account_type: form.account_type,
          is_active: form.is_active,
        };
        await paneladminService.updateUser(session, user.id, input);
        onNotify('Usuario actualizado correctamente', 'success');
      } else {
        const input: AdminUserCreateInput = {
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
          company: form.company.trim(),
          phone: form.phone.trim(),
          address: storedAddress,
          city_id: form.city_id,
          usage_type: form.usage_type,
          account_type: form.account_type,
          is_active: form.is_active,
        };
        await paneladminService.createUser(session, input);
        onNotify('Usuario creado correctamente', 'success');
      }
      onSaved();
      onClose();
    } catch (submitError) {
      setError(errorMessage(submitError, 'No fue posible guardar el usuario'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="admin-user-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminUserEditorTitle"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="admin-user-modal admin-user-editor">
        <div className="admin-user-header">
          <div
            className={`admin-user-avatar ${normalizeRole(form.role)}`}
            aria-hidden="true"
          >
            {initialsOf(form.name || form.email || 'Nuevo usuario')}
          </div>
          <div className="admin-user-header-text">
            <h3 id="adminUserEditorTitle">
              {isEditing ? 'Editar usuario' : 'Crear usuario'}
            </h3>
            <div className="admin-user-header-sub">
              {isEditing ? (user?.email || '') : 'Nuevo perfil de acceso'}
            </div>
            <div className="admin-user-header-meta">
              <span className={`admin-user-role ${form.role}`}>{roleLabel(form.role)}</span>
              <span className={`admin-user-status ${form.is_active ? 'active' : 'inactive'}`}>
                {form.is_active ? 'Activo' : 'Inactivo'}
              </span>
            </div>
          </div>
          <button
            className="admin-user-close"
            type="button"
            aria-label="Cerrar editor de usuario"
            onClick={onClose}
            disabled={saving}
          >
            ×
          </button>
        </div>

        <form className="admin-user-body admin-user-form" onSubmit={handleSubmit}>
          {error && (
            <div className="admin-user-note error" role="alert">
              {error}
            </div>
          )}

          {isSelf && (
            <div className="admin-user-note">
              No puedes cambiar tu propio rol ni desactivar tu cuenta desde este editor.
            </div>
          )}

          <div className="admin-user-form-grid">
            <label className="admin-user-field">
              <span>Nombre completo</span>
              <input
                type="text"
                value={form.name}
                onChange={event => setField('name', event.target.value)}
                required
                minLength={2}
                maxLength={160}
                autoComplete="name"
              />
            </label>

            <label className="admin-user-field">
              <span>Correo electrónico</span>
              <input
                type="email"
                value={form.email}
                onChange={event => setField('email', event.target.value)}
                required
                maxLength={254}
                autoComplete="email"
              />
            </label>

            {!isEditing && (
              <label className="admin-user-field">
                <span>Contraseña inicial</span>
                <input
                  type="password"
                  value={form.password}
                  onChange={event => setField('password', event.target.value)}
                  required
                  minLength={8}
                  maxLength={1024}
                  autoComplete="new-password"
                />
              </label>
            )}

            <label className="admin-user-field">
              <span>Rol</span>
              <select
                value={form.role}
                onChange={event => setField('role', event.target.value as AdminUserRole)}
                disabled={isSelf || loadingOptions}
              >
                {roleOptions.map(profile => (
                  <option key={profile.code} value={profile.code}>
                    {profile.display_name || roleLabel(profile.code)}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-user-field">
              <span>Ciudad</span>
              <select
                value={form.city_id}
                onChange={event => setField('city_id', event.target.value)}
                disabled={loadingOptions}
              >
                {cityOptions.map(city => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-user-field">
              <span>Departamento</span>
              <input
                type="text"
                value={department}
                readOnly
                aria-label="Departamento de la ciudad seleccionada"
              />
            </label>

            <label className="admin-user-field">
              <span>Teléfono</span>
              <input
                type="tel"
                value={form.phone}
                onChange={event => setField('phone', event.target.value)}
                maxLength={32}
                autoComplete="tel"
              />
            </label>

            <label className="admin-user-field">
              <span>Empresa</span>
              <input
                type="text"
                value={form.company}
                onChange={event => setField('company', event.target.value)}
                maxLength={160}
                autoComplete="organization"
              />
            </label>

            <label className="admin-user-field full">
              <span>Dirección (incluye ciudad y departamento)</span>
              <AddressAbbreviationInput
                type="text"
                value={form.address}
                onChange={event => setField('address', event.target.value)}
                maxLength={250}
                autoComplete="street-address"
                placeholder="Ej: CL 100 # 15-20"
              />
            </label>

            <label className="admin-user-field">
              <span>Tipo de uso</span>
              <select
                value={form.usage_type}
                onChange={event => setField('usage_type', event.target.value as FormState['usage_type'])}
              >
                <option value="personal">Personal</option>
                <option value="empresarial">Empresarial</option>
              </select>
            </label>

            <label className="admin-user-field">
              <span>Tipo de cuenta</span>
              <select
                value={form.account_type}
                onChange={event => setField('account_type', event.target.value as FormState['account_type'])}
              >
                <option value="freemium">Freemium</option>
                <option value="premium">Premium</option>
              </select>
            </label>

            <label className="admin-user-checkbox">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={event => setField('is_active', event.target.checked)}
                disabled={isSelf}
              />
              <span>Cuenta activa</span>
            </label>
          </div>

          {selectedProfile?.description && (
            <div className="admin-user-profile-help">{selectedProfile.description}</div>
          )}

          {form.role === 'administrador' && (
            <div className="admin-user-note warning">
              Este rol concede acceso total al panel de administración.
            </div>
          )}

          <div className="admin-user-form-actions">
            <button className="btn btn-ghost" type="button" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
