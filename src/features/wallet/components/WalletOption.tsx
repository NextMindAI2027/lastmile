import type { WalletConnectionStatus, WalletId, WalletOptionDefinition } from '../models/wallet.model';

type WalletOptionProps = {
  option: WalletOptionDefinition;
  status: WalletConnectionStatus;
  onSelect: (wallet: WalletId) => void;
};

function WalletGlyph({ wallet }: { wallet: WalletId }) {
  if (wallet === 'metamask') {
    return (
      <svg viewBox="0 0 24 24" fill="white" aria-hidden="true">
        <path d="M21.3 2L13 8.5l1.5-3.8L21.3 2zM2.5 2l8.2 6.6-1.4-3.9L2.5 2zm15.3 13.3l-2.2 3.4 4.8 1.3 1.4-4.6-4-0.1zM2.7 15.4l1.4 4.6 4.8-1.3-2.2-3.4-4 0.1zm8.3 1l-1 1.6.1 3.4 2.9-1-2-4zm0-7.7l-1.5 2.3 1.5 3.6 1.5-3.6L11 8.7z" />
      </svg>
    );
  }

  if (wallet === 'walletconnect') {
    return (
      <svg viewBox="0 0 24 24" fill="white" aria-hidden="true">
        <path d="M6.3 9.7c3.3-3.2 8.6-3.2 11.9 0l.4.4c.1.1.1.3 0 .4l-1.4 1.3c0 .1-.1.1-.2 0l-.5-.5c-2.3-2.2-6-2.2-8.3 0l-.6.5c-.1.1-.1.1-.2 0L6 10.4c-.1-.1-.1-.3 0-.4l.3-.3zm14.6 2.7l1.2 1.2c.1.1.1.3 0 .4l-5.3 5.2c-.1.1-.3.1-.4 0l-3.8-3.7c0-.1-.1-.1-.2 0l-3.8 3.7c-.1.1-.3.1-.4 0L2.9 14c-.1-.1-.1-.3 0-.4l1.2-1.2c.1-.1.3-.1.4 0l3.8 3.7c0 .1.1.1.2 0l3.8-3.7c.1-.1.3-.1.4 0l3.8 3.7c0 .1.1.1.2 0l3.8-3.7c.1-.1.3-.1.4 0z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="white" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="white" strokeWidth="1.5" />
      <rect x="8" y="8" width="8" height="8" rx="1.5" fill="white" />
    </svg>
  );
}

export default function WalletOption({ option, status, onSelect }: WalletOptionProps) {
  return (
    <button
      type="button"
      className={`wallet-option ${option.id}${status === 'idle' ? '' : ` ${status}`}`}
      data-wallet={option.id}
      aria-busy={status === 'connecting' || undefined}
      onClick={() => onSelect(option.id)}
    >
      <div className={`wallet-icon ${option.id}`}>
        <WalletGlyph wallet={option.id} />
      </div>

      <div className="wallet-info">
        <div className="wallet-name">
          {option.name}
          {option.popular ? <span className="popular-badge">Popular</span> : null}
        </div>
        <div className="wallet-desc">{option.description}</div>
      </div>

      {status === 'connected' ? (
        <div className="wallet-status-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
      ) : status === 'connecting' ? (
        <div className="wallet-spinner" aria-hidden="true" />
      ) : (
        <div className="wallet-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>
      )}
    </button>
  );
}
