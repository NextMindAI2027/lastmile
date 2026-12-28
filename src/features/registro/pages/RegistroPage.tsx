import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { IsDobleOptIn } from '../../../app/parameters';
import {
  REGISTRATION_OUTSIDE_ZONE_MESSAGE,
  getRegistrationPolicy,
  type CarrierVehicleInput,
  type RegisterRequest,
  type RegistrationLocationInput,
  type RegistrationPolicy,
} from '../../../services/auth';
import { getCities, type City } from '../../../services/locations';
import { PHONE_VALIDATION_MESSAGE, isValidPhone, sanitizePhoneInput } from '../../../utils/phone';
import AddressModal from '../../address/components/AddressModal';
import AddressStandardWarning from '../../address/components/AddressStandardWarning';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import {
  formatStoredAddressValue,
  hasCompleteAddress,
  normalizeCityName,
  parseAddressValue,
  validateAddress,
  type AddressValue,
} from '../../address/models/address.model';
import Privacy from '../components/Privacy';
import CirculoConfianzaModal from '../components/CirculoConfianzaModal';
import RegistroFueraZonaModal from '../components/RegistroFueraZonaModal';
import RegistroPolicyNotice from '../components/RegistroPolicyNotice';
import LegalAcceptanceModal from '../components/LegalAcceptanceModal';
import RegistroAccessGate, { type RegistrationContext } from '../components/RegistroAccessGate';
import RegistroFotoUsuario from '../components/RegistroFotoUsuario';
import RegistroThemeToggle from '../components/RegistroThemeToggle';
import RegistroUbicacion from '../components/RegistroUbicacion';
import RegistroVehiculosTransportador from '../components/RegistroVehiculosTransportador';
import Terms from '../components/Terms';
import { REGISTRATION_LOCATION_REQUIRED_MESSAGE } from '../models/registro.model';
import { registroService } from '../services/registro.service';
import FloatingField from '../../../shared/components/FloatingField';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import './registro-address-validation.css';
import './registro-page-theme.css';
import './registro-stepper.css';

type RegistroLegalDocument = 'terms' | 'privacy';
type ToastState = { message: string; type: 'success' | 'error' } | null;
type RegisterStepKey = 'profile' | 'contact' | 'vehicles' | 'security';

const REGISTER_STEP_LABELS: Record<RegisterStepKey, string> = {
  profile: 'Datos',
  contact: 'Contacto',
  vehicles: 'Vehículos',
  security: 'Seguridad',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ALREADY_EXISTS_MESSAGE = 'Este número de teléfono ya existe, para otro usuario, utiliza un número distinto.';
const ROLE_LABELS: Record<RegistrationContext['role'], string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
};
const USAGE_LABELS: Record<RegistrationContext['usageType'], string> = {
  personal: 'Personal',
  empresarial: 'Empresarial',
};
const ACCOUNT_LABELS: Record<RegistrationContext['accountType'], string> = {
  freemium: 'Freemium',
  premium: 'Premium',
};

function passwordStrength(value: string): number {
  let score = 0;
  if (value.length >= 8) score++;
  if (value.length >= 12) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  return Math.min(score, 4);
}

function passwordStrengthLabel(score: number): string {
  return score <= 1 ? 'Contraseña débil' : score <= 2 ? 'Contraseña media' : 'Contraseña fuerte';
}

