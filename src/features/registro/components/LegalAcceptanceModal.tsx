import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './legal-acceptance-modal.css';

type LegalAcceptanceModalProps = {
  open: boolean;
  message: string;
  items?: string[];
  onClose: () => void;
};

/** Aviso compacto para cuando se intenta aceptar la casilla legal sin validar los documentos. */
export default function LegalAcceptanceModal({
  open,
  message,
  items = [],
  onClose,
}: LegalAcceptanceModalProps) {
  const titleId = useId();
  const messageId = useId();
  const okRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => okRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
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
    <div
      className="legal-acceptance-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        className="legal-acceptance-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
      >
        <span className="legal-acceptance-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
        <h2 className="legal-acceptance-title" id={titleId}>Acepta los términos legales</h2>
        <p className="legal-acceptance-message" id={messageId}>{message}</p>
        {items.length > 0 && (
          <div className="legal-acceptance-checklist">
            <p className="legal-acceptance-checklist-title">Puntos pendientes por seleccionar:</p>
            <ul className="legal-acceptance-checklist-items">
              {items.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        <button
          ref={okRef}
          type="button"
          className="legal-acceptance-ok"
          onClick={() => onCloseRef.current()}
        >
          OK
        </button>
      </div>
    </div>,
    document.body,
  );
}
