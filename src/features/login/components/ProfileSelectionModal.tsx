import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProfileOption } from '../../../services/auth';
import './profile-selection-modal.css';

interface ProfileSelectionModalProps {
  profiles: ProfileOption[];
  onSelect: (profileId: string) => Promise<void>;
  onCancel: () => void;
}

const roleLabels: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
  administrador: 'Administrador',
};

const usageLabels = {
  personal: 'Personal',
  empresarial: 'Empresarial',
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase() || 'US';
}

export default function ProfileSelectionModal({ profiles, onSelect, onCancel }: ProfileSelectionModalProps) {
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !selectingId) onCancel();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onCancel, selectingId]);

  const choose = async (profileId: string) => {
    if (selectingId) return;
    setSelectingId(profileId);
    setError('');
    try {
      await onSelect(profileId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible abrir el perfil');
      setSelectingId(null);
    }
  };

  return createPortal(
    <div className="profile-selection-backdrop" role="presentation">
      <section
        className="profile-selection-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profileSelectionTitle"
      >
        <div className="profile-selection-head">
          <div>
            <span className="profile-selection-eyebrow">Cuenta con varios perfiles</span>
            <h2 id="profileSelectionTitle">Elige cómo quieres operar</h2>
            <p>Este correo está asociado a más de un perfil de Envío Fácil.</p>
          </div>
          <button
            type="button"
            className="profile-selection-close"
            onClick={onCancel}
            disabled={Boolean(selectingId)}
            aria-label="Volver al inicio de sesión"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="profile-selection-list">
          {profiles.map(profile => (
            <button
              key={profile.id}
              type="button"
              className="profile-selection-card"
              onClick={() => choose(profile.id)}
              disabled={Boolean(selectingId)}
            >
              <span className="profile-selection-avatar">{initials(profile.name)}</span>
              <span className="profile-selection-copy">
                <strong>{profile.name}</strong>
                <span>{profile.company || 'Cuenta personal'}</span>
                <span className="profile-selection-meta">
                  <span>{roleLabels[profile.role] || profile.role}</span>
                  <span className={`profile-selection-usage ${profile.usage_type}`}>
                    {usageLabels[profile.usage_type] || profile.usage_type}
                  </span>
                </span>
              </span>
              <span className="profile-selection-action">
                {selectingId === profile.id ? (
                  <span className="profile-selection-spinner" aria-label="Abriendo perfil" />
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                )}
              </span>
            </button>
          ))}
        </div>

        {error && <p className="profile-selection-error" role="alert">{error}</p>}
        <p className="profile-selection-footnote">
          Podrás cambiar de perfil cerrando sesión y volviendo a entrar con el mismo correo.
        </p>
      </section>
    </div>,
    document.body,
  );
}
