import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './legal-documents.css';

interface LegalDocumentModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function LegalDocumentModal({ title, onClose, children }: LegalDocumentModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRef.current();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return createPortal(
    <div className="legal-modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="legal-modal-document">{children}</div>
      <button
        ref={closeRef}
        type="button"
        className="legal-modal-close"
        onClick={() => onCloseRef.current()}
        aria-label={`Cerrar ${title}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
        <span>Cerrar</span>
      </button>
    </div>,
    document.body,
  );
}
