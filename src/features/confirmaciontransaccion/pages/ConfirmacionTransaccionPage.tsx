import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import './confirmacion-transaccion.css';

type ToastType = 'success' | 'info' | 'warning';

type ToastState = {
  message: string;
  type: ToastType;
};

type AuthenticationMethod = 'fingerprint' | 'face';

type TransactionSummary = {
  type: string;
  packageId: string;
  initiatedBy: string;
  requestedAt: string;
  description: string;
  weight: string;
  origin: string;
  destination: string;
  value: string;
  hash: string;
  shortHash: string;
  block: string;
  confirmations: string;
};

const TRANSACTION: TransactionSummary = {
  type: 'RECOGIDA DE PAQUETE',
  packageId: '#002',
  initiatedBy: 'Juan Pérez (Remitente)',
  requestedAt: '15/03/2025 10:00',
  description: 'Documentos y equipos electrónicos',
  weight: '15.5 kg',
  origin: 'KR 7 # 45-12, Bogotá',
  destination: 'Cra 45 # 10-20, Medellín',
  value: '$ 2.500.000',
  hash: '0x4f3a8b2d9c1e...f7a3b2c1d4e5',
  shortHash: '0x4f3a...f7a3',
  block: '#14523',
  confirmations: '12/12',
};

const TOAST_DURATION_MS = 3000;
const CONFIRM_DELAY_MS = 1000;
const BIOMETRIC_DELAY_MS = 1500;
const REDIRECT_DELAY_MS = 1500;

type Props = {
  embedded?: boolean;
};

