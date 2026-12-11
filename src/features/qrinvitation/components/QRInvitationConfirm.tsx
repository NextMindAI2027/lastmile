import { useEffect, useRef } from 'react';

type Props = {
  onConfirm: () => void;
  onCancel: () => void;
};

export default function QRInvitationConfirm({ onConfirm, onCancel }: Props) {
  const confirmButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="invite-confirm-overlay"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="invite-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inviteConfirmTitle"
        aria-describedby="inviteConfirmMessage"
      >
        <span className="invite-confirm-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
        </span>

        <h2 className="invite-confirm-title" id="inviteConfirmTitle">Código de invitación</h2>
        <p className="invite-confirm-message" id="inviteConfirmMessage">
          ¿Desea generar un código de invitación para Envío fácil?
        </p>

        <div className="invite-confirm-actions">
          <button type="button" className="invite-confirm-button secondary" onClick={onCancel}>
            No
          </button>
          <button ref={confirmButton} type="button" className="invite-confirm-button primary" onClick={onConfirm}>
            Sí, generar
          </button>
        </div>
      </section>
    </div>
  );
}
