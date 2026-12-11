import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';
export type ToastState = { message: string; type: ToastType } | null;

/**
 * Estado de toast local para las vistas migradas del shell principal.
 * Mantiene el mismo contrato visual (`.toast`) que el toast legacy.
 */
export function useToast(duration = 3200) {
  const [toast, setToast] = useState<ToastState>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    setToast({ message, type });
    timerRef.current = window.setTimeout(() => setToast(null), duration);
  }, [duration]);

  useEffect(() => () => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
  }, []);

  return { toast, showToast };
}

type MainNavigationToastProps = {
  toast: ToastState;
  id?: string;
};

export default function MainNavigationToast({ toast, id }: MainNavigationToastProps) {
  return (
    <div
      className={`toast${toast ? ` ${toast.type} show` : ''}`}
      id={id}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-hidden={toast ? 'false' : 'true'}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span>{toast?.message ?? 'Mensaje'}</span>
    </div>
  );
}
