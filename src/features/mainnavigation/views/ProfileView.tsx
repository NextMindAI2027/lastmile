import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getMyProfile,
  getMyProfilePhoto,
  getSession,
  updateMyProfile,
  type UserProfile,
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
import {
  PHONE_VALIDATION_MESSAGE,
  isValidPhone,
  sanitizePhoneInput,
} from '../../../utils/phone';
import MainNavigationToast, { useToast } from '../components/Toast';

const ROLE_UI: Record<string, { icon: string; label: string }> = {
  remitente: { icon: '📦', label: 'Remitente' },
  transportista: { icon: '🚚', label: 'Transportista' },
  receptor: { icon: '📥', label: 'Receptor' },
  administrador: { icon: '🛡️', label: 'Administrador' },
};

type ProfileForm = {
  name: string;
  phone: string;
  company: string;
  address: string;
  cityId: string;
  department: string;
};

const EMPTY_FORM: ProfileForm = {
  name: '',
  phone: '',
  company: '',
  address: '',
  cityId: '',
  department: '',
};

const initialsFromName = (name: string | null | undefined) =>
  String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'US';

function monthsSince(value: string | null | undefined) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 0;
  const now = new Date();
  let months = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
  if (now.getDate() < date.getDate()) months -= 1;
  return Math.max(months, 0);
}

function formFromProfile(profile: UserProfile): ProfileForm {
  const parsed = parseAddressValue(profile.address);
  const city = parsed?.ciudad || profile.city || '';
  return {
    name: profile.name || '',
    phone: sanitizePhoneInput(profile.phone || ''),
    company: profile.company || '',
    address: parsed?.direccion || profile.address || '',
    cityId: profile.city_id || '',
    department: parsed?.departamento || findDepartmentForCity(city) || '',
  };
}

