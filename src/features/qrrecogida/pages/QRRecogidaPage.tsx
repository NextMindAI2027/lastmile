import { useEffect, useRef, useState } from 'react';
import QrToast, { useQrToast } from '../../../shared/qr/QrToast';
import './qr-recogida.css';

type HistoryType = 'recogida' | 'puja' | 'asignacion';

type HistoryEntry = {
  id: number;
  type: HistoryType;
  time: string;
  packageLabel: string;
  badgeLabel: string;
  description: string;
};

const INITIAL_HISTORY: HistoryEntry[] = [
  {
    id: 1,
    type: 'recogida',
    time: '12:30',
    packageLabel: 'Paquete #002',
    badgeLabel: 'Recogida',
    description: 'Confirmación de recogida del paquete',
  },
  {
    id: 2,
    type: 'puja',
    time: '11:15',
    packageLabel: 'Paquete #001',
    badgeLabel: 'Puja',
    description: 'Oferta de flete enviada',
  },
  {
    id: 3,
    type: 'asignacion',
    time: '10:45',
    packageLabel: 'Paquete #003',
    badgeLabel: 'Asignación',
    description: 'Confirmación de asignación al transportista',
  },
];

const pad = (value: number) => String(value).padStart(2, '0');

function HistoryTypeIcon({ type }: { type: HistoryType }) {
  if (type === 'puja') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    );
  }
  if (type === 'asignacion') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="8.5" cy="7" r="4" />
        <polyline points="17 11 19 13 23 9" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    </svg>
  );
}

