import { useEffect, useRef } from 'react';

type Props = {
  onConfirm: () => void;
  onCancel: () => void;
};

export default function LogoutConfirmModal({ onConfirm, onCancel }: Props) {
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="invite-confirm-overlay"
      id="logoutConfirmOverlay"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="invite-confirm-dialog logout-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="logoutConfirmTitle"
        aria-describedby="logoutConfirmMessage"
      >
        <span className="invite-confirm-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </span>

        <h2 className="invite-confirm-title" id="logoutConfirmTitle">Cerrar sesión</h2>
        <p className="invite-confirm-message" id="logoutConfirmMessage">
          ¿Estás seguro de cerrar la sesión?
        </p>

        <div className="invite-confirm-actions">
          <button
            type="button"
            className="invite-confirm-button secondary"
            id="logoutCancelBtn"
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            className="invite-confirm-button primary"
            id="logoutConfirmBtn"
            onClick={onConfirm}
          >
            Sí, cerrar sesión
          </button>
        </div>
      </section>
    </div>
  );
}
