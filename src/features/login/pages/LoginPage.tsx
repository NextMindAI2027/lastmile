import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { EMAIL_NOT_VERIFIED_MESSAGE } from '../../../app/parameters';
import { isProfileSelectionChallenge, type ProfileSelectionChallenge } from '../../../services/auth';
import EmailNotVerifiedModal from '../components/EmailNotVerifiedModal';
import ProfileSelectionModal from '../components/ProfileSelectionModal';
import FloatingField from '../../../shared/components/FloatingField';
import RegistroThemeToggle from '../../registro/components/RegistroThemeToggle';
import { loginService } from '../services/login.service';
import { APP_VERSION } from '../../../utils/version';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function landingPath(user: { is_admin?: boolean; role?: string }): string {
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'administrador') return '/paneladmin';
  if (role) return '/app/home';
  return user.is_admin ? '/paneladmin' : '/app/home';
}

type ToastType = 'success' | 'error' | 'info';
type ToastState = {
  message: string;
  type: ToastType;
} | null;

type Props = {
  embedded?: boolean;
};

export default function LoginPage({ embedded = false }: Props = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [challenge, setChallenge] = useState<ProfileSelectionChallenge | null>(null);
  const [notVerifiedOpen, setNotVerifiedOpen] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('auth-login-page');
    return () => document.body.classList.remove('auth-login-page');
  }, [embedded]);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  const showToast = (message: string, type: ToastType) => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    const state = location.state as { notice?: string; noticeType?: ToastType } | null;
    if (!state?.notice) return;
    showToast(state.notice, state.noticeType ?? 'error');
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location, navigate]);

  useEffect(() => {
    const confirmation = searchParams.get('confirmacion');
    const registration = searchParams.get('registro');
    if (!confirmation && !registration) return;
    if (confirmation === 'ok') {
      showToast('Correo electrónico confirmado correctamente', 'success');
    } else if (confirmation === 'invalido') {
      showToast('El enlace de confirmación no es válido o venció', 'error');
    } else if (registration === 'cancelado') {
      showToast('El registro fue cancelado', 'info');
    } else if (registration === 'ya_confirmado') {
      showToast('Tu correo ya estaba confirmado', 'info');
    } else if (registration === 'invalido') {
      showToast('El enlace de cancelación no es válido o venció', 'error');
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const updateEmail = (value: string) => {
    setEmail(value);
    setEmailError(Boolean(value) && !EMAIL_PATTERN.test(value));
  };

  const updatePassword = (value: string) => {
    setPassword(value);
    setPasswordError(value.length > 0 && value.length < 6);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validEmail = EMAIL_PATTERN.test(email);
    const validPassword = password.length >= 6;
    setEmailError(!validEmail);
    setPasswordError(!validPassword);
    if (!validEmail || !validPassword) {
      showToast('Por favor, revisa los campos', 'error');
      return;
    }

    setLoading(true);
    try {
      const result = await loginService.authenticate(email.trim(), password);
      if (isProfileSelectionChallenge(result)) {
        setChallenge(result);
        return;
      }
      navigate(landingPath(result.user), { replace: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No fue posible iniciar sesión';
      if (message.trim() === EMAIL_NOT_VERIFIED_MESSAGE) {
        setNotVerifiedOpen(true);
      } else {
        showToast(message, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <RegistroThemeToggle />
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <main className="login-card" role="main">
        <header className="header">
          <div className="login-title-row">
            <BrandLogoWithVersion wrapperClassName="logo corporate-brand" width={48} height={48} />
            <h1>BIENVENIDO</h1>
          </div>
          <p>
            Inicia sesión{' '}
            <BrandNameWithTooltip>
              <span style={{ color: 'blue' }}>Envío</span>&nbsp;<span style={{ color: 'red' }}>Fácil</span>
            </BrandNameWithTooltip>
          </p>
        </header>

        <form id="loginForm" noValidate onSubmit={event => void submit(event)}>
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
                  className={`form-input input-with-icon${emailError ? ' error' : ''}`}
                  placeholder="tu@correo.com"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={event => updateEmail(event.target.value)}
                />
              </div>
            </FloatingField>
            <div className={`error-message${emailError ? ' visible' : ''}`} id="emailError">
              Ingresa un correo electrónico válido
            </div>
          </div>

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
                  className={`form-input input-with-icon${passwordError ? ' error' : ''}`}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  style={{ paddingRight: 44 }}
                  value={password}
                  onChange={event => updatePassword(event.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  id="togglePassword"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword(current => !current)}
                >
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
            <div className={`error-message${passwordError ? ' visible' : ''}`} id="passwordError">
              La contraseña debe tener al menos 6 caracteres
            </div>
          </div>

          <div className="form-options">
            <label className="checkbox-wrapper">
              <input
                type="checkbox"
                id="remember"
                checked={remember}
                onChange={event => setRemember(event.target.checked)}
              />
              <span className="checkmark">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              <span>Recordarme</span>
            </label>
            <Link to="/recuperar-password" className="forgot-link" id="forgotPasswordLink">¿Olvidaste tu contraseña?</Link>
          </div>

          <button type="submit" className={`btn btn-primary${loading ? ' loading' : ''}`} id="submitBtn" disabled={loading}>
            <span className="btn-text">Iniciar Sesión</span>
            <div className="spinner" />
          </button>
        </form>

        <div className="footer">
          ¿No tienes cuenta? <Link to="/registro" id="registerLink">Registrarse</Link>
        </div>

        <div className="security-badge">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>Conexión segura y encriptada</span>
        </div>

        <div className="app-version" id="loginVersion">Versión {APP_VERSION}</div>
      </main>

      {challenge && (
        <ProfileSelectionModal
          profiles={challenge.profiles}
          onCancel={() => setChallenge(null)}
          onSelect={async profileId => {
            try {
              const session = await loginService.selectProfile(challenge.selection_token, profileId);
              navigate(landingPath(session.user), { replace: true });
            } catch (cause) {
              setChallenge(null);
              const message = cause instanceof Error ? cause.message : 'No fue posible seleccionar el perfil';
              if (message.trim() === EMAIL_NOT_VERIFIED_MESSAGE) {
                setNotVerifiedOpen(true);
              } else {
                showToast(message, 'error');
              }
            }
          }}
        />
      )}

      {notVerifiedOpen && (
        <EmailNotVerifiedModal onClose={() => setNotVerifiedOpen(false)} />
      )}
    </>
  );
}
