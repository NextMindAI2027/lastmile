import { useCallback, useEffect, useRef, useState } from 'react';
import WalletConnectModal from '../components/WalletConnectModal';
import WalletOption from '../components/WalletOption';
import WalletToast from '../components/WalletToast';
import {
  WALLET_OPTIONS,
  type WalletConnection,
  type WalletId,
  type WalletSignStatus,
  type WalletToastState,
  type WalletToastType,
} from '../models/wallet.model';
import {
  WALLET_CONNECT_URI,
  WALLET_REDIRECT_DELAY_MS,
  walletService,
} from '../services/wallet.service';

const CONNECTION_CLOSE_DELAY_MS = 800;

export default function WalletPage() {
  const [connection, setConnection] = useState<WalletConnection | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [signStatus, setSignStatus] = useState<WalletSignStatus>('idle');
  const [walletConnectOpen, setWalletConnectOpen] = useState(false);
  const [toast, setToast] = useState<WalletToastState | null>(null);

  const toastTimer = useRef<number | undefined>(undefined);
  const connectionAbort = useRef<AbortController | null>(null);
  const signingAbort = useRef<AbortController | null>(null);
  const redirectTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: WalletToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('wallet-page');
    document.body.classList.add('wallet-page');

    return () => {
      document.documentElement.classList.remove('wallet-page');
      document.body.classList.remove('wallet-page');
    };
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Firmar con Wallet | Envío Fácil';

    const initialToast = window.setTimeout(() => {
      showToast('🔐 Selecciona tu wallet para continuar', 'info');
    }, 600);

    return () => {
      document.title = previousTitle;
      window.clearTimeout(initialToast);
    };
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
      if (redirectTimer.current !== undefined) window.clearTimeout(redirectTimer.current);
      if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
      connectionAbort.current?.abort();
      signingAbort.current?.abort();
    };
  }, []);

  const handleSelectWallet = useCallback(async (wallet: WalletId) => {
    if (wallet === 'walletconnect') {
      setWalletConnectOpen(true);
      return;
    }

    connectionAbort.current?.abort();
    const controller = new AbortController();
    connectionAbort.current = controller;

    setConnection({ wallet, status: 'connecting' });
    showToast(`Conectando con ${walletService.getWalletName(wallet)}...`, 'info');

    try {
      const result = await walletService.connect(wallet, controller.signal);
      if (controller.signal.aborted) return;

      setConnection({ wallet: result.wallet, status: 'connected' });
      setAddress(result.address);
      showToast(`✅ ${walletService.getWalletName(result.wallet)} conectado exitosamente`, 'success');
    } catch (error) {
      if (walletService.isAbortError(error)) return;
      setConnection(null);
      showToast('No fue posible conectar la wallet', 'error');
    }
  }, [showToast]);

  const handleSign = useCallback(async () => {
    if (!address) {
      showToast('Conecta una wallet primero', 'warning');
      return;
    }
    if (signStatus !== 'idle') return;

    signingAbort.current?.abort();
    const controller = new AbortController();
    signingAbort.current = controller;

    setSignStatus('signing');
    showToast('🔐 Solicitando firma en tu wallet...', 'info');

    try {
      await walletService.sign(controller.signal);
      if (controller.signal.aborted) return;

      setSignStatus('signed');
      showToast('✅ Transacción firmada exitosamente', 'success');
      redirectTimer.current = window.setTimeout(() => {
        showToast('Redirigiendo...', 'info');
      }, WALLET_REDIRECT_DELAY_MS);
    } catch (error) {
      if (walletService.isAbortError(error)) return;
      setSignStatus('idle');
      showToast('No fue posible firmar la transacción', 'error');
    }
  }, [address, showToast, signStatus]);

  const handleCopyAddress = useCallback(async () => {
    if (!address) {
      showToast('Conecta una wallet primero', 'warning');
      return;
    }

    try {
      await walletService.copyText(address);
      showToast('✅ Dirección copiada al portapapeles', 'success');
    } catch {
      showToast('No se pudo copiar', 'error');
    }
  }, [address, showToast]);

  const handleCopyWalletConnectLink = useCallback(async () => {
    try {
      await walletService.copyText(WALLET_CONNECT_URI);
      showToast('✅ Enlace de conexión copiado', 'success');
    } catch {
      showToast('No se pudo copiar', 'error');
    }
  }, [showToast]);

  const handleClose = useCallback(() => {
    showToast('Cerrando...', 'info');
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      window.history.back();
    }, CONNECTION_CLOSE_DELAY_MS);
  }, [showToast]);

  const closeWalletConnectModal = useCallback(() => {
    setWalletConnectOpen(false);
  }, []);

  const signLabel =
    signStatus === 'signing' ? 'Firmando...' : signStatus === 'signed' ? '✓ Firmado' : 'Firmar transacción';

  return (
    <div className="legacy-page wallet-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <WalletToast toast={toast} />

      <WalletConnectModal
        open={walletConnectOpen}
        onClose={closeWalletConnectModal}
        onCopyLink={handleCopyWalletConnectLink}
      />

      <header className="header">
        <div className="header-content">
          <button type="button" className="back-btn" id="backBtn" onClick={() => window.history.back()}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">🔐 FIRMAR CON WALLET</h1>
          <button type="button" className="close-btn" id="closeBtn" aria-label="Cerrar" onClick={handleClose}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      <main className="main-container">
        <div className="wallet-hero">
          <div className="wallet-hero-icon">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
              <path d="M4 6v12c0 1.1.9 2 2 2h14v-4" />
              <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
            </svg>
          </div>
          <h1>Firma con tu Wallet</h1>
          <p>Conecta tu wallet para firmar la transacción de forma segura en blockchain</p>
        </div>

        <div className="glass-card wallets-card">
          <div className="card-header">
            <span className="icon">🔌</span>
            <h3>SELECCIONA TU WALLET</h3>
          </div>

          <div className="wallet-list" id="walletList">
            {WALLET_OPTIONS.map(option => (
              <WalletOption
                key={option.id}
                option={option}
                status={connection?.wallet === option.id ? connection.status : 'idle'}
                onSelect={handleSelectWallet}
              />
            ))}
          </div>
        </div>

        <div className="divider">
          <span>Información de conexión</span>
        </div>

        <div className="glass-card address-card">
          <div className="address-label">
            <span className="icon">🔑</span>
            <span>Dirección de wallet</span>
          </div>

          <div className="address-wrapper">
            <input
              type="text"
              className={`address-input${address ? '' : ' empty'}`}
              id="addressInput"
              value={address ?? 'No conectada'}
              readOnly
              aria-label="Dirección de wallet"
            />
            <button type="button" className="copy-btn" id="copyBtn" aria-label="Copiar dirección" onClick={handleCopyAddress}>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>

          <div className="warning-banner">
            <span className="warning-icon">⚠️</span>
            <div>
              <strong>Importante:</strong> Se solicitará una firma para confirmar la transacción en blockchain. Esta
              acción es irreversible y quedará registrada de forma inmutable.
            </div>
          </div>

          <button
            type="button"
            className="primary-cta"
            id="signBtn"
            disabled={!address || signStatus !== 'idle'}
            onClick={handleSign}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span id="signBtnLabel">{signLabel}</span>
          </button>
        </div>
      </main>
    </div>
  );
}
