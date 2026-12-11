import { useCallback, useEffect, useRef, useState } from 'react';
import { SEQUENCE_MESSAGES, SEQUENCE_PARTICIPANTS } from '../utils/diagramasecuencia.data';
import './diagramasecuencia.css';

type ToastType = 'info' | 'success' | 'error';
type ToastState = { message: string; type: ToastType } | null;

const TOAST_DURATION_MS = 3000;
const INITIAL_TOAST_DELAY_MS = 800;

export default function DiagramasecuenciaPage() {
  const [toast, setToast] = useState<ToastState>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    setToastVisible(true);
    if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('diagramasecuencia-page');
    document.body.classList.add('diagramasecuencia-page');

    const initialToastTimer = window.setTimeout(() => {
      showToast('🔄 Diagrama de secuencia cargado - 28 pasos', 'success');
    }, INITIAL_TOAST_DELAY_MS);

    return () => {
      window.clearTimeout(initialToastTimer);
      if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
      document.documentElement.classList.remove('diagramasecuencia-page');
      document.body.classList.remove('diagramasecuencia-page');
    };
  }, [showToast]);

  const handleMessageClick = (index: number, label: string) => {
    showToast(`Paso ${index + 1}: ${label}`, 'info');
  };

  return (
    <div className="diagramasecuencia-page-root">
      <div className="bg-blob blob-1" aria-hidden="true" />
      <div className="bg-blob blob-2" aria-hidden="true" />
      <div className="bg-blob blob-3" aria-hidden="true" />

      <div className={`toast ${toast?.type ?? 'info'}${toastVisible ? ' show' : ''}`} role="status" aria-live="polite">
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
        <span>{toast?.message ?? 'Mensaje'}</span>
      </div>

      <header className="header">
        <div className="header-content">
          <button type="button" className="back-btn" onClick={() => window.history.back()}>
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
          <h1 className="header-title">📊 DIAGRAMA DE SECUENCIA UML</h1>
          <button
            type="button"
            className="legend-btn"
            onClick={() => showToast('📊 Diagrama de secuencia UML - 28 interacciones', 'info')}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>Leyenda</span>
          </button>
        </div>
      </header>

      <main className="main-container">
        <div className="glass-card" style={{ animation: 'fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.1s backwards' }}>
          <div className="card-header">
            <span className="icon">🔄</span>
            <h3>INTERACCIONES DEL SISTEMA</h3>
          </div>

          <div className="diagram-wrapper">
            <div className="sequence-diagram">
              <div className="participants">
                {SEQUENCE_PARTICIPANTS.map(participant => (
                  <div className="participant" key={participant.role}>
                    <div className={`participant-icon ${participant.role}`}>{participant.icon}</div>
                    <div className="participant-name">{participant.name}</div>
                    <div className="participant-role">{participant.detail}</div>
                  </div>
                ))}
              </div>

              <div className="lifelines">
                {SEQUENCE_PARTICIPANTS.map(participant => (
                  <div className={`lifeline ${participant.role}`} key={participant.role} />
                ))}

                {SEQUENCE_MESSAGES.map((message, index) => (
                  <div
                    className="message"
                    key={message.id}
                    style={{ top: message.top }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Paso ${message.number}: ${message.label}`}
                    onClick={() => handleMessageClick(index, message.label)}
                    onKeyDown={event => {
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      handleMessageClick(index, message.label);
                    }}
                  >
                    <div
                      className={`message-arrow${message.reverse ? ' reverse' : ''}`}
                      style={{ left: message.left, width: message.width }}
                    />
                    <div className="message-label">
                      <span className="message-number">{message.number}</span>
                      {message.label}
                    </div>
                    <div className="message-description">{message.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
