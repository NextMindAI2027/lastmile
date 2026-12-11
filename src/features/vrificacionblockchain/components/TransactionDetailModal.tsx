import { useEffect, useRef } from 'react';
import type { BlockchainTransaction } from '../models/vrificacionblockchain.model';

type Props = {
  transaction: BlockchainTransaction;
  onClose: () => void;
};

export default function TransactionDetailModal({ transaction, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const confirmed = transaction.confirmations >= transaction.totalNodes;

  useEffect(() => {
    const previousActiveElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousActiveElement?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="blockchain-tx-overlay"
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="blockchain-tx-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="blockchainTxTitle"
      >
        <header className="blockchain-tx-header">
          <div className="blockchain-tx-heading">
            <span className="blockchain-tx-heading-icon" aria-hidden="true">🔗</span>
            <div>
              <h2 id="blockchainTxTitle">Transacción verificada</h2>
              <p className="blockchain-tx-subtitle">Detalle registrado en la red blockchain</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="blockchain-tx-close"
            aria-label="Cerrar detalle de transacción"
            onClick={onClose}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="blockchain-tx-body">
          <div className="blockchain-tx-summary">
            <span className={`tx-type ${transaction.type}`}>{transaction.typeLabel}</span>
            <span className={`tx-status${confirmed ? '' : ' pending'}`}>
              {confirmed ? '✅' : '⏳'} {transaction.confirmations}/{transaction.totalNodes}
            </span>
          </div>

          <div className="blockchain-tx-grid">
            <div className="blockchain-tx-item">
              <span className="blockchain-tx-label">Hash</span>
              <span className="blockchain-tx-value mono">{transaction.hash}</span>
            </div>
            <div className="blockchain-tx-item">
              <span className="blockchain-tx-label">Bloque</span>
              <span className="blockchain-tx-value mono">#{transaction.blockNumber}</span>
            </div>
            <div className="blockchain-tx-item">
              <span className="blockchain-tx-label">Confirmaciones</span>
              <span className="blockchain-tx-value">
                {transaction.confirmations}/{transaction.totalNodes}
              </span>
            </div>
            <div className="blockchain-tx-item">
              <span className="blockchain-tx-label">Registrada</span>
              <span className="blockchain-tx-value">Hace {transaction.ageLabel}</span>
            </div>
          </div>

          <h3 className="blockchain-tx-section-title">Verificación</h3>
          <ol className="blockchain-tx-timeline">
            <li className="blockchain-tx-step done">
              <span className="blockchain-tx-step-dot" aria-hidden="true">✓</span>
              <div>
                <p className="blockchain-tx-step-title">Difundida a la red</p>
                <p className="blockchain-tx-step-detail">Transacción registrada hace {transaction.ageLabel}</p>
              </div>
            </li>
            <li className={`blockchain-tx-step${confirmed ? ' done' : ' pending'}`}>
              <span className="blockchain-tx-step-dot" aria-hidden="true">{confirmed ? '✓' : '…'}</span>
              <div>
                <p className="blockchain-tx-step-title">Validada por los nodos</p>
                <p className="blockchain-tx-step-detail">
                  {transaction.confirmations} de {transaction.totalNodes} confirmaciones recibidas
                </p>
              </div>
            </li>
            <li className={`blockchain-tx-step${confirmed ? ' done' : ' pending'}`}>
              <span className="blockchain-tx-step-dot" aria-hidden="true">{confirmed ? '✓' : '…'}</span>
              <div>
                <p className="blockchain-tx-step-title">Confirmada en blockchain</p>
                <p className="blockchain-tx-step-detail">Incluida en el bloque #{transaction.blockNumber}</p>
              </div>
            </li>
          </ol>
        </div>

        <footer className="blockchain-tx-footer">
          <button type="button" className="blockchain-tx-action" onClick={onClose}>
            Cerrar
          </button>
        </footer>
      </div>
    </div>
  );
}
