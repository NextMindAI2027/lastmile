import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './circulo-confianza-modal.css';

type CirculoConfianzaModalProps = {
  open: boolean;
  message: string;
  isLocal: boolean;
  onContinue: () => void;
};

export default function CirculoConfianzaModal({
  open,
  message,
  isLocal,
  onContinue,
}: CirculoConfianzaModalProps) {
  const titleId = useId();
  const messageId = useId();
  const continueRef = useRef<HTMLButtonElement>(null);
  const onContinueRef = useRef(onContinue);

  useEffect(() => {
    onContinueRef.current = onContinue;
  }, [onContinue]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => continueRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onContinueRef.current();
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
    <div className="circulo-confianza-overlay">
      <div
        className={`circulo-confianza-modal${isLocal ? ' is-local' : ' is-outside'}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        data-circulo-confianza={isLocal ? 'inside' : 'outside'}
      >
        <span className="circulo-confianza-icon" aria-hidden="true">
          {isLocal ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <polyline points="9 12 11 14 15 10" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          )}
        </span>
        <h2 className="circulo-confianza-title" id={titleId}>Círculo de Confianza</h2>
        <p className="circulo-confianza-message" id={messageId}>{message}</p>
        <button
          ref={continueRef}
          type="button"
          className="circulo-confianza-continue"
          onClick={() => onContinueRef.current()}
        >
          Continuar
        </button>
      </div>
    </div>,
    document.body,
  );
}
