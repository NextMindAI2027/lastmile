import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { RegisterRequest, UsageType } from '../../../services/auth';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';
import './registro-access-gate.css';

type RegisterRole = RegisterRequest['role'];

export interface RegistrationContext {
  role: RegisterRole;
  usageType: UsageType;
  accountType: 'freemium' | 'premium';
}

interface RegistroAccessGateProps {
  onContinue: (context: RegistrationContext) => void;
}

const roles: Array<{
  role: RegisterRole;
  action: string;
  title: string;
  description: string;
  accent: string;
}> = [
  {
    role: 'remitente',
    action: 'Enviar',
    title: 'Remitente',
    description: 'Publica envíos, recibe ofertas y hace seguimiento a cada entrega.',
    accent: 'indigo',
  },
  {
    role: 'transportista',
    action: 'Transportar',
    title: 'Transportista',
    description: 'Encuentra cargas, presenta ofertas y gestiona recogidas y entregas.',
    accent: 'cyan',
  },
  {
    role: 'receptor',
    action: 'Recibir',
    title: 'Receptor',
    description: 'Consulta paquetes asignados, verifica su estado y confirma la recepción.',
    accent: 'emerald',
  },
];

const ROLE_ICON_ANIMATIONS = ['pop', 'bounce', 'spin', 'flip', 'wiggle', 'pulse'] as const;

type RoleIconAnimation = (typeof ROLE_ICON_ANIMATIONS)[number];

function RoleIcon({ role }: { role: RegisterRole }) {  if (role === 'transportista') {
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

export default function RegistroAccessGate({ onContinue }: RegistroAccessGateProps) {
  const [selectedRole, setSelectedRole] = useState<RegisterRole | null>(null);
  const [premium, setPremium] = useState(false);
  const [iconAnimation, setIconAnimation] = useState<{ role: RegisterRole; name: RoleIconAnimation; id: number } | null>(null);

  const selectRole = (role: RegisterRole) => {
    setSelectedRole(role);
    const name = ROLE_ICON_ANIMATIONS[Math.floor(Math.random() * ROLE_ICON_ANIMATIONS.length)];
    setIconAnimation(previous => ({ role, name, id: (previous?.id ?? 0) + 1 }));
  };

  const chooseUsage = (role: RegisterRole, usageType: UsageType) => {
    onContinue({
      role,
      usageType,
      accountType: premium ? 'premium' : 'freemium',
    });
  };

  const selectedRoleItem = roles.find(item => item.role === selectedRole);
  const selectedRoleAccent = selectedRoleItem?.accent ?? 'indigo';
  const selectedRoleTitle = selectedRoleItem?.title ?? '';

  return createPortal(
    <div className="registro-gate">
      <header className="registro-gate-header">
        <div className="registro-gate-brand">
          <span className="registro-gate-logo corporate-brand" aria-hidden="true">
            <img className="corporate-logo" src="/logo-logistica-pin-rojo.svg" width="32" height="32" alt="Logística Última Milla" />
          </span>
          <div>
            <BrandNameWithTooltip as="strong" className="registro-gate-brand-name">
              <span className="registro-brand-envio">Envío</span>{' '}
              <span className="registro-brand-facil">Fácil</span>
            </BrandNameWithTooltip>
            <span>Círculo de Confianza</span>
          </div>
        </div>
      </header>

      <main className="registro-gate-main">
        <label className={`registro-gate-premium${premium ? ' selected' : ''}`}>
          <input
            type="checkbox"
            checked={premium}
            onChange={event => setPremium(event.target.checked)}
          />
          <span className="registro-gate-premium-copy">
            <strong>Cuenta Servicios Premium</strong>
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
                  onClick={() => selectRole(item.role)}
                >
                  <span className="registro-gate-role-number">0{roles.indexOf(item) + 1}</span>
                  <span className="registro-gate-role-heading">
                    <span
                      key={isSelected && iconAnimation ? `${item.role}-${iconAnimation.id}` : `${item.role}-idle`}
                      className={`registro-gate-role-symbol${isSelected && iconAnimation ? ` role-icon-animate role-icon-anim-${iconAnimation.name}` : ''}`}
                    >
                      <RoleIcon role={item.role} />
                    </span>
                    <span className="registro-gate-role-title-wrap">
                      <span className="registro-gate-role-action">{item.action}</span>
                      <span className="registro-gate-role-title">{item.title}</span>
                      {premium && <span className="registro-gate-role-premium">Premium</span>}
                    </span>
                  </span>
                  <span className="registro-gate-role-description">{item.description}</span>
                </button>
              </article>
            );
          })}
        </div>
      </main>

      <section
        className={`registro-gate-usage-dock accent-${selectedRoleAccent}${selectedRole ? ' has-role' : ''}`}
        aria-label="Tipo de uso"
      >
        <div className="registro-gate-usage-dock-header">
          <span className="registro-gate-usage-label">Tipo de uso</span>
          {selectedRole ? (
            <span className="registro-gate-usage-meta" role="status" aria-live="polite">
              <span className="registro-gate-usage-role">{selectedRoleTitle}</span>
              <span className={`registro-gate-usage-account${premium ? ' is-premium' : ''}`}>
                {premium ? 'Premium' : 'Freemium'}
              </span>
            </span>
          ) : (
            <span className="registro-gate-usage-hint" role="status" aria-live="polite">
              Primero selecciona el rol.
            </span>
          )}
        </div>
        <div className="registro-gate-usage-options">
          <button
            type="button"
            className="registro-gate-usage"
            disabled={!selectedRole}
            onClick={() => {
              if (selectedRole) chooseUsage(selectedRole, 'personal');
            }}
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
            disabled={!selectedRole}
            onClick={() => {
              if (selectedRole) chooseUsage(selectedRole, 'empresarial');
            }}
          >
            <span className="registro-gate-usage-title">Empresarial</span>
            <span className="registro-gate-usage-copy">Opera con los datos y procesos de tu empresa.</span>
            <span className="registro-gate-usage-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </span>
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
