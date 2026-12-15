import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { EMAIL_NOT_VERIFIED_MESSAGE } from '../../../app/parameters';
import './email-not-verified-modal.css';

interface EmailNotVerifiedModalProps {
  onClose: () => void;
  message?: string;
}

export default function EmailNotVerifiedModal({
  onClose,
  message = EMAIL_NOT_VERIFIED_MESSAGE,
}: EmailNotVerifiedModalProps) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return createPortal(
    <div
      className="email-not-verified-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="email-not-verified-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="emailNotVerifiedTitle"
        aria-describedby="emailNotVerifiedMessage"
        onClick={event => event.stopPropagation()}
      >
        <div className="email-not-verified-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
          </svg>
        </div>
        <h2 id="emailNotVerifiedTitle">Correo electrónico sin validar</h2>
        <p id="emailNotVerifiedMessage">{message}</p>
        <button
          type="button"
          className="email-not-verified-button"
          onClick={onClose}
          autoFocus
        >
          Entendido
        </button>
      </section>
    </div>,
    document.body,
  );
}