export default function ConfirmacionTransaccionPage({ embedded = false }: Props = {}) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const toastTimer = useRef<number | undefined>(undefined);
  const confirmTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const rejectTimer = useRef<number | undefined>(undefined);
  const biometricTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    document.documentElement.classList.add('confirmacion-transaccion-html');
    document.body.classList.add('confirmacion-transaccion-body');
    return () => {
      document.documentElement.classList.remove('confirmacion-transaccion-html');
      document.body.classList.remove('confirmacion-transaccion-body');
    };
  }, [embedded]);

  useEffect(() => {
    if (embedded) return undefined;
    const initialToast = window.setTimeout(() => {
      showToast('QR escaneado correctamente', 'success');
    }, 500);

    return () => window.clearTimeout(initialToast);
  }, [embedded, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
      if (confirmTimer.current !== undefined) window.clearTimeout(confirmTimer.current);
      if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
      if (rejectTimer.current !== undefined) window.clearTimeout(rejectTimer.current);
      if (biometricTimer.current !== undefined) window.clearTimeout(biometricTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModalOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const handleBack = () => {
    window.history.back();
  };

  const handleReject = () => {
    if (!window.confirm('¿Estás seguro de rechazar esta transacción?')) return;

    showToast('Transacción rechazada', 'warning');
    if (rejectTimer.current !== undefined) window.clearTimeout(rejectTimer.current);
    rejectTimer.current = window.setTimeout(() => window.history.back(), REDIRECT_DELAY_MS);
  };

  const handleConfirm = useCallback(() => {
    showToast('Verificando autenticación...', 'info');
    if (confirmTimer.current !== undefined) window.clearTimeout(confirmTimer.current);
    confirmTimer.current = window.setTimeout(() => setModalOpen(true), CONFIRM_DELAY_MS);
  }, [showToast]);

  const handleAccept = () => {
    setModalOpen(false);
    showToast('Redirigiendo al dashboard...', 'success');
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      window.location.href = '#';
    }, REDIRECT_DELAY_MS);
  };

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setModalOpen(false);
  };

  const handleBiometric = (method: AuthenticationMethod) => {
    showToast(
      method === 'fingerprint' ? 'Escaneando huella dactilar...' : 'Iniciando reconocimiento facial...',
      'info',
    );
    if (biometricTimer.current !== undefined) window.clearTimeout(biometricTimer.current);
    biometricTimer.current = window.setTimeout(handleConfirm, BIOMETRIC_DELAY_MS);
  };

  return (
    <div className="confirmacion-transaccion-page">
      <div className="bg-blob blob-1" aria-hidden="true" />
      <div className="bg-blob blob-2" aria-hidden="true" />
      <div className="bg-blob blob-3" aria-hidden="true" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast" role="status" aria-live="polite">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <div
        className={`modal-overlay${modalOpen ? ' active' : ''}`}
        id="modalOverlay"
        role="dialog"
        aria-modal="true"
        aria-hidden={!modalOpen}
        onClick={handleOverlayClick}
      >
        <div className="modal">
          <div className="modal-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h3>¡Transacción Firmada!</h3>
          <p>Tu firma ha sido registrada exitosamente en blockchain</p>
          <div className="modal-details">
            <div className="modal-detail-row">
              <span className="label">Paquete</span>
              <span className="value">{TRANSACTION.packageId}</span>
            </div>
            <div className="modal-detail-row">
              <span className="label">Hash</span>
              <span className="value" style={{ fontFamily: "'SF Mono', Monaco, monospace", fontSize: '0.78rem' }}>{TRANSACTION.shortHash}</span>
            </div>
            <div className="modal-detail-row">
              <span className="label">Bloque</span>
              <span className="value">{TRANSACTION.block}</span>
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="modal-btn confirm" id="modalClose" onClick={handleAccept}>Aceptar</button>
          </div>
        </div>
      </div>

      <header className="header">
        <div className="header-content">
          <button type="button" className="back-btn" id="backBtn" onClick={handleBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">CONFIRMAR TRANSACCIÓN</h1>
          <div className="header-spacer" />
        </div>
      </header>

      <main className="main-container">
        <div className="success-banner">
          <div className="success-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div className="success-text">
            <h2>Código QR escaneado exitosamente</h2>
            <p>Revisa los detalles antes de firmar</p>
          </div>
        </div>

        <div className="glass-card transaction-card">
          <div className="transaction-header">
            <span className="icon">📄</span>
            <h3>DETALLES DE LA TRANSACCIÓN</h3>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">Tipo</span>
              <span className="detail-value highlight">{TRANSACTION.type}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Paquete</span>
              <span className="detail-value mono">{TRANSACTION.packageId}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Iniciada por</span>
              <span className="detail-value">{TRANSACTION.initiatedBy}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Fecha solicitud</span>
              <span className="detail-value">{TRANSACTION.requestedAt}</span>
            </div>
          </div>

          <div className="section-divider" />

          <div className="package-section">
            <div className="package-section-title">
              <span className="icon">📦</span>
              <span>INFORMACIÓN DEL PAQUETE</span>
            </div>

            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Descripción</span>
                <span className="detail-value">{TRANSACTION.description}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Peso</span>
                <span className="detail-value">{TRANSACTION.weight}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Origen</span>
                <span className="detail-value">{TRANSACTION.origin}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Destino</span>
                <span className="detail-value">{TRANSACTION.destination}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Valor</span>
                <span className="detail-value" style={{ color: '#34d399', fontWeight: 700 }}>{TRANSACTION.value}</span>
              </div>
            </div>
          </div>

          <div className="section-divider" />

          <div className="blockchain-section">
            <div className="blockchain-section-title">
              <span className="icon">🔗</span>
              <span>ESTADO EN BLOCKCHAIN</span>
            </div>

            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Hash transacción</span>
                <span className="detail-value mono">{TRANSACTION.hash}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Bloque</span>
                <span className="detail-value mono">{TRANSACTION.block}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Confirmaciones</span>
                <span className="confirmations-badge">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  {TRANSACTION.confirmations}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Firmas</span>
                <div className="signatures-row">
                  <span className="signature-chip signed">✓ Remitente</span>
                  <span className="signature-chip">○ Transportista</span>
                  <span className="signature-chip">○ Receptor</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="warning-banner">
          <span className="warning-icon">⚠️</span>
          <div className="warning-text">
            Al firmar, aceptas los términos de la transacción y esta quedará registrada de forma inmutable en blockchain.
          </div>
        </div>

        <div className="action-buttons">
          <button type="button" className="action-btn reject" id="rejectBtn" onClick={handleReject}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>RECHAZAR</span>
          </button>
          <button type="button" className="action-btn confirm" id="confirmBtn" onClick={handleConfirm}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>FIRMAR Y CONFIRMAR</span>
          </button>
        </div>

        <div className="glass-card biometric-card">
          <div className="biometric-header">
            <span className="icon">🔐</span>
            <h3>AUTENTICACIÓN BIOMÉTRICA</h3>
          </div>

          <p className="biometric-description">
            Requiere autenticación biométrica para firmar la transacción de forma segura
          </p>

          <div className="biometric-options">
            <button type="button" className="biometric-btn" id="fingerprintBtn" onClick={() => handleBiometric('fingerprint')}>
              <div className="biometric-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 11c0 3.5-2.5 6-6 6" />
                  <path d="M12 11c0 3.5 2.5 6 6 6" />
                  <path d="M12 11V3" />
                  <path d="M12 11c0-3.5 2.5-6 6-6" />
                  <path d="M12 11c0-3.5-2.5-6-6-6" />
                </svg>
              </div>
              <span className="biometric-label">Huella dactilar</span>
            </button>
            <button type="button" className="biometric-btn" id="faceBtn" onClick={() => handleBiometric('face')}>
              <div className="biometric-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z" />
                  <path d="M12 8v4" />
                  <path d="M12 16h.01" />
                </svg>
              </div>
              <span className="biometric-label">Reconocimiento facial</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
