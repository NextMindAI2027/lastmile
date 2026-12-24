import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './fullscreen-photo-viewer.css';

type FullscreenPhotoViewerProps = {
  src: string;
  alt?: string;
  onClose: () => void;
};

export default function FullscreenPhotoViewer({
  src,
  alt = 'Fotografía ampliada',
  onClose,
}: FullscreenPhotoViewerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  return createPortal(
    <div
      id="fullscreenPhotoModal"
      className="fullscreen-photo-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Fotografía en pantalla completa"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeButtonRef}
        type="button"
        id="fullscreenPhotoClose"
        className="fullscreen-photo-close"
        aria-label="Cerrar fotografía ampliada"
        onClick={onClose}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
      <img
        id="fullscreenPhotoImage"
        className="fullscreen-photo-image"
        src={src}
        alt={alt}
      />
    </div>,
    document.body,
  );
}
