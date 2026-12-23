import { useEffect, useRef, useState } from 'react';

type Props = {
  onConfirm: (invitedName?: string | null) => void;
  onCancel: () => void;
};

type Step = 'confirm' | 'special' | 'name';

export default function QRInvitationConfirm({ onConfirm, onCancel }: Props) {
  const confirmButton = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('confirm');
  const [guestName, setGuestName] = useState('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  useEffect(() => {
    if (step === 'name') {
      nameInput.current?.focus();
    } else {
      confirmButton.current?.focus();
    }
  }, [step]);

  const submitGuestName = (event?: React.FormEvent) => {
    event?.preventDefault();
    const normalized = guestName.replace(/\s+/g, ' ').trim().toLocaleUpperCase('es-CO');
    if (!normalized) {
      nameInput.current?.focus();
      return;
    }
    onConfirm(normalized);
  };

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
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
        </span>

        {step === 'confirm' && (
          <>
            <h2 className="invite-confirm-title" id="inviteConfirmTitle">Código de invitación</h2>
            <p className="invite-confirm-message" id="inviteConfirmMessage">
              ¿Desea generar un código de invitación para Envío fácil?
            </p>
            <div className="invite-confirm-actions">
              <button type="button" className="invite-confirm-button secondary" onClick={onCancel}>
                No
              </button>
              <button
                ref={confirmButton}
                type="button"
                className="invite-confirm-button primary"
                onClick={() => setStep('special')}
              >
                Sí, generar
              </button>
            </div>
          </>
        )}

        {step === 'special' && (
          <>
            <h2 className="invite-confirm-title" id="inviteConfirmTitle">Invitación especial</h2>
            <p className="invite-confirm-message" id="inviteConfirmMessage">
              ¿La invitación está dirigida a una persona especial?
            </p>
            <div className="invite-confirm-actions">
              <button type="button" className="invite-confirm-button secondary" onClick={() => onConfirm(null)}>
                No
              </button>
              <button
                ref={confirmButton}
                type="button"
                className="invite-confirm-button primary"
                onClick={() => setStep('name')}
              >
                Sí
              </button>
            </div>
          </>
        )}

        {step === 'name' && (
          <form className="invite-confirm-name-form" onSubmit={submitGuestName}>
            <h2 className="invite-confirm-title" id="inviteConfirmTitle">Persona invitada</h2>
            <p className="invite-confirm-message" id="inviteConfirmMessage">
              Ingresa el nombre de la persona a invitar. Se mostrará en mayúsculas en el QR.
            </p>
            <label className="invite-confirm-field" htmlFor="inviteGuestName">
              <span>Nombre de la persona a invitar</span>
              <input
                ref={nameInput}
                id="inviteGuestName"
                type="text"
                autoComplete="off"
                maxLength={80}
                placeholder="Ej: MARÍA GÓMEZ"
                value={guestName}
                onChange={event => setGuestName(event.target.value.toLocaleUpperCase('es-CO'))}
              />
            </label>
            <div className="invite-confirm-actions">
              <button type="button" className="invite-confirm-button secondary" onClick={() => setStep('special')}>
                Volver
              </button>
              <button ref={confirmButton} type="submit" className="invite-confirm-button primary">
                Generar QR
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
