import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import TransactionDetailModal from '../components/TransactionDetailModal';
import type {
  BlockchainNetworkSnapshot,
  BlockchainNodeRole,
  BlockchainToastType,
  BlockchainTransaction,
} from '../models/vrificacionblockchain.model';
import { vrificacionblockchainService } from '../services/vrificacionblockchain.service';
import './vrificacion-blockchain.css';

type ToastState = {
  message: string;
  type: BlockchainToastType;
  visible: boolean;
} | null;

const ROLE_LABELS: Record<BlockchainNodeRole, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
};

type PageProps = {
  snapshot: BlockchainNetworkSnapshot;
  lastBlockAge: number;
  refreshing: boolean;
  toast: ToastState;
  onBack: () => void;
  onRefresh: () => void;
  onTransactionClick: (hash: string) => void;
};

function BlockchainPageView({
  snapshot,
  lastBlockAge,
  refreshing,
  toast,
  onBack,
  onRefresh,
  onTransactionClick,
}: PageProps) {
  const handleTransactionKeyDown = (
    event: ReactKeyboardEvent<HTMLElement>,
    hash: string,
  ) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onTransactionClick(hash);
  };

  return (
    <div className="vrificacion-blockchain-page">
      <div className="bg-blob blob-1" aria-hidden="true" />
      <div className="bg-blob blob-2" aria-hidden="true" />
      <div className="bg-blob blob-3" aria-hidden="true" />

      <div
        className={`toast${toast ? ` ${toast.type}` : ''}${toast?.visible ? ' show' : ''}`}
        id="toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ width: 18, height: 18 }}
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <header className="header">
        <div className="header-content">
          <button className="back-btn" id="backBtn" type="button" onClick={onBack}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">🔗 VERIFICACIÓN EN BLOCKCHAIN</h1>
          <button
            className={`refresh-btn${refreshing ? ' refreshing' : ''}`}
            id="refreshBtn"
            type="button"
            onClick={onRefresh}
            aria-busy={refreshing}
            aria-label="Actualizar datos de la red blockchain"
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
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>Actualizar</span>
          </button>
        </div>
      </header>

      <main className="main-container">
        <div className="network-status-card">
          <div className="card-header">
            <span className="icon" aria-hidden="true">🌐</span>
            <h3>ESTADO DE LA RED</h3>
          </div>

          <div className="status-metrics">
            <div className="metric-item">
              <div className="metric-label">Estado de la red</div>
              <div className={`metric-value${snapshot.connected ? ' connected' : ''}`}>
                <span className="status-dot" aria-hidden="true" />
                <span>{snapshot.connected ? 'CONECTADO' : 'DESCONECTADO'}</span>
              </div>
            </div>

            <div className="metric-item">
              <div className="metric-label">Nodos activos</div>
              <div className="metric-value">
                <span>{snapshot.activeNodes}/{snapshot.totalNodes}</span>
              </div>
              <div className="metric-sub">
                {snapshot.nodes.map(node => ROLE_LABELS[node.role]).join(', ')}
              </div>
            </div>

            <div className="metric-item">
              <div className="metric-label">Último bloque</div>
              <div className="metric-value mono">
                <span>#{snapshot.lastBlockNumber}</span>
              </div>
              <div className="metric-sub">Hace {lastBlockAge} segundos</div>
            </div>

            <div className="metric-item">
              <div className="metric-label">Consenso</div>
              <div className={`metric-value${snapshot.consensus ? ' connected' : ''}`}>
                {snapshot.consensus ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ width: 16, height: 16 }}
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : null}
                <span>{snapshot.consensus ? 'Sincronizado' : 'Sin consenso'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="nodes-card">
          <div className="card-header">
            <span className="icon" aria-hidden="true">🖥️</span>
            <h3>NODOS DE LA RED</h3>
          </div>

          <table className="nodes-table">
            <thead>
              <tr>
                <th>Nodo</th>
                <th>Estado</th>
                <th>Bloques</th>
                <th>Latencia</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.nodes.map(node => (
                <tr key={node.id}>
                  <td>
                    <div className="node-name">
                      <div className={`node-icon ${node.role}`} aria-hidden="true">{node.icon}</div>
                      <span>{node.name}</span>
                    </div>
                  </td>
                  <td>
                    <span className="node-status active">
                      <span className="status-dot" aria-hidden="true" />
                      ACTIVO
                    </span>
                  </td>
                  <td><span className="node-blocks">{node.blocks}</span></td>
                  <td><span className="node-latency">{node.latencyMs}ms</span></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="nodes-mobile">
            {snapshot.nodes.map(node => (
              <div className="node-card-mobile" key={node.id}>
                <div className="node-card-header">
                  <div className={`node-icon ${node.role}`} aria-hidden="true">{node.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                      {node.name}
                    </div>
                    <span className="node-status active">
                      <span className="status-dot" aria-hidden="true" />
                      ACTIVO
                    </span>
                  </div>
                </div>
                <div className="node-card-details">
                  <div className="node-detail-item">
                    <span className="node-detail-label">Bloques</span>
                    <span className="node-detail-value mono">{node.blocks}</span>
                  </div>
                  <div className="node-detail-item">
                    <span className="node-detail-label">Latencia</span>
                    <span className="node-detail-value mono" style={{ color: 'var(--accent)' }}>
                      {node.latencyMs}ms
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="transactions-card">
          <div className="card-header">
            <span className="icon" aria-hidden="true">📜</span>
            <h3>ÚLTIMAS TRANSACCIONES</h3>
          </div>

          <table className="transactions-table">
            <thead>
              <tr>
                <th>Hash</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th>Hace</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.transactions.map(transaction => (
                <tr
                  key={transaction.hash}
                  data-tx={transaction.hash}
                  tabIndex={0}
                  title={`Ver detalle de ${transaction.hash}`}
                  onClick={() => onTransactionClick(transaction.hash)}
                  onKeyDown={event => handleTransactionKeyDown(event, transaction.hash)}
                >
                  <td><span className="tx-hash">{transaction.hash}</span></td>
                  <td><span className={`tx-type ${transaction.type}`}>{transaction.typeLabel}</span></td>
                  <td>
                    <span className="tx-status">
                      ✅ {transaction.confirmations}/{transaction.totalNodes}
                    </span>
                  </td>
                  <td><span className="tx-time">{transaction.ageLabel}</span></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="transactions-mobile">
            {snapshot.transactions.map(transaction => (
              <div
                className="tx-card-mobile"
                key={transaction.hash}
                data-tx={transaction.hash}
                tabIndex={0}
                title={`Ver detalle de ${transaction.hash}`}
                onClick={() => onTransactionClick(transaction.hash)}
                onKeyDown={event => handleTransactionKeyDown(event, transaction.hash)}
              >
                <div className="tx-card-header">
                  <span className="tx-hash">{transaction.hash}</span>
                  <span className={`tx-type ${transaction.type}`}>{transaction.typeLabel}</span>
                </div>
                <div className="tx-card-details">
                  <div className="node-detail-item">
                    <span className="node-detail-label">Estado</span>
                    <span className="tx-status">
                      ✅ {transaction.confirmations}/{transaction.totalNodes}
                    </span>
                  </div>
                  <div className="node-detail-item">
                    <span className="node-detail-label">Hace</span>
                    <span className="node-detail-value">{transaction.ageLabel}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function VrificacionBlockChainPage() {
  const [snapshot] = useState(() => vrificacionblockchainService.getNetworkSnapshot());
  const [toast, setToast] = useState<ToastState>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastBlockAge, setLastBlockAge] = useState(snapshot.initialBlockAgeSeconds);
  const [selectedTransaction, setSelectedTransaction] = useState<BlockchainTransaction | null>(null);

  const mountedRef = useRef(true);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const initialToastTimerRef = useRef<number | undefined>(undefined);
  const refreshTimerRef = useRef<number | undefined>(undefined);
  const refreshingRef = useRef(false);

  const showToast = useCallback((message: string, type: BlockchainToastType = 'info') => {
    if (!mountedRef.current) return;
    setToast({ message, type, visible: true });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setToast(current => (current ? { ...current, visible: false } : current));
    }, 3000);
  }, []);

  useEffect(() => {
    initialToastTimerRef.current = window.setTimeout(() => {
      showToast('Red blockchain conectada - 3 nodos activos', 'success');
    }, 800);

    return () => window.clearTimeout(initialToastTimerRef.current);
  }, [showToast]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setLastBlockAge(current => current + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => () => {
    mountedRef.current = false;
    window.clearTimeout(toastTimerRef.current);
    window.clearTimeout(initialToastTimerRef.current);
    window.clearTimeout(refreshTimerRef.current);
  }, []);

  const handleBack = useCallback(() => {
    window.history.back();
  }, []);

  const handleRefresh = useCallback(() => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    showToast('Actualizando datos de la red...', 'info');

    window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      refreshingRef.current = false;
      setRefreshing(false);
      showToast('Datos actualizados correctamente', 'success');
    }, 1000);
  }, [showToast]);

  const handleTransactionClick = useCallback((hash: string) => {
    const transaction = vrificacionblockchainService.findTransaction(hash);
    if (!transaction) {
      showToast(`No se encontró la transacción ${hash}`, 'error');
      return;
    }
    setSelectedTransaction(transaction);
    showToast(`Detalles de transacción: ${hash}`, 'info');
  }, [showToast]);

  const closeTransactionModal = useCallback(() => {
    setSelectedTransaction(null);
  }, []);

  return (
    <>
      <BlockchainPageView
        snapshot={snapshot}
        lastBlockAge={lastBlockAge}
        refreshing={refreshing}
        toast={toast}
        onBack={handleBack}
        onRefresh={handleRefresh}
        onTransactionClick={handleTransactionClick}
      />
      {selectedTransaction ? (
        <TransactionDetailModal
          transaction={selectedTransaction}
          onClose={closeTransactionModal}
        />
      ) : null}
    </>
  );
}
