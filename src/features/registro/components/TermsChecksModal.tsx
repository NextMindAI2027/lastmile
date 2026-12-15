import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TermsCheckItem } from './TermsDocument';
import './terms-checks-modal.css';

type TermsChecksModalProps = {
  open: boolean;
  message: string;
  checks: TermsCheckItem[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onAccept: () => void;
  onCancel: () => void;
  onDismiss: () => void;
};

const REQUIRED_CHECKS_ERROR = 'Debes seleccionar todos los checks para continuar';

export default function TermsChecksModal({
  open,
  message,
  checks,
  selectedIds,
  onToggle,
  onAccept,
  onCancel,
  onDismiss,
}: TermsChecksModalProps) {
  const titleId = useId();
  const messageId = useId();
  const firstCheckRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const allSelected = checks.every(item => selectedIds.has(item.id));

  useEffect(() => {
    if (!open) {
      setError('');
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => firstCheckRef.current?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onDismissRef.current();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  if (!open) return null;

  const handleAccept = () => {
    if (!allSelected) {
      setError(REQUIRED_CHECKS_ERROR);
      return;
    }
    setError('');
    onAccept();
  };

  return createPortal(
    <div
      className="terms-checks-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onDismissRef.current();
      }}
    >
      <div
        className="terms-checks-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
      >
        <h2 className="terms-checks-title" id={titleId}>Selecciona todos los checks</h2>
        <p className="terms-checks-message" id={messageId}>{message}</p>

        <div className="terms-checks-list">
          {checks.map((item, index) => {
            const checked = selectedIds.has(item.id);
            return (
              <label key={item.id} className={`terms-check-item${checked ? ' checked' : ''}`}>
                <input
                  ref={index === 0 ? firstCheckRef : undefined}
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    onToggle(item.id);
                    if (error) setError('');
                  }}
                />
                <span className="terms-check-box" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <span className="terms-check-label">{item.label}</span>
              </label>
            );
          })}
        </div>

        {error && <p className="terms-checks-error" role="alert">{error}</p>}

        <div className="terms-checks-actions">
          <button
            type="button"
            className="terms-checks-button cancel"
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="terms-checks-button accept"
            onClick={handleAccept}
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