function updateHeaderAvatar(name: string) {
  const avatar = document.getElementById('authenticatedUserAvatar');
  if (!avatar) return;
  const textNode = Array.from(avatar.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
  if (textNode) textNode.nodeValue = initialsFromName(name);
  avatar.setAttribute('title', 'Abrir mi perfil');
  avatar.setAttribute('aria-label', `Abrir perfil de ${name}`);
}

export default function ProfileView() {
  const navigate = useNavigate();
  const { toast, showToast } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressWarningOpen, setAddressWarningOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const session = getSession();
  const displayName = profile?.name || form.name || session?.user.name || 'Cargando…';
  const role = String(profile?.role || session?.user.role || '').trim().toLowerCase();
  const roleUi = ROLE_UI[role] || { icon: '👤', label: 'Usuario' };
  const photoPreview = photoDraft || photoUrl;

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const activeSession = getSession();
      if (!activeSession) {
        showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
        setLoading(false);
        return;
      }

      try {
        const data = await getMyProfile(activeSession);
        if (cancelled) return;
        setProfile(data);
        setForm(formFromProfile(data));
      } catch (error) {
        console.warn('No fue posible cargar el perfil:', error);
        if (!cancelled) {
          showToast('No fue posible cargar el perfil', 'error');
          setForm(previous => ({
            ...previous,
            name: activeSession.user.name || '',
          }));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }

      try {
        const data = await getCities('CO');
        if (!cancelled) setCities(Array.isArray(data) ? data : []);
      } catch (error) {
        console.warn('No fue posible cargar las ciudades:', error);
      }

      try {
        const photo = await getMyProfilePhoto(activeSession);
        if (!cancelled && photo) setPhotoUrl(previous => {
          if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
          return photo;
        });
      } catch (error) {
        console.warn('No fue posible cargar la fotografía del perfil:', error);
      }
    };

    void load();
    return () => { cancelled = true; };
  }, [showToast]);

  useEffect(() => () => {
    if (photoUrl?.startsWith('blob:')) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  useEffect(() => {
    if (!profile || !form.cityId) return;
    if (!cities.some(city => city.id === form.cityId)) {
      setCities(previous => [
        { id: form.cityId, name: profile.city || form.cityId, country_code: 'CO' },
        ...previous,
      ]);
    }
  }, [cities, form.cityId, profile]);

  const cityOptions = useMemo(() => {
    if (!form.cityId || cities.some(city => city.id === form.cityId)) return cities;
    return [{ id: form.cityId, name: profile?.city || form.cityId, country_code: 'CO' }, ...cities];
  }, [cities, form.cityId, profile?.city]);

  const selectedCity = useMemo(
    () => cityOptions.find(city => city.id === form.cityId) ?? null,
    [cityOptions, form.cityId],
  );
  const addressInitialDepartment = form.department
    || findDepartmentForCity(selectedCity?.name || profile?.city)
    || 'Cundinamarca';
  const addressInitialCity = resolveCityForLocation(
    selectedCity?.name || profile?.city || 'Bogotá',
  );

  const addressNeedsStandard = () => (
    Boolean(form.address.trim()) && !validateAddress(form.address).isValid
  );

  const handleAddressValidated = (value: AddressValue) => {
    const matchedCity = cities.find(
      city => normalizeCityName(city.name) === normalizeCityName(value.ciudad),
    );
    setForm(current => ({
      ...current,
      address: value.direccion,
      department: value.departamento,
      ...(matchedCity ? { cityId: matchedCity.id } : {}),
    }));
    setAddressModalOpen(false);
  };

  const resetForm = () => {
    if (profile) {
      setForm(formFromProfile(profile));
    } else if (session) {
      setForm({ ...EMPTY_FORM, name: session.user.name || '' });
    }
    setPhotoDraft(null);
  };

  const handleCancel = () => {
    resetForm();
    navigate('/app/home', { replace: true });
  };

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('La fotografía debe ser una imagen PNG, JPG o WEBP.', 'error');
      event.target.value = '';
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      showToast('La fotografía supera el límite de 6 MB.', 'error');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDraft(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => showToast('No fue posible leer la fotografía seleccionada.', 'error');
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const activeSession = getSession();
    if (!activeSession) {
      showToast('Sesión vencida: cierra sesión y vuelve a entrar', 'error');
      return;
    }

    const name = form.name.trim();
    const phone = form.phone.trim();
    if (name.length < 2) {
      showToast('El nombre debe tener al menos 2 caracteres', 'error');
      return;
    }
    if (!form.cityId) {
      showToast('Selecciona una ciudad', 'error');
      return;
    }
    if (!form.department) {
      showToast('Selecciona un departamento', 'error');
      return;
    }
    if (!form.address.trim()) {
      showToast('Ingresa la dirección', 'error');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      showToast(PHONE_VALIDATION_MESSAGE, 'error');
      return;
    }
    if (addressNeedsStandard()) {
      setAddressWarningOpen(true);
      return;
    }
    const normalizedAddress = validateAddress(form.address).normalized;
    const cityName = cities.find(city => city.id === form.cityId)?.name || profile?.city || '';
    if (!normalizedAddress || !cityName) {
      showToast('Completa la dirección con ciudad y departamento', 'error');
      return;
    }
    const storedAddress = formatStoredAddressValue({
      direccion: normalizedAddress,
      ciudad: cityName,
      departamento: form.department,
    });

    setSaving(true);
    try {
      const updated = await updateMyProfile(activeSession, {
        name,
        phone,
        company: form.company.trim(),
        address: storedAddress,
        city_id: form.cityId,
        ...(photoDraft ? { photo_data_url: photoDraft } : {}),
      });
      setProfile(updated);
      setForm(formFromProfile(updated));
      if (photoDraft) {
        setPhotoUrl(previous => {
          if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
          return photoDraft;
        });
        setPhotoDraft(null);
      }
      updateHeaderAvatar(updated.name);
      showToast('✅ Perfil actualizado', 'success');
    } catch (error) {
      console.warn('No fue posible guardar el perfil:', error);
      showToast(error instanceof Error ? error.message : 'No fue posible guardar el perfil', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="view active" id="view-perfil">
      <div className="profile-view">
        <div className="profile-card">
          <div className="profile-header">
            <div className="profile-avatar-big" id="profileAvatar">
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Fotografía del usuario"
                  style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                initialsFromName(displayName)
              )}
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 10,
                color: 'var(--primary-light)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {photoPreview ? 'Cambiar foto' : 'Agregar foto'}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={handlePhotoChange}
              />
            </label>
            <div className="profile-name" id="profileName">{loading && !profile ? 'Cargando…' : displayName}</div>
            <span className="profile-role" id="profileRole">{roleUi.icon} {roleUi.label}</span>
            <div className="profile-stats">
              <div className="profile-stat">
                <div className="profile-stat-value" id="profileStatShipments">
                  {profile?.shipments_count == null ? '–' : String(profile.shipments_count)}
                </div>
                <div className="profile-stat-label">Envíos</div>
              </div>
              <div className="profile-stat">
                <div className="profile-stat-value" id="profileStatRating">
                  {profile && profile.rating_count > 0 ? `${Number(profile.rating_avg).toFixed(1)}⭐` : '–'}
                </div>
                <div className="profile-stat-label">Calificación</div>
              </div>
              <div className="profile-stat">
                <div className="profile-stat-value" id="profileStatMonths">
                  {profile?.created_at ? String(monthsSince(profile.created_at)) : '–'}
                </div>
                <div className="profile-stat-label">Meses</div>
              </div>
            </div>
          </div>
        </div>

        <div className="profile-card" id="profileFormCard">
          <div className="profile-form-title"><span className="icon">✏️</span><span>Editar información personal</span></div>
          <form id="profileForm" onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="profileNameInput">Nombre completo</label>
                <input
                  type="text"
                  className="form-input"
                  id="profileNameInput"
                  autoComplete="name"
                  value={form.name}
                  onChange={event => setForm({ ...form, name: event.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="profileEmailInput">Correo electrónico</label>
                <input
                  type="email"
                  className="form-input"
                  id="profileEmailInput"
                  readOnly
                  value={profile?.email || session?.user.email || ''}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="profilePhoneInput">Teléfono</label>
                <input
                  type="tel"
                  className="form-input"
                  id="profilePhoneInput"
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="tel-national"
                  value={form.phone}
                  onChange={event => setForm({ ...form, phone: sanitizePhoneInput(event.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="profileCompanyInput">Empresa</label>
                <input
                  type="text"
                  className="form-input"
                  id="profileCompanyInput"
                  autoComplete="organization"
                  value={form.company}
                  onChange={event => setForm({ ...form, company: event.target.value })}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" htmlFor="profileAddressInput">Dirección</label>
                <div className="address-field-row">
                  <AddressAbbreviationInput
                    type="text"
                    className="form-input"
                    id="profileAddressInput"
                    autoComplete="street-address"
                    value={form.address}
                    onChange={event => setForm({ ...form, address: event.target.value })}
                    onBlur={event => {
                      const next = event.relatedTarget as HTMLElement | null;
                      if (next?.classList.contains('address-validate-btn')) return;
                      if (addressNeedsStandard()) setAddressWarningOpen(true);
                    }}
                  />
                  <button
                    type="button"
                    className="address-validate-btn"
                    onClick={() => setAddressModalOpen(true)}
                  >
                    Validar
                  </button>
                </div>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="profileCityInput">Ciudad</label>
                <select
                  className="form-input"
                  id="profileCityInput"
                  autoComplete="address-level2"
                  value={form.cityId}
                  onChange={event => {
                    const cityId = event.target.value;
                    const city = cities.find(candidate => candidate.id === cityId);
                    setForm(current => ({
                      ...current,
                      cityId,
                      department: findDepartmentForCity(city?.name) || current.department,
                    }));
                  }}
                >
                  <option value="">Selecciona una ciudad</option>
                  {cityOptions.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="profileDepartmentInput">Departamento</label>
                <select
                  className="form-input"
                  id="profileDepartmentInput"
                  autoComplete="address-level1"
                  value={form.department}
                  onChange={event => setForm({ ...form, department: event.target.value })}
                >
                  <option value="">Selecciona un departamento</option>
                  {Object.keys(COLOMBIA_DEPARTMENTS)
                    .sort((left, right) => left.localeCompare(right, 'es'))
                    .map(department => (
                      <option key={department} value={department}>{department}</option>
                    ))}
                </select>
              </div>
            </div>
            <div className="profile-actions">
              <button type="button" className="btn btn-ghost" id="cancelProfile" onClick={handleCancel} disabled={saving}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                <span>Cancelar</span>
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                <span>{saving ? 'Guardando…' : 'Guardar cambios'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <AddressStandardWarning
        open={addressWarningOpen}
        onClose={() => setAddressWarningOpen(false)}
        onCorrect={() => {
          setAddressWarningOpen(false);
          window.setTimeout(() => document.getElementById('profileAddressInput')?.focus(), 0);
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
            direccion: form.address,
          }}
          onClose={() => setAddressModalOpen(false)}
          onValidated={handleAddressValidated}
        />
      )}

      <MainNavigationToast toast={toast} id="profileViewToast" />
    </div>
  );
}