export default function RegistroPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [context, setContext] = useState<RegistrationContext | null>(null);
  const [vehicles, setVehicles] = useState<CarrierVehicleInput[]>([]);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [registrationLocation, setRegistrationLocation] = useState<RegistrationLocationInput | null>(null);
  const [openLegalDocument, setOpenLegalDocument] = useState<RegistroLegalDocument | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressData, setAddressData] = useState<AddressValue | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [addressStandardWarningOpen, setAddressStandardWarningOpen] = useState(false);
  const [legalAcceptanceWarningOpen, setLegalAcceptanceWarningOpen] = useState(false);
  const [acceptedLegalDocuments, setAcceptedLegalDocuments] = useState<Record<RegistroLegalDocument, boolean>>({
    terms: false,
    privacy: false,
  });

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({
    fullName: false,
    email: false,
    company: false,
    address: false,
    phone: false,
    password: false,
    confirmPassword: false,
  });
  const [phoneErrorMessage, setPhoneErrorMessage] = useState('Ingresa el teléfono para el uso empresarial');
  const [submitting, setSubmitting] = useState(false);
  const [registrationStep, setRegistrationStep] = useState<RegisterStepKey>('profile');
  const [toast, setToast] = useState<ToastState>(null);
  const [circuloConfianza, setCirculoConfianza] = useState<{ message: string; isLocal: boolean } | null>(null);
  const [registrationPolicy, setRegistrationPolicy] = useState<RegistrationPolicy | null>(null);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [policyReloadKey, setPolicyReloadKey] = useState(0);
  const [pendingOutsideZone, setPendingOutsideZone] = useState<RegisterRequest | null>(null);
  const [outsideZoneOpen, setOutsideZoneOpen] = useState(false);
  const pendingRedirectRef = useRef('/app/home');
  const toastTimer = useRef<number | undefined>(undefined);
  const cardRef = useRef<HTMLElement>(null);

  const isBusinessUsage = context?.usageType === 'empresarial';
  const isCarrier = context?.role === 'transportista';
  const registrationSteps: RegisterStepKey[] = isCarrier
    ? ['profile', 'contact', 'vehicles', 'security']
    : ['profile', 'contact', 'security'];
  const currentStepIndex = registrationSteps.indexOf(registrationStep);
  const isLastStep = registrationStep === 'security';
  const companyRequired = isBusinessUsage;
  const phoneRequired = Boolean(isBusinessUsage || isCarrier);
  const phoneRequiredMessage = isBusinessUsage
    ? 'Ingresa el teléfono para el uso empresarial'
    : 'Ingresa el teléfono';
  const canAcceptLegal = acceptedLegalDocuments.terms && acceptedLegalDocuments.privacy;
  const strength = passwordStrength(password);
  const missingLegal = [
    !acceptedLegalDocuments.terms ? 'Términos y Condiciones' : '',
    !acceptedLegalDocuments.privacy ? 'Política de Privacidad' : '',
  ].filter(Boolean);
  const legalHint = missingLegal.length > 0
    ? `Debes aceptar: ${missingLegal.join(' y ')}.`
    : 'Términos y Privacidad validados. Ya puedes marcar la casilla.';

  useEffect(() => {
    document.body.classList.add('registro-page');
    return () => document.body.classList.remove('registro-page');
  }, []);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    let active = true;
    getCities('CO')
      .then(rows => {
        if (active) setCities(rows);
      })
      .catch(() => {
        if (active) setCities([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setPolicyLoading(true);
    setPolicyError(null);
    getRegistrationPolicy()
      .then(policy => {
        if (!active) return;
        setRegistrationPolicy(policy);
      })
      .catch(cause => {
        if (!active) return;
        setRegistrationPolicy(null);
        setPolicyError(
          cause instanceof Error
            ? cause.message
            : 'No fue posible consultar la política de registro',
        );
      })
      .finally(() => {
        if (active) setPolicyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [policyReloadKey]);

  useEffect(() => {
    if (!canAcceptLegal) {
      setAcceptedTerms(false);
    }
  }, [canAcceptLegal]);

  useEffect(() => {
    cardRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [registrationStep]);

  const showsStep = (step: RegisterStepKey) => registrationStep === step;

  const referralEmail = useMemo(() => {
    const raw = new URLSearchParams(location.search).get('invite_email')?.trim().toLowerCase() ?? '';
    return EMAIL_PATTERN.test(raw) ? raw : undefined;
  }, [location.search]);

  const showToast = (message: string, type: 'success' | 'error') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  };

  const clearError = (key: keyof typeof errors) => {
    setErrors(current => current[key] ? { ...current, [key]: false } : current);
  };

  const addressIsValid = () => {
    const value = address.trim();
    if (!value || !validateAddress(value).isValid) return false;
    return hasCompleteAddress(addressData) && formatStoredAddressValue(addressData) === value;
  };

  const addressNeedsStandardValidation = () => {
    const value = address.trim();
    return Boolean(value) && !addressIsValid();
  };

  const showAddressStandardWarning = () => {
    if (!addressNeedsStandardValidation()) return;
    setErrors(current => (current.address ? current : { ...current, address: true }));
    setAddressStandardWarningOpen(true);
  };

  const closeAddressStandardWarning = () => {
    setAddressStandardWarningOpen(false);
    window.setTimeout(() => document.getElementById('addressValidate')?.focus(), 0);
  };

  const editAddressAfterWarning = () => {
    setAddressStandardWarningOpen(false);
    window.setTimeout(() => document.getElementById('address')?.focus(), 0);
  };

  const openAddressValidationModal = () => {
    setAddressStandardWarningOpen(false);
    setAddressModalOpen(true);
  };

  const validateRegistrationStep = (step: RegisterStepKey): boolean => {
    if (step === 'profile') {
      const nextErrors = {
        fullName: fullName.trim().length < 2,
        email: !EMAIL_PATTERN.test(email.trim()),
        company: companyRequired && !company.trim(),
        address: !addressIsValid(),
      };
      setErrors(current => ({ ...current, ...nextErrors }));
      return !Object.values(nextErrors).some(Boolean);
    }
    if (step === 'contact') {
      const phoneIsInvalid = Boolean(phone.trim()) && !isValidPhone(phone);
      const phoneError = (phoneRequired && !phone.trim()) || phoneIsInvalid;
      if (phoneIsInvalid) setPhoneErrorMessage(PHONE_VALIDATION_MESSAGE);
      else if (phoneError) setPhoneErrorMessage(phoneRequiredMessage);
      setErrors(current => ({ ...current, phone: phoneError }));
      if (!registrationLocation) {
        document.getElementById('registerLocationRoot')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast(REGISTRATION_LOCATION_REQUIRED_MESSAGE, 'error');
        return false;
      }
      return !phoneError;
    }
    if (step === 'vehicles') {
      if (vehicles.length === 0) {
        showToast('Registra al menos un vehículo para crear tu cuenta de transportista.', 'error');
        return false;
      }
      return true;
    }
    const passwordError = password.length < 8;
    const confirmError = !confirmPassword || confirmPassword !== password;
    setErrors(current => ({ ...current, password: passwordError, confirmPassword: confirmError }));
    if (!canAcceptLegal) {
      showToast('Debes validar los Términos y la Política de Privacidad para continuar.', 'error');
      return false;
    }
    if (!acceptedTerms) {
      showToast('Debes aceptar la casilla de Términos y Condiciones y Política de Privacidad.', 'error');
      return false;
    }
    return !passwordError && !confirmError;
  };

  const goToNextRegistrationStep = () => {
    if (!validateRegistrationStep(registrationStep)) return;
    const next = registrationSteps[currentStepIndex + 1];
    if (next) setRegistrationStep(next);
  };

  const goBackRegistrationStep = () => {
    const previous = registrationSteps[currentStepIndex - 1];
    if (previous) setRegistrationStep(previous);
  };

  const validate = (): boolean => {
    const nextErrors = {
      fullName: fullName.trim().length < 2,
      email: !EMAIL_PATTERN.test(email.trim()),
      company: companyRequired && !company.trim(),
      address: !addressIsValid(),
      phone: (phoneRequired && !phone.trim()) || (Boolean(phone.trim()) && !isValidPhone(phone)),
      password: password.length < 8,
      confirmPassword: !confirmPassword || confirmPassword !== password,
    };
    if (phone.trim() && !isValidPhone(phone)) {
      setPhoneErrorMessage(PHONE_VALIDATION_MESSAGE);
    } else if (phoneRequired && !phone.trim()) {
      setPhoneErrorMessage(phoneRequiredMessage);
    }
    setErrors(nextErrors);
    return !Object.values(nextErrors).some(Boolean);
  };

  const sendRegistration = async (payload: RegisterRequest) => {
    setSubmitting(true);
    try {
      const session = await registroService.register(payload);
      playLienzoSound();
      const requiresValidation = session.user.requires_email_validation ?? IsDobleOptIn;
      const target = requiresValidation ? '/login' : '/app/home';
      const confianzaMessage = session.circulo_confianza_message?.trim();
      if (confianzaMessage) {
        pendingRedirectRef.current = target;
        setCirculoConfianza({
          message: confianzaMessage,
          isLocal: Boolean(session.user.islocal),
        });
        return;
      }
      navigate(target, { replace: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No fue posible crear la cuenta.';
      if (message.trim() === REGISTRATION_OUTSIDE_ZONE_MESSAGE) {
        setPendingOutsideZone(payload);
        setOutsideZoneOpen(true);
        return;
      }
      showToast(message, 'error');
      if (message.trim() === PHONE_ALREADY_EXISTS_MESSAGE) {
        setPhoneErrorMessage(PHONE_ALREADY_EXISTS_MESSAGE);
        setErrors(current => ({ ...current, phone: true }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmOutsideZoneRegistration = async () => {
    const payload = pendingOutsideZone;
    if (!payload || submitting) return;
    setOutsideZoneOpen(false);
    setPendingOutsideZone(null);
    await sendRegistration({ ...payload, confirm_outside_zone: true });
  };

  const cancelOutsideZoneRegistration = () => {
    if (submitting) return;
    setOutsideZoneOpen(false);
    setPendingOutsideZone(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isLastStep) {
      goToNextRegistrationStep();
      return;
    }
    setPhoneErrorMessage(phoneRequiredMessage);
    if (!validate()) {
      if (addressNeedsStandardValidation()) {
        setRegistrationStep('profile');
        setAddressStandardWarningOpen(true);
        return;
      }
      const profileInvalid = (
        fullName.trim().length < 2
        || !EMAIL_PATTERN.test(email.trim())
        || (companyRequired && !company.trim())
        || !addressIsValid()
      );
      const contactInvalid = (
        (phoneRequired && !phone.trim())
        || (Boolean(phone.trim()) && !isValidPhone(phone))
        || !registrationLocation
      );
      if (profileInvalid) {
        setRegistrationStep('profile');
      } else if (contactInvalid) {
        setRegistrationStep('contact');
      } else if (isCarrier && vehicles.length === 0) {
        setRegistrationStep('vehicles');
      }
      showToast('Revisa los campos marcados antes de continuar.', 'error');
      document.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (!acceptedTerms) {
      setRegistrationStep('security');
      showToast('Debes validar los Términos y la Política de Privacidad y aceptar la casilla para continuar.', 'error');
      return;
    }
    if (!registrationLocation) {
      setRegistrationStep('contact');
      document.getElementById('registerLocationRoot')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(REGISTRATION_LOCATION_REQUIRED_MESSAGE, 'error');
      return;
    }
    if (context?.role === 'transportista' && vehicles.length === 0) {
      setRegistrationStep('vehicles');
      document.getElementById('registerVehiclesRoot')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('Registra al menos un vehículo para crear tu cuenta de transportista.', 'error');
      return;
    }
    if (!context) return;

    const cleanPhone = sanitizePhoneInput(phone);
    const structuredAddress = addressData;
    if (!hasCompleteAddress(structuredAddress)) return;
    const matchedCity = cities.find(
      city => normalizeCityName(city.name) === normalizeCityName(structuredAddress.ciudad),
    );
    const payload: RegisterRequest = {
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: cleanPhone,
      company: company.trim(),
      address: formatStoredAddressValue(structuredAddress),
      role: context.role,
      usage_type: context.usageType,
      account_type: context.accountType,
      ...(matchedCity ? { city_id: matchedCity.id } : {}),
      password,
      terms_accepted: true,
      registration_location: registrationLocation,
      photo_data_url: photoDataUrl || undefined,
      vehicles: context.role === 'transportista' ? vehicles : undefined,
      referral_email: referralEmail && referralEmail !== email.trim().toLowerCase() ? referralEmail : undefined,
    };

    await sendRegistration(payload);
  };

  const continueAfterCirculoConfianza = () => {
    const target = pendingRedirectRef.current;
    setCirculoConfianza(null);
    navigate(target, { replace: true });
  };

  const acceptLegalDocument = (document: RegistroLegalDocument) => {
    setAcceptedLegalDocuments(current => (
      current[document] ? current : { ...current, [document]: true }
    ));
  };

  const closeAddressModal = () => {
    setAddressModalOpen(false);
    window.setTimeout(() => document.getElementById('addressValidate')?.focus(), 0);
  };

  if (policyLoading) {
    return (
      <>
        <RegistroThemeToggle onExit={() => navigate('/login')} />
        <RegistroPolicyNotice variant="loading" />
      </>
    );
  }

  if (policyError) {
    return (
      <>
        <RegistroThemeToggle onExit={() => navigate('/login')} />
        <RegistroPolicyNotice
          variant="error"
          message={policyError}
          onRetry={() => setPolicyReloadKey(current => current + 1)}
        />
      </>
    );
  }

  if (registrationPolicy?.is_guest && !referralEmail) {
    return (
      <>
        <RegistroThemeToggle onExit={() => navigate('/login')} />
        <RegistroPolicyNotice variant="invitation-required" />
      </>
    );
  }

  if (!context) {
    return (
      <>
        <RegistroThemeToggle onExit={() => navigate('/login')} />
        <RegistroAccessGate onContinue={setContext} />
      </>
    );
  }

  return (
    <>
      <RegistroThemeToggle onExit={() => navigate('/login')} />
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <main className="register-card" role="main" ref={cardRef}>
        <form id="registerForm" noValidate onSubmit={event => void submit(event)}>
          <div className="register-selection-row">
            <BrandLogoWithVersion wrapperClassName="logo corporate-brand" width={48} height={48} />
            <div className="register-selection-banner" id="registerSelectionBanner">
              <span className="register-selection-kicker">Perfil seleccionado</span>
              <strong id="registerSelectionTitle">{ROLE_LABELS[context.role]} · Uso {USAGE_LABELS[context.usageType]}</strong>
              <span className="register-selection-account">Tipo de cuenta: {ACCOUNT_LABELS[context.accountType]}</span>
            </div>
          </div>

          <nav
            className={`register-stepper${registrationSteps.length === 3 ? ' register-stepper--three' : ''}`}
            aria-label="Pasos del registro"
          >
            {registrationSteps.map((step, index) => {
              const stepNumber = index + 1;
              const state = registrationStep === step ? 'is-active' : index < currentStepIndex ? 'is-complete' : '';
              return (
                <div
                  className={`register-step ${state}`.trim()}
                  key={step}
                  aria-current={registrationStep === step ? 'step' : undefined}
                >
                  <span className="register-step-index" aria-hidden="true">
                    {index < currentStepIndex ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : stepNumber}
                  </span>
                  <span className="register-step-text">
                    <span className="register-step-kicker">Paso {stepNumber}</span>
                    <span className="register-step-label">{REGISTER_STEP_LABELS[step]}</span>
                  </span>
                </div>
              );
            })}
          </nav>

          {showsStep('profile') && (
            <>
          <div className="form-group">
            <FloatingField htmlFor="fullName" label="Nombre completo" hasValue={fullName.length > 0} hasIcon>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <input
                  type="text"
                  id="fullName"
                  className={`form-input${errors.fullName ? ' error' : ''}`}
                  placeholder="Juan Pérez"
                  autoComplete="name"
                  required
                  aria-invalid={errors.fullName}
                  value={fullName}
                  onChange={event => { setFullName(event.target.value); clearError('fullName'); }}
                />
              </div>
            </FloatingField>
            <div className={`error-message${errors.fullName ? ' visible' : ''}`} id="fullNameError">Ingresa tu nombre completo</div>
          </div>

          <div className="form-group">
            <FloatingField htmlFor="email" label="Correo electrónico" hasValue={email.length > 0} hasIcon>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
                <input
                  type="email"
                  id="email"
                  className={`form-input${errors.email ? ' error' : ''}`}
                  placeholder="tu@correo.com"
                  autoComplete="email"
                  required
                  aria-invalid={errors.email}
                  value={email}
                  onChange={event => { setEmail(event.target.value); clearError('email'); }}
                />
              </div>
            </FloatingField>
            <div className={`error-message${errors.email ? ' visible' : ''}`} id="emailError">Ingresa un correo electrónico válido</div>
          </div>

          <div className="form-group">
            <FloatingField
              htmlFor="company"
              label={(
                <>
                  Empresa{' '}
                  <span id="companyRequirement" style={{ color: 'var(--text-muted)', fontWeight: companyRequired ? 700 : 400 }}>
                    {companyRequired ? 'Obligatoria' : '(opcional)'}
                  </span>
                </>
              )}
              hasValue={company.length > 0}
              hasIcon
            >
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 21V9h6v12M9 12h.01M12 12h.01M15 12h.01M9 15h.01M12 15h.01M15 15h.01" />
                </svg>
                <input
                  type="text"
                  id="company"
                  className={`form-input input-with-icon${errors.company ? ' error' : ''}`}
                  placeholder="Nombre de tu empresa"
                  autoComplete="organization"
                  maxLength={160}
                  aria-invalid={errors.company}
                  value={company}
                  onChange={event => { setCompany(event.target.value); clearError('company'); }}
                />
              </div>
            </FloatingField>
            <div className={`error-message${errors.company ? ' visible' : ''}`} id="companyError">
              {isBusinessUsage ? 'Ingresa el nombre de la empresa para el uso empresarial' : 'Ingresa el nombre de la empresa'}
            </div>
          </div>

          <div className="form-group">
            <div className="address-field-row">
              <FloatingField
                htmlFor="address"
                label="Dirección (incluye ciudad y departamento)"
                hasValue={address.length > 0}
                hasIcon
              >
                <div className="input-wrapper">
                  <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <AddressAbbreviationInput
                    type="text"
                    id="address"
                    className={`form-input${errors.address ? ' error' : ''}`}
                    placeholder="Valida tu dirección con ciudad y departamento"
                    autoComplete="street-address"
                    maxLength={250}
                    required
                    aria-invalid={errors.address}
                    value={address}
                    onChange={event => { setAddress(event.target.value); setAddressData(null); clearError('address'); }}
                    onBlur={event => {
                      if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.id === 'addressValidate') return;
                      showAddressStandardWarning();
                    }}
                  />
                </div>
              </FloatingField>
              <button type="button" className="address-validate-btn" id="addressValidate" aria-label="Validar dirección" onClick={openAddressValidationModal}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </svg>
                Validar
              </button>
            </div>
            <div className={`error-message${errors.address ? ' visible' : ''}`} id="addressError">Valida una dirección válida con ciudad y departamento</div>
          </div>
            </>
          )}

          {showsStep('contact') && (
            <>
          <div id="registerLocationRoot">
            <RegistroUbicacion value={registrationLocation} onChange={setRegistrationLocation} />
          </div>

          <div className="form-group">
            <FloatingField
              htmlFor="phone"
              label={(
                <>
                  Teléfono{' '}
                  <span id="phoneRequirement" style={{ color: 'var(--text-muted)', fontWeight: phoneRequired ? 700 : 400 }}>
                    {phoneRequired ? 'Obligatorio' : '(opcional)'}
                  </span>
                </>
              )}
              hasValue={phone.length > 0}
              hasIcon
            >
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                <input
                  type="tel"
                  id="phone"
                  className={`form-input${errors.phone ? ' error' : ''}`}
                  placeholder="3001234567"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  aria-invalid={errors.phone}
                  value={phone}
                  onChange={event => { setPhone(sanitizePhoneInput(event.target.value)); clearError('phone'); setPhoneErrorMessage(phoneRequiredMessage); }}
                />
              </div>
            </FloatingField>
            <div className={`error-message${errors.phone ? ' visible' : ''}`} id="phoneError">{phoneErrorMessage}</div>
          </div>

          <div id="registerPhotoRoot">
            <RegistroFotoUsuario value={photoDataUrl} onChange={setPhotoDataUrl} />
          </div>
            </>
          )}

          {showsStep('vehicles') && (
            <div id="registerVehiclesRoot">
              <RegistroVehiculosTransportador vehicles={vehicles} onChange={setVehicles} />
            </div>
          )}

          {showsStep('security') && (
            <>
          <div className="form-group">
            <FloatingField htmlFor="password" label="Contraseña" hasValue={password.length > 0} hasIcon>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  className={`form-input${errors.password ? ' error' : ''}`}
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  required
                  style={{ paddingRight: 44 }}
                  aria-invalid={errors.password}
                  value={password}
                  onChange={event => {
                    const value = event.target.value;
                    setPassword(value);
                    clearError('password');
                    if (confirmPassword) {
                      setErrors(current => ({ ...current, confirmPassword: confirmPassword !== value }));
                    }
                  }}
                />
                <button type="button" className="password-toggle" id="togglePassword" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(value => !value)}>
                  {showPassword ? (
                    <svg id="eyeIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg id="eyeIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </FloatingField>
            <div className="password-strength" id="passwordStrength">
              {[0, 1, 2, 3].map(index => (
                <div
                  key={index}
                  className={`strength-bar${index < strength ? ` active ${strength <= 1 ? 'weak' : strength <= 2 ? 'medium' : 'strong'}` : ''}`}
                  id={`strength${index + 1}`}
                />
              ))}
            </div>
            <div className={`strength-text${password ? strength <= 1 ? ' weak' : strength <= 2 ? ' medium' : ' strong' : ''}`} id="strengthText">
              {password ? passwordStrengthLabel(strength) : ''}
            </div>
            <div className={`error-message${errors.password ? ' visible' : ''}`} id="passwordError">La contraseña debe tener al menos 8 caracteres</div>
          </div>

          <div className="form-group">
            <FloatingField htmlFor="confirmPassword" label="Confirmar contraseña" hasValue={confirmPassword.length > 0} hasIcon>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  id="confirmPassword"
                  className={`form-input${errors.confirmPassword ? ' error' : ''}`}
                  placeholder="Repite tu contraseña"
                  autoComplete="new-password"
                  required
                  style={{ paddingRight: 44 }}
                  aria-invalid={errors.confirmPassword}
                  value={confirmPassword}
                  onChange={event => {
                    const value = event.target.value;
                    setConfirmPassword(value);
                    setErrors(current => ({ ...current, confirmPassword: Boolean(value) && value !== password }));
                  }}
                />
                <button type="button" className="password-toggle" id="toggleConfirmPassword" aria-label={showConfirmPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowConfirmPassword(value => !value)}>
                  {showConfirmPassword ? (
                    <svg id="eyeIconConfirm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg id="eyeIconConfirm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </FloatingField>
            <div className={`error-message${errors.confirmPassword ? ' visible' : ''}`} id="confirmPasswordError">Las contraseñas no coinciden</div>
          </div>

          <label className={`checkbox-wrapper legal-checkbox${canAcceptLegal ? ' is-legal-ready' : ' legal-locked'}`}>
            <input
              type="checkbox"
              id="terms"
              required
              aria-disabled={!canAcceptLegal}
              aria-describedby="legalValidationHint"
              checked={acceptedTerms}
              onClick={event => {
                if (canAcceptLegal) return;
                event.preventDefault();
                setLegalAcceptanceWarningOpen(true);
              }}
              onChange={event => {
                if (!canAcceptLegal) return;
                setAcceptedTerms(event.target.checked);
              }}
            />
            <span className="checkmark">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span className="checkbox-text">
              <span className="checkbox-text-label">Acepto los</span>
              <button
                type="button"
                id="termsLink"
                className={`legal-doc-btn${acceptedLegalDocuments.terms ? ' is-accepted' : ' is-pending'}`}
                aria-pressed={acceptedLegalDocuments.terms}
                onClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpenLegalDocument('terms');
                }}
              >
                <span>Términos y Condiciones</span>
                <span className="legal-doc-check" aria-hidden="true">
                  {acceptedLegalDocuments.terms && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
              </button>
              <span className="checkbox-text-label">y la</span>
              <button
                type="button"
                id="privacyLink"
                className={`legal-doc-btn${acceptedLegalDocuments.privacy ? ' is-accepted' : ' is-pending'}`}
                aria-pressed={acceptedLegalDocuments.privacy}
                onClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpenLegalDocument('privacy');
                }}
              >
                <span>Política de Privacidad</span>
                <span className="legal-doc-check" aria-hidden="true">
                  {acceptedLegalDocuments.privacy && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
              </button>
              {isCarrier && <span className="checkbox-text-label">, y el resto de controles.</span>}
            </span>
          </label>
          <p className={`legal-validation-hint${canAcceptLegal ? ' is-complete' : ''}`} id="legalValidationHint" role="status" aria-live="polite">
            {legalHint}
          </p>
            </>
          )}

          <div className="register-step-actions">
            {currentStepIndex > 0 && (
              <button type="button" className="btn register-step-back" id="registerBackBtn" aria-label="Atrás" onClick={goBackRegistrationStep}>
                &lt;
              </button>
            )}
            {isLastStep ? (
              <button key="submit" type="submit" className={`btn btn-primary${submitting ? ' loading' : ''}`} id="submitBtn" disabled={submitting}>
                <span className="btn-text">Crear cuenta</span>
                <div className="spinner" />
              </button>
            ) : (
              <button
                key="continue"
                type="button"
                className="btn btn-primary"
                id="registerContinueBtn"
                onClick={event => {
                  event.preventDefault();
                  goToNextRegistrationStep();
                }}
              >
                <span className="btn-text">Continuar</span>
              </button>
            )}
          </div>
        </form>

        <div className="footer">
          ¿Ya tienes cuenta? <Link to="/login" id="loginLink">Iniciar sesión</Link>
        </div>

        <div className="security-badge">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>Conexión segura y encriptada</span>
        </div>
      </main>

      <AddressStandardWarning
        open={addressStandardWarningOpen}
        onClose={closeAddressStandardWarning}
        onCorrect={editAddressAfterWarning}
        onValidate={openAddressValidationModal}
      />

      <LegalAcceptanceModal
        open={legalAcceptanceWarningOpen}
        message="Es necesario aceptar los Términos y Condiciones y Política de Privacidad"
        onClose={() => setLegalAcceptanceWarningOpen(false)}
      />

      <CirculoConfianzaModal
        open={Boolean(circuloConfianza)}
        message={circuloConfianza?.message ?? ''}
        isLocal={Boolean(circuloConfianza?.isLocal)}
        onContinue={continueAfterCirculoConfianza}
      />

      <RegistroFueraZonaModal
        open={outsideZoneOpen}
        submitting={submitting}
        onCancel={cancelOutsideZoneRegistration}
        onConfirm={() => void confirmOutsideZoneRegistration()}
      />

      {addressModalOpen && (
        <AddressModal
          open
          targetLabel="residencia"
          initialValue={addressData ?? parseAddressValue(address) ?? undefined}
          onClose={closeAddressModal}
          onValidated={(value: AddressValue) => {
            setAddress(formatStoredAddressValue(value));
            setAddressData(value);
            clearError('address');
            setAddressStandardWarningOpen(false);
            closeAddressModal();
          }}
        />
      )}
      {openLegalDocument === 'terms' && (
        <Terms
          accepted={acceptedLegalDocuments.terms}
          onAccepted={() => acceptLegalDocument('terms')}
          onClose={() => setOpenLegalDocument(null)}
        />
      )}
      {openLegalDocument === 'privacy' && (
        <Privacy
          accepted={acceptedLegalDocuments.privacy}
          onAccepted={() => acceptLegalDocument('privacy')}
          onClose={() => setOpenLegalDocument(null)}
        />
      )}
    </>
  );
}
