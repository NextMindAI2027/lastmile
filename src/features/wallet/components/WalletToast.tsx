import type { WalletToastState } from '../models/wallet.model';

type WalletToastProps = {
  toast: WalletToastState | null;
};

export default function WalletToast({ toast }: WalletToastProps) {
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
        aria-hidden="true"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
      <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
    </div>
  );
}
