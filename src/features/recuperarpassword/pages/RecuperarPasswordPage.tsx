import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  requestPasswordReset,
  resetPassword,
  validatePasswordResetToken,
} from '../../../services/auth';
import FloatingField from '../../../shared/components/FloatingField';
import './recover-password.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export default function RecuperarPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();
  const isResetMode = Boolean(token);

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState('');
  const [checkingToken, setCheckingToken] = useState(isResetMode);
  const [tokenValid, setTokenValid] = useState(!isResetMode);
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (!isResetMode) {
      setCheckingToken(false);
      setTokenValid(true);
      return;
    }
    let active = true;
    setCheckingToken(true);
    validatePasswordResetToken(token)
      .then(valid => {
        if (active) setTokenValid(valid);
      })
      .catch(() => {
        if (active) setTokenValid(false);
      })
      .finally(() => {
        if (active) setCheckingToken(false);
      });
    return () => {
      active = false;
    };
  }, [isResetMode, token]);

  const showToast = (message: string, type: ToastType) => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  };

  const requirementsMet = Object.values(REQUIREMENTS).every(check => check(newPassword));
  const passwordsMatch = newPassword === confirmPassword && confirmPassword.length > 0;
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

  const submitResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleaned)) {
      setEmailError(true);
      showToast('Ingresa un correo electrónico válido', 'error');
      return;
    }
    setEmailError(false);
    setSubmitting(true);
    setSentMessage('');
    try {
      const result = await requestPasswordReset(cleaned);
      setSentMessage(result.message);
      showToast('Solicitud enviada', 'success');
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'No fue posible solicitar el restablecimiento',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!requirementsMet || !passwordsMatch || submitting) {
      showToast('Revisa los requisitos de seguridad y la confirmación', 'error');
      return;
    }
    setSubmitting(true);
    setConfirmError(false);
    try {
      await resetPassword(token, newPassword);
      showToast('Contraseña actualizada correctamente', 'success');
      setNewPassword('');
      setConfirmPassword('');
      navigate('/login', {
        replace: true,
        state: {
          notice: 'Contraseña actualizada correctamente. Inicia sesión con tu nueva contraseña.',
          noticeType: 'success',
        },
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No fue posible actualizar la contraseña';
      showToast(message, 'error');
      if (/no es v[aá]lido|venci[oó]|utilizado/i.test(message)) {
        setTokenValid(false);
      }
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
            <img className="corporate-logo" src="/logo-logistica-pin-rojo.svg" width="48" height="48" alt="Envío Fácil" />
          </div>
        </div>

        {checkingToken ? (
          <div className="recovery-state">
            <h1>Validando enlace…</h1>
            <p>Estamos verificando que el enlace de recuperación sea válido.</p>
          </div>
        ) : isResetMode && !tokenValid ? (
          <>
            <header className="header">
              <h1>Enlace no válido</h1>
              <p>El enlace de restablecimiento no es válido, ya fue utilizado o venció.</p>
            </header>
            <div className="recovery-info error">
              Solicita un nuevo enlace de recuperación para continuar.
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/recuperar-password', { replace: true })}
            >
              <span className="btn-text">Solicitar nuevo enlace</span>
            </button>
          </>
        ) : isResetMode ? (
          <>
            <header className="header">
              <h1>Restablecer contraseña</h1>
              <p>Crea una nueva contraseña segura para tu cuenta</p>
            </header>

            <form id="resetPasswordForm" noValidate onSubmit={submitNewPassword}>
              <div className="form-group">
                <FloatingField
                  htmlFor="resetNewPassword"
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
                      id="resetNewPassword"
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
                  htmlFor="resetConfirmPassword"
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
                      id="resetConfirmPassword"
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

              <button
                type="submit"
                className={`btn btn-primary${submitting ? ' loading' : ''}`}
                id="resetPasswordBtn"
                disabled={!requirementsMet || !passwordsMatch || submitting}
              >
                <span className="btn-text">Restablecer contraseña</span>
                <div className="spinner" />
              </button>
            </form>
          </>
        ) : (
          <>
            <header className="header">
              <h1>Recuperar contraseña</h1>
              <p>Te enviaremos un enlace seguro para restablecer tu contraseña</p>
            </header>

            <form id="forgotPasswordForm" noValidate onSubmit={submitResetRequest}>
              <div className="form-group">
                <FloatingField
                  htmlFor="forgotEmail"
                  label={<>Correo electrónico <span className="required">*</span></>}
                  hasValue={email.length > 0}
                  hasIcon
                >
                  <div className="input-wrapper">
                    <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                    <input
                      type="email"
                      id="forgotEmail"
                      className={`form-input input-with-icon${emailError ? ' error' : ''}`}
                      placeholder="tu@correo.com"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={event => {
                        setEmail(event.target.value);
                        setEmailError(false);
                      }}
                    />
                  </div>
                </FloatingField>
                <div className={`error-message${emailError ? ' visible' : ''}`} id="forgotEmailError">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>Ingresa un correo electrónico válido</span>
                </div>
              </div>

              {sentMessage && (
                <div className="recovery-info success" role="status">
                  {sentMessage}
                </div>
              )}

              <button
                type="submit"
                className={`btn btn-primary${submitting ? ' loading' : ''}`}
                id="sendResetLinkBtn"
                disabled={submitting}
              >
                <span className="btn-text">Enviar enlace de recuperación</span>
                <div className="spinner" />
              </button>
            </form>
          </>
        )}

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
