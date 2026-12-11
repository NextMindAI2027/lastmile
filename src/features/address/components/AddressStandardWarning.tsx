import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ADDRESS_STANDARD_MESSAGE } from '../models/address.model';
import './address-standard-warning.css';

type AddressStandardWarningProps = {
  open: boolean;
  onClose: () => void;
  onValidate: () => void;
  onCorrect?: () => void;
  title?: string;
  subtitle?: string;
  message?: string;
  validateLabel?: string;
  correctLabel?: string;
};

/**
 * Advertencia global para direcciones que no cumplen el estándar colombiano.
 * Se usa en todos los formularios que capturan direcciones.
 */
export default function AddressStandardWarning({
  open,
  onClose,
  onValidate,
  onCorrect,
  title = 'Dirección no válida',
  subtitle = 'El formato no coincide con el estándar de direcciones.',
  message = ADDRESS_STANDARD_MESSAGE,
  validateLabel = 'Validar dirección',
  correctLabel = 'Corregir',
}: AddressStandardWarningProps) {
  const titleId = useId();
  const messageId = useId();
  const primaryRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => primaryRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onCloseRef.current();
    };

    // Fase de captura: evita que un modal inferior (por ejemplo, Configuración)
    // también se cierre con Escape.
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
      className="address-standard-warning-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="address-standard-warning-modal">
        <div className="address-standard-warning-header">
          <span className="address-standard-warning-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </span>
          <div className="address-standard-warning-heading">
            <h2 id={titleId}>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="address-standard-warning-close" aria-label="Cerrar advertencia" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="address-standard-warning-message" id={messageId}>{message}</p>
        <div className="address-standard-warning-actions">
          {onCorrect && (
            <button type="button" className="address-standard-warning-secondary" onClick={onCorrect}>
              {correctLabel}
            </button>
          )}
          <button ref={primaryRef} type="button" className="address-standard-warning-primary" onClick={onValidate}>
            {validateLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
