import { useCallback, useEffect, useRef, useState } from 'react';

export type QrToastType = 'success' | 'info' | 'warning' | 'error';

export type QrToastState = {
  message: string;
  type: QrToastType;
  visible: boolean;
};

const HIDDEN_TOAST: QrToastState = {
  message: 'Mensaje',
  type: 'info',
  visible: false,
};

/** Estado y temporizador del toast compartido por las pantallas QR. */
export function useQrToast(duration = 3000) {
  const [toast, setToast] = useState<QrToastState>(HIDDEN_TOAST);
  const timerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback(
    (message: string, type: QrToastType = 'info') => {
      setToast({ message, type, visible: true });
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setToast(current => ({ ...current, visible: false }));
      }, duration);
    },
    [duration],
  );

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
    },
    [],
  );

  return { toast, showToast };
}

export default function QrToast({ toast }: { toast: QrToastState }) {
  return (
    <div className={`toast ${toast.type}${toast.visible ? ' show' : ''}`} id="toast" role="status" aria-live="polite">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ width: 18, height: 18 }}
        aria-hidden="true"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span id="toastMessage">{toast.message}</span>
    </div>
  );
}
