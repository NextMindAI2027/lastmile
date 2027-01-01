import { useEffect, useState } from 'react';
import { QrStandardCard } from '../../../shared/qr/QrStandard';
import QrToast, { useQrToast } from '../../../shared/qr/QrToast';
import './qr-asignacion.css';

const QR_SEED = 'b8g4-0c3d-5e2f-9g6b';

const BLOCKCHAIN_HISTORY = [
  { date: '15/03 10:00', type: 'SOLICITUD', status: 'COMPLETA', hash: '0x4f3a...9c2b', complete: true },
  { date: '15/03 11:30', type: 'PUJA', status: 'COMPLETA', hash: '0x8b2d...4e1f', complete: true },
  { date: '15/03 12:00', type: 'ASIGNACIÓN', status: 'PENDIENTE', hash: '0xa1c9...7f3d', complete: false },
];

type Props = {
  embedded?: boolean;
};

export default function QRAsignacionPage({ embedded = false }: Props = {}) {
  const { toast, showToast } = useQrToast();
  const [generatedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('qr-asignacion-standalone');
    const timer = window.setTimeout(() => {
      showToast('Asignación registrada en blockchain', 'success');
    }, 1000);
    return () => {
      window.clearTimeout(timer);
      document.body.classList.remove('qr-asignacion-standalone');
    };
  }, [embedded, showToast]);

  return (
    <div className="legacy-page qr-asignacion-page">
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
          <h1 className="header-title">CONFIRMAR ASIGNACIÓN</h1>
          <span className="step-indicator">Paso 3/3</span>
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
            <h2>¡Has aceptado la puja!</h2>
            <p>El transportista ha sido asignado exitosamente</p>
          </div>
        </div>

        <div className="glass-card transporter-card">
          <div className="transporter-header">
            <span className="icon">🚚</span>
            <h3>TRANSPORTISTA ASIGNADO</h3>
          </div>

          <div className="transporter-info">
            <div className="transporter-avatar">TR</div>
            <div className="transporter-details">
              <div className="transporter-name">Transportes Rápidos S.A.S</div>
              <div className="transporter-meta">
                <span className="rating">
                  <svg viewBox="0 0 24 24">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                  4.8
                </span>
                <span className="verified-badge">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  Verificado
                </span>
              </div>
            </div>
          </div>

          <div className="transporter-stats">
            <div className="stat-item">
              <span className="stat-icon">💵</span>
              <div className="stat-content">
                <span className="stat-label">Flete</span>
                <span className="stat-value price">$ 38.000</span>
              </div>
            </div>
            <div className="stat-item">
              <span className="stat-icon">⏱</span>
              <div className="stat-content">
                <span className="stat-label">Tiempo estimado</span>
                <span className="stat-value">8 horas</span>
              </div>
            </div>
            <div className="stat-item">
              <span className="stat-icon">📅</span>
              <div className="stat-content">
                <span className="stat-label">Recogida</span>
                <span className="stat-value">15/03/2025</span>
              </div>
            </div>
            <div className="stat-item">
              <span className="stat-icon">🕐</span>
              <div className="stat-content">
                <span className="stat-label">Hora</span>
                <span className="stat-value">14:00</span>
              </div>
            </div>
          </div>
        </div>

        <div className="glass-card qr-card">
          <QrStandardCard
            caseType="assignment"
            value={QR_SEED}
            subtitle="Asignación del transportista"
            generatedAt={generatedAt}
            locationFallback="No aplica para este código"
            qrId="qrCode"
            timerId="qrTimer"
            timerTextId="timerText"
            onRegenerate={() => {
              showToast('El código de asignación se mantiene vigente', 'info');
            }}
          >
            <div className="qr-status">
              <div className="status-row">
                <span className="status-label">Estado transacción</span>
                <span className="status-badge pending">
                  <span className="status-dot" />
                  Esperando firma del transportista
                </span>
              </div>
              <div className="status-row">
                <span className="status-label">Firmas</span>
                <div className="signatures">
                  <span className="signature-chip signed">✓ Remitente</span>
                  <span className="signature-chip">○ Transportista</span>
                </div>
              </div>
            </div>
          </QrStandardCard>
        </div>

        <div className="glass-card history-card">
          <div className="history-header">
            <span className="icon">📜</span>
            <h3>HISTORIAL DE TRANSACCIONES BLOCKCHAIN</h3>
          </div>

          <table className="history-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {BLOCKCHAIN_HISTORY.map(entry => (
                <tr key={entry.date}>
                  <td>
                    <div className="history-date">{entry.date}</div>
                  </td>
                  <td>
                    <span className="history-type">{entry.type}</span>
                  </td>
                  <td>
                    <span className={`history-status ${entry.complete ? 'complete' : 'pending'}`}>
                      <span className="status-dot" />
                      {entry.status}
                    </span>
                  </td>
                  <td>
                    <span className="history-hash">{entry.hash}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="history-mobile">
            {BLOCKCHAIN_HISTORY.map(entry => (
              <div className="history-item-mobile" key={`mobile-${entry.date}`}>
                <div className="history-item-header">
                  <span className="history-item-date">{entry.date}</span>
                  <span className="history-type">{entry.type}</span>
                </div>
                <div className="history-item-details">
                  <div className="history-item-row">
                    <span className="history-item-label">Estado</span>
                    <span className={`history-status ${entry.complete ? 'complete' : 'pending'}`}>
                      <span className="status-dot" />
                      {entry.status}
                    </span>
                  </div>
                  <div className="history-item-row">
                    <span className="history-item-label">Hash</span>
                    <span className="history-hash">{entry.hash}</span>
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
