import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { changePassword, clearSession, getSession } from '../../../services/auth';
import FloatingField from '../../../shared/components/FloatingField';

const REQUIREMENTS = {
  length: (value: string) => value.length >= 8,
  uppercase: (value: string) => /[A-Z]/.test(value),
  lowercase: (value: string) => /[a-z]/.test(value),
  number: (value: string) => /\d/.test(value),
  special: (value: string) => /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/`~';]/.test(value),
};

type RequirementKey = keyof typeof REQUIREMENTS;
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

const REQUIREMENT_LABELS: Record<RequirementKey, string> = {
  length: 'Mínimo 8 caracteres',
  uppercase: 'Al menos una letra mayúscula',
  lowercase: 'Al menos una letra minúscula',
  number: 'Al menos un número',
  special: 'Al menos un carácter especial (!@#$%)',
};

function scorePassword(value: string): number {
  return Math.min(Object.values(REQUIREMENTS).filter(check => check(value)).length, 5);
}

export default function CambioClavePage() {
  const session = getSession();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [currentError, setCurrentError] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const navigate = useNavigate();

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  const showToast = (message: string, type: ToastType) => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  };

  const requirementsMet = Object.values(REQUIREMENTS).every(check => check(newPassword));
  const passwordsMatch = newPassword === confirmPassword && confirmPassword.length > 0;
  const canSubmit = currentPassword.length >= 6 && requirementsMet && passwordsMatch && !submitting;
  const score = scorePassword(newPassword);
  const strengthClass = score <= 2 ? 'weak' : score <= 3 ? 'medium' : 'strong';
  const strengthLabel = newPassword.length === 0
    ? ''
    : score <= 2
      ? '⚠️ Contraseña débil'
      : score <= 3
        ? '⚡ Contraseña aceptable'
        : score === 4
          ? '✓ Contraseña fuerte'
          : '🛡️ Contraseña muy segura';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      showToast('Por favor, completa todos los campos correctamente', 'error');
      return;
    }
    if (!session) {
      showToast('Inicia sesión para cambiar tu contraseña', 'error');
      return;
    }

    setSubmitting(true);
    setCurrentError(false);
    try {
      await changePassword(session, currentPassword, newPassword);
      showToast('✅ Contraseña actualizada. Inicia sesión nuevamente.', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setConfirmError(false);
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      clearSession();
      window.setTimeout(() => navigate('/login', { replace: true }), 1200);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No fue posible actualizar la contraseña';
      if (message.toLocaleLowerCase('es').includes('actual')) {
        setCurrentError(true);
      }
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleIcon = (visible: boolean) => visible ? (
    <svg className="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg className="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );

  return (
    <>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <main className="password-card" role="main">
        <div className="logo-wrapper">
          <div className="logo corporate-brand" aria-label="Logo de la empresa">
            <img className="corporate-logo" src="/logo-logistica-pin-rojo.svg" width="48" height="48" alt="Logística Última Milla" />
          </div>
        </div>

        <header className="header">
          <h1>Cambiar contraseña</h1>
          <p>Actualiza tu contraseña para mantener tu cuenta segura</p>
        </header>

        <div className="user-banner">
          <div className="user-banner-avatar">
            {session?.user.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'US'}
          </div>
          <div className="user-banner-info">
            <div className="user-banner-name">{session?.user.name || 'Usuario'}</div>
            <div className="user-banner-email">{session?.user.email || '—'}</div>
          </div>
          <span className="user-banner-badge">Verificado</span>
        </div>

        <form id="passwordForm" noValidate onSubmit={submit}>
          <div className="form-group">
            <FloatingField
              htmlFor="currentPassword"
              label={<>Contraseña actual <span className="required">*</span></>}
              hasValue={currentPassword.length > 0}
              hasIcon
            >
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  type={showCurrent ? 'text' : 'password'}
                  id="currentPassword"
                  className={`form-input${currentError ? ' error' : ''}`}
                  placeholder="Ingresa tu contraseña actual"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={event => {
                    setCurrentPassword(event.target.value);
                    setCurrentError(false);
                  }}
                  onBlur={() => setCurrentError(currentPassword.length > 0 && currentPassword.length < 6)}
                />
                <button type="button" className="password-toggle" aria-label={showCurrent ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowCurrent(value => !value)}>
                  {toggleIcon(showCurrent)}
                </button>
              </div>
            </FloatingField>
            <div className={`error-message${currentError ? ' visible' : ''}`} id="currentPasswordError">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>La contraseña actual es incorrecta</span>
            </div>
          </div>

          <div className="form-group">
            <FloatingField
              htmlFor="newPassword"
              label={<>Nueva contraseña <span className="required">*</span></>}
              hasValue={newPassword.length > 0}
              hasIcon
            >
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <input
                  type={showNew ? 'text' : 'password'}
                  id="newPassword"
                  className="form-input"
                  placeholder="Crea una nueva contraseña segura"
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={event => {
                    const value = event.target.value;
                    setNewPassword(value);
                    if (confirmPassword) setConfirmError(confirmPassword !== value);
                  }}
                />
                <button type="button" className="password-toggle" aria-label={showNew ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowNew(value => !value)}>
                  {toggleIcon(showNew)}
                </button>
              </div>
            </FloatingField>

            <div className="password-strength" id="passwordStrength">
              {[0, 1, 2, 3].map(index => (
                <div key={index} className={`strength-bar${index < score ? ` active ${strengthClass}` : ''}`} />
              ))}
            </div>
            <div className={`strength-text${newPassword ? ` ${strengthClass}` : ''}`} id="strengthText">{strengthLabel}</div>

            <div className="requirements" id="requirements">
              <div className="requirements-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
                Requisitos de seguridad
              </div>
              <div className="requirements-list">
                {(Object.keys(REQUIREMENTS) as RequirementKey[]).map(key => (
                  <div key={key} className={`requirement-item${REQUIREMENTS[key](newPassword) ? ' valid' : ''}`} data-req={key}>
                    <span className="requirement-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                    <span>{REQUIREMENT_LABELS[key]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="form-group">
            <FloatingField
              htmlFor="confirmPassword"
              label={<>Confirmar nueva contraseña <span className="required">*</span></>}
              hasValue={confirmPassword.length > 0}
              hasIcon
            >
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <polyline points="9 12 11 14 15 10" />
                </svg>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  id="confirmPassword"
                  className={`form-input${confirmError ? ' error' : ''}${passwordsMatch ? ' success' : ''}`}
                  placeholder="Repite la nueva contraseña"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={event => {
                    const value = event.target.value;
                    setConfirmPassword(value);
                    setConfirmError(value.length > 0 && value !== newPassword);
                  }}
                />
                <button type="button" className="password-toggle" aria-label={showConfirm ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowConfirm(value => !value)}>
                  {toggleIcon(showConfirm)}
                </button>
              </div>
            </FloatingField>
            <div className={`error-message${confirmError ? ' visible' : ''}`} id="confirmPasswordError">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>Las contraseñas no coinciden</span>
            </div>
          </div>

          <button type="submit" className={`btn btn-primary${submitting ? ' loading' : ''}`} id="submitBtn" disabled={!canSubmit}>
            <span className="btn-text">Actualizar contraseña</span>
            <svg className="btn-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <div className="spinner" />
          </button>
        </form>

        <div className="footer">
          <Link to="/login" id="backToLogin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Volver al inicio de sesión
          </Link>
        </div>

        <div className="security-badge">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>Conexión segura y encriptada</span>
        </div>
      </main>
    </>
  );
}
