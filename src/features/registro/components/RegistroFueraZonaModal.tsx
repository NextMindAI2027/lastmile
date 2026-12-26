import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { REGISTRATION_OUTSIDE_ZONE_MESSAGE } from '../../../services/auth';
import './registro-fuera-zona-modal.css';

type Props = {
  open: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function RegistroFueraZonaModal({
  open,
  submitting,
  onCancel,
  onConfirm,
}: Props) {
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  const submittingRef = useRef(submitting);

  useEffect(() => {
    onCancelRef.current = onCancel;
    submittingRef.current = submitting;
  }, [onCancel, submitting]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || submittingRef.current) return;
      event.preventDefault();
      onCancelRef.current();
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="registro-fuera-zona-overlay">
      <div
        className="registro-fuera-zona-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
      >
        <span className="registro-fuera-zona-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
        <h2 className="registro-fuera-zona-title" id={titleId}>Círculo de Confianza</h2>
        <p className="registro-fuera-zona-message" id={messageId}>
          {REGISTRATION_OUTSIDE_ZONE_MESSAGE}
        </p>
        <div className="registro-fuera-zona-actions">
          <button
            ref={cancelRef}
            type="button"
            className="registro-fuera-zona-button secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            No, cancelar
          </button>
          <button
            type="button"
            className="registro-fuera-zona-button primary"
            onClick={onConfirm}
            disabled={submitting}
          >
            {submitting ? 'Registrando...' : 'Sí, registrarme de todos modos'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
