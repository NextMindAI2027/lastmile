import { useCallback, useEffect, useRef, useState } from 'react';

export type PujarFleteToastType = 'success' | 'error' | 'info';
type PujarFleteToastState = { message: string; type: PujarFleteToastType } | null;

export function usePujarFleteToast(duration = 3000) {
  const [toast, setToast] = useState<PujarFleteToastState>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback(
    (message: string, type: PujarFleteToastType = 'info') => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      setToast({ message, type });
      timerRef.current = window.setTimeout(() => setToast(null), duration);
    },
    [duration],
  );

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return { toast, showToast };
}

export function PujarFleteToast({ toast }: { toast: PujarFleteToastState }) {
  return (
    <div
      className={`toast${toast ? ` ${toast.type} show` : ''}`}
      id="toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ width: 18, height: 18 }}
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
    </div>
  );
}
