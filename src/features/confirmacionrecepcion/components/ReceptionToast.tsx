import { createPortal } from 'react-dom';
import type { ReceptionToast } from '../models/confirmacionrecepcion.model';

type ReceptionToastProps = {
  toast: ReceptionToast | null;
};

const ICONS: Record<ReceptionToast['type'], string> = {
  success: '✓',
  info: 'i',
  warning: '!',
  error: '×',
};

export default function ReceptionToast({ toast }: ReceptionToastProps) {
  return createPortal(
    <div
      className={`reception-toast${toast ? ` is-visible is-${toast.type}` : ''}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {toast && (
        <>
          <span className="reception-toast-icon" aria-hidden="true">{ICONS[toast.type]}</span>
          <span>{toast.message}</span>
        </>
      )}
    </div>,
    document.body,
  );
}