export default function QRRecogidaPage() {
  const { toast, showToast } = useQrToast();
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [scanSeconds, setScanSeconds] = useState(0);
  const [flashOn, setFlashOn] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(INITIAL_HISTORY);

  useEffect(() => {
    document.body.classList.add('qr-recogida-standalone');
    const timer = window.setInterval(() => setScanSeconds(current => current + 1), 1000);
    const initialToast = window.setTimeout(() => {
      showToast('📷 Cámara activa — Modo recogida de paquete', 'info');
    }, 600);
    const tipToast = window.setTimeout(() => {
      showToast('💡 Asegúrate de tener buena iluminación para un escaneo rápido', 'warning');
    }, 5000);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(initialToast);
      window.clearTimeout(tipToast);
      document.body.classList.remove('qr-recogida-standalone');
    };
  }, [showToast]);

  const toggleFlash = () => {
    const next = !flashOn;
    setFlashOn(next);
    showToast(next ? '🔦 Flash activado' : 'Flash desactivado', 'info');
  };

  const clearHistory = () => {
    if (!window.confirm('¿Deseas limpiar el historial de escaneos?')) return;
    setHistory([]);
    showToast('Historial limpiado', 'success');
  };

  return (
    <div className="legacy-page qr-recogida-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <QrToast toast={toast} />

      <header className="header">
        <div className="header-content">
          <button className="back-btn" type="button" onClick={() => window.history.back()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">ESCANEAR CÓDIGO QR RECOGIDA TRANSPORTADOR</h1>
          <span className="role-badge">
            <span className="dot" />
            <span>🚚 Transportista</span>
          </span>
        </div>
      </header>

      <main className="main-container">
        <div className="glass-card camera-card">
          <div className="camera-viewport">
            <div className="camera-overlay-top">
              <div className="camera-status">
                <span className="rec-dot" />
                <span>CÁMARA ACTIVA</span>
              </div>
              <div className="camera-counter">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span id="scanTimer">{`${pad(Math.floor(scanSeconds / 60))}:${pad(scanSeconds % 60)}`}</span>
              </div>
            </div>

            <div className="scan-frame">
              <div className="scan-corner tl" />
              <div className="scan-corner tr" />
              <div className="scan-corner bl" />
              <div className="scan-corner br" />
              <div className="scan-line" />

              <div className="qr-preview">
                <svg viewBox="0 0 29 29" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <rect width="29" height="29" fill="white" />
                  <rect x="0" y="0" width="7" height="7" fill="#0a0e27" />
                  <rect x="1" y="1" width="5" height="5" fill="white" />
                  <rect x="2" y="2" width="3" height="3" fill="#0a0e27" />
                  <rect x="22" y="0" width="7" height="7" fill="#0a0e27" />
                  <rect x="23" y="1" width="5" height="5" fill="white" />
                  <rect x="24" y="2" width="3" height="3" fill="#0a0e27" />
                  <rect x="0" y="22" width="7" height="7" fill="#0a0e27" />
                  <rect x="1" y="23" width="5" height="5" fill="white" />
                  <rect x="2" y="24" width="3" height="3" fill="#0a0e27" />
                  <rect x="9" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="3" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="4" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="2" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="3" width="1" height="1" fill="#0a0e27" />
                  <rect x="9" y="9" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="10" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="11" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="12" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="13" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="14" width="1" height="1" fill="#0a0e27" />
                  <rect x="9" y="15" width="1" height="1" fill="#0a0e27" />
                  <rect x="11" y="17" width="1" height="1" fill="#0a0e27" />
                  <rect x="13" y="19" width="1" height="1" fill="#0a0e27" />
                  <rect x="15" y="21" width="1" height="1" fill="#0a0e27" />
                  <rect x="17" y="23" width="1" height="1" fill="#0a0e27" />
                  <rect x="19" y="25" width="1" height="1" fill="#0a0e27" />
                  <rect x="21" y="9" width="1" height="1" fill="#0a0e27" />
                  <rect x="23" y="11" width="1" height="1" fill="#0a0e27" />
                  <rect x="25" y="13" width="1" height="1" fill="#0a0e27" />
                  <rect x="21" y="15" width="1" height="1" fill="#0a0e27" />
                  <rect x="23" y="17" width="1" height="1" fill="#0a0e27" />
                  <rect x="25" y="19" width="1" height="1" fill="#0a0e27" />
                </svg>
              </div>
            </div>

            <div className="camera-hint">
              <div className="hint-text">
                <span className="hint-icon">👆</span>
                <span>Apunte al código QR del remitente para confirmar la recogida</span>
              </div>
            </div>
          </div>

          <div className="camera-info">
            <div className="search-status">
              <span>🔍 Buscando código QR</span>
              <span className="search-dots">
                <span />
                <span />
                <span />
              </span>
            </div>
            <div className="tip-text">
              <span className="tip-icon">💡</span>
              <span>Consejo: Mantén el código centrado y bien iluminado</span>
            </div>
          </div>

          <div className="camera-actions">
            <button
              className={`camera-action-btn${flashOn ? ' active' : ''}`}
              id="flashBtn"
              type="button"
              onClick={toggleFlash}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span id="flashLabel">{flashOn ? 'Desactivar Flash' : 'Activar Flash'}</span>
            </button>
            <button
              className="camera-action-btn"
              id="galleryBtn"
              type="button"
              onClick={() => {
                galleryInputRef.current?.click();
                showToast('🖼️ Abriendo galería de imágenes...', 'info');
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              <span>Subir imagen</span>
            </button>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) showToast(`🖼️ Imagen seleccionada: ${file.name}`, 'info');
              }}
            />
          </div>
        </div>

        <div className="glass-card history-card">
          <div className="history-card-inner">
            <div className="history-header">
              <div className="history-title">
                <span className="icon">📜</span>
                <span>ESCANEOS RECIENTES</span>
                <span className="history-count">{history.length}</span>
              </div>
              <button className="clear-btn" id="clearBtn" type="button" onClick={clearHistory}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                <span>Limpiar</span>
              </button>
            </div>

            <div className="history-list" id="historyList">
              {history.length === 0 ? (
                <div className="history-empty">
                  <div className="history-empty-icon">📭</div>
                  <p>No hay escaneos recientes</p>
                </div>
              ) : (
                history.map(entry => (
                  <button
                    className="history-item"
                    data-id={entry.id}
                    key={entry.id}
                    type="button"
                    onClick={() => showToast(`Detalles de ${entry.packageLabel} — ${entry.badgeLabel}`, 'info')}
                  >
                    <span className={`history-icon ${entry.type}`}>
                      <HistoryTypeIcon type={entry.type} />
                    </span>
                    <span className="history-content">
                      <span className="history-row-1">
                        <span className="history-time">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          {entry.time}
                        </span>
                        <span className="history-package">{entry.packageLabel}</span>
                        <span className={`history-type-badge ${entry.type}`}>{entry.badgeLabel}</span>
                      </span>
                      <span className="history-row-2">{entry.description}</span>
                    </span>
                    <span className="history-status">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
