import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LOGOUT_SUMMARY_KEY } from '../../../services/auth';

type LogoutSummary = {
  user?: { name?: string; email?: string };
  signedInAt?: string;
  signedOutAt?: string;
  managedShipments?: number;
  transactions?: number;
  device?: string;
};

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '--';
}

function formatDateTime(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDuration(start?: string, end?: string): string {
  if (!start || !end) return '—';
  const elapsedMinutes = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
  return `${Math.floor(elapsedMinutes / 60)}h ${elapsedMinutes % 60}m`;
}

export default function CierreSesionPage() {
  const navigate = useNavigate();
  const [summary] = useState<LogoutSummary>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(LOGOUT_SUMMARY_KEY) || '{}') as LogoutSummary;
    } catch {
      return {};
    }
  });
  const [toast, setToast] = useState<{ message: string; type: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    document.body.classList.add('auth-logout-page');
    return () => document.body.classList.remove('auth-logout-page');
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setToast({ message: 'Sesión cerrada exitosamente', type: 'success' });
      toastTimer.current = window.setTimeout(() => setToast(null), 3000);
    }, 600);
    sessionStorage.removeItem(LOGOUT_SUMMARY_KEY);
    return () => {
      window.clearTimeout(timer);
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const userName = summary.user?.name || 'Usuario';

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

      <main className="logout-card" role="main">
        <div className="logo-wrapper">
          <div className="logo corporate-brand" aria-label="Logo de la empresa">
            <img className="corporate-logo" src="/logo-logistica-pin-rojo.svg" width="48" height="48" alt="Logística Última Milla" />
          </div>
          <div className="logout-badge" aria-label="Sesión cerrada">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
        </div>

        <header className="header">
          <div className="header-title">
            <img className="header-logo" src="/logo-logistica-pin-rojo.svg" width="36" height="36" alt="Logística Última Milla" />
            <h1>¡Hasta pronto BYE!</h1>
          </div>
          <p>Tu sesión ha sido cerrada de forma segura</p>
        </header>

        <div className="user-banner">
          <div className="user-banner-avatar">{initials(userName)}</div>
          <div className="user-banner-info">
            <div className="user-banner-name">{userName}</div>
            <div className="user-banner-email">{summary.user?.email || '—'}</div>
          </div>
          <div className="user-banner-status">
            <span className="dot" />
            <span>Desconectado</span>
          </div>
        </div>

        <div className="session-summary">
          <div className="session-summary-title">
            <span className="icon">📊</span>
            <span>Resumen de tu sesión</span>
          </div>

          <div className="session-stats">
            <div className="session-stat">
              <div className="session-stat-value">{formatDuration(summary.signedInAt, summary.signedOutAt)}</div>
              <div className="session-stat-label">Tiempo conectado</div>
            </div>
            <div className="session-stat">
              <div className="session-stat-value">{summary.managedShipments ?? 0}</div>
              <div className="session-stat-label">Paquetes gestionados</div>
            </div>
            <div className="session-stat">
              <div className="session-stat-value">{summary.transactions ?? 0}</div>
              <div className="session-stat-label">Transacciones</div>
            </div>
          </div>

          <div className="session-info">
            <div className="session-info-row">
              <span className="session-info-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Inicio de sesión</span>
              </span>
              <span className="session-info-value">{formatDateTime(summary.signedInAt)}</span>
            </div>
            <div className="session-info-row">
              <span className="session-info-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Cierre de sesión</span>
              </span>
              <span className="session-info-value">{formatDateTime(summary.signedOutAt)}</span>
            </div>
            <div className="session-info-row">
              <span className="session-info-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
                <span>Dispositivo</span>
              </span>
              <span className="session-info-value">{summary.device || '—'}</span>
            </div>
          </div>
        </div>

        <div className="security-info">
          <div className="security-info-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>Sesión protegida</span>
          </div>
          <div className="security-info-list">
            <div className="security-info-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Todas las transacciones han sido <strong>registradas en blockchain</strong></span>
            </div>
            <div className="security-info-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Tokens de sesión <strong>invalidados correctamente</strong></span>
            </div>
            <div className="security-info-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Conexión cifrada <strong>finalizada</strong></span>
            </div>
          </div>
        </div>

        <button type="button" className="btn btn-primary" id="loginAgainBtn" onClick={() => navigate('/login', { replace: true })}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <polyline points="10 17 15 12 10 7" />
            <line x1="15" y1="12" x2="3" y2="12" />
          </svg>
          <span>Iniciar sesión nuevamente</span>
        </button>

        <div className="divider">O</div>

        <div className="footer">
          <p style={{ fontSize: '0.72rem', marginTop: 4 }}>© 2025 Envío Fácil. Todos los derechos reservados.</p>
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
