import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RegisterRequest, UsageType } from '../../../services/auth';
import PresentacionPage from '../../presentacion/pages/PresentacionPage';
import './registro-access-gate.css';

type RegisterRole = RegisterRequest['role'];

export interface RegistrationContext {
  role: RegisterRole;
  usageType: UsageType;
  accountType: 'freemium' | 'premium';
}

interface RegistroAccessGateProps {
  onContinue: (context: RegistrationContext) => void;
  onBack: () => void;
}

const roles: Array<{
  role: RegisterRole;
  title: string;
  description: string;
  accent: string;
}> = [
  {
    role: 'remitente',
    title: 'Remitente',
    description: 'Publica envíos, recibe ofertas y hace seguimiento a cada entrega.',
    accent: 'indigo',
  },
  {
    role: 'transportista',
    title: 'Transportista',
    description: 'Encuentra cargas, presenta ofertas y gestiona recogidas y entregas.',
    accent: 'cyan',
  },
  {
    role: 'receptor',
    title: 'Receptor',
    description: 'Consulta paquetes asignados, verifica su estado y confirma la recepción.',
    accent: 'emerald',
  },
];

function RoleIcon({ role }: { role: RegisterRole }) {
  if (role === 'transportista') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6h11v11H3zM14 10h4l3 3v4h-7" />
        <circle cx="7" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </svg>
    );
  }
  if (role === 'receptor') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <path d="M9 21v-7h6v7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21 8-9-5-9 5 9 5z" />
      <path d="m3 8 9 5 9-5M3 12l9 5 9-5M3 16l9 5 9-5" />
    </svg>
  );
}

export default function RegistroAccessGate({ onContinue, onBack }: RegistroAccessGateProps) {
  const [selectedRole, setSelectedRole] = useState<RegisterRole | null>(null);
  const [premium, setPremium] = useState(false);
  const [showPresentation, setShowPresentation] = useState(false);
  const gateRef = useRef<HTMLDivElement>(null);
  const closePresentationRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showPresentation) return;

    const gate = gateRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    gate?.setAttribute('inert', '');
    closePresentationRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setShowPresentation(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      gate?.removeAttribute('inert');
      previousFocus?.focus();
    };
  }, [showPresentation]);

  const chooseUsage = (role: RegisterRole, usageType: UsageType) => {
    onContinue({
      role,
      usageType,
      accountType: premium ? 'premium' : 'freemium',
    });
  };

  return createPortal(
    <div ref={gateRef} className="registro-gate">
      <header className="registro-gate-header">
        <div className="registro-gate-brand">
          <span className="registro-gate-logo corporate-brand" aria-hidden="true">
            <img className="corporate-logo" src="/logo-logistica-pin-rojo.svg" width="32" height="32" alt="Logística Última Milla" />
          </span>
          <div>
            <strong>Envío Fácil</strong>
            <span>Configura tu nuevo perfil</span>
          </div>
        </div>
        <div className="registro-gate-header-actions">
          <button
            type="button"
            className="registro-gate-presentation"
            onClick={() => setShowPresentation(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="13" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            Presentación
          </button>
          <button type="button" className="registro-gate-back" onClick={onBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
            Volver al inicio de sesión
          </button>
        </div>
      </header>

      <main className="registro-gate-main">
        <div className="registro-gate-intro">
          <span className="registro-gate-eyebrow">Paso 1 de 2</span>
          <h1>Elige tu rol y cómo vas a usar la plataforma</h1>
          <p>
            Selecciona uno de los tres perfiles y luego el tipo de uso. El formulario de registro se
            habilitará con esa configuración.
          </p>
        </div>

        <label className={`registro-gate-premium${premium ? ' selected' : ''}`}>
          <input
            type="checkbox"
            checked={premium}
            onChange={event => setPremium(event.target.checked)}
          />
          <span className="registro-gate-premium-copy">
            <strong>Cuenta Premium</strong>
            <small>Marca esta opción si deseas una cuenta con tarifas y servicios premium.</small>
          </span>
          <span className="registro-gate-premium-state">{premium ? 'Premium' : 'Freemium'}</span>
        </label>

        <div className={`registro-gate-panels${selectedRole ? ' has-selection' : ''}`}>
          {roles.map(item => {
            const isSelected = selectedRole === item.role;
            return (
              <article
                key={item.role}
                className={`registro-gate-panel accent-${item.accent}${isSelected ? ' selected' : ''}`}
              >
                <span className="registro-gate-selection-overlay" aria-hidden="true">
                  <span className="registro-gate-selection-check">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  </span>
                </span>
                <button
                  type="button"
                  className="registro-gate-role-select"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedRole(item.role)}
                >
                  <span className="registro-gate-role-number">0{roles.indexOf(item) + 1}</span>
                  <span className="registro-gate-role-heading">
                    <span className="registro-gate-role-title-wrap">
                      <span className="registro-gate-role-title">{item.title}</span>
                      {premium && <span className="registro-gate-role-premium">Premium</span>}
                    </span>
                    <span className="registro-gate-role-icon"><RoleIcon role={item.role} /></span>
                  </span>
                  <span className="registro-gate-role-description">{item.description}</span>
                  <span className="registro-gate-role-state">
                    {isSelected ? 'Rol seleccionado' : 'Seleccionar este rol'}
                  </span>
                </button>

                <div className="registro-gate-usage-block">
                  <span className="registro-gate-usage-label">Tipo de uso</span>
                  <button
                    type="button"
                    className="registro-gate-usage"
                    disabled={!isSelected}
                    onClick={() => chooseUsage(item.role, 'personal')}
                  >
                    <span className="registro-gate-usage-title">Personal</span>
                    <span className="registro-gate-usage-copy">Gestiona envíos y entregas como persona natural.</span>
                    <span className="registro-gate-usage-arrow" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="registro-gate-usage"
                    disabled={!isSelected}
                    onClick={() => chooseUsage(item.role, 'empresarial')}
                  >
                    <span className="registro-gate-usage-title">Empresarial</span>
                    <span className="registro-gate-usage-copy">Opera con los datos y procesos de tu empresa.</span>
                    <span className="registro-gate-usage-arrow" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </span>
                  </button>
                  {!isSelected && <span className="registro-gate-usage-hint">Primero selecciona el rol.</span>}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {showPresentation &&
        createPortal(
          <div
            className="registro-gate-presentation-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Presentación de Envío Fácil"
          >
            <PresentacionPage />
            <button
              ref={closePresentationRef}
              type="button"
              className="registro-gate-presentation-close"
              onClick={() => setShowPresentation(false)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
              Cerrar
            </button>
          </div>,
          document.body,
        )}
    </div>,
    document.body,
  );
}
