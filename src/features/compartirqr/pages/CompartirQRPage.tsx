import { useEffect, useRef, useState } from 'react';
import { copyText, downloadQrImage } from '../../../shared/qr/client';
import QrToast, { useQrToast } from '../../../shared/qr/QrToast';
import './compartir-qr.css';

const SHARE_LINK = 'https://app.entrega.com/validar/a7f3-9b2c-4d1e-8f5a';
const SHARE_TOKEN = 'a7f3-9b2c-4d1e-8f5a';
const SHARE_CODE = '#002';
const SHARE_CONTENT = `https://app.entrega.com/validar/a7f3-9b2c-4d1e-8f5a
Token: a7f3-9b2c-4d1e-8f5a
Paquete: #002
Ruta: Bogotá → Medellín
Remitente: Juan Pérez
Fecha: 15/03/2025 10:00
Hash: 0x4f3a8b2d9c1e...f7a3b2c1d4e5
Bloque: #14523`;

type Props = {
  embedded?: boolean;
};

export default function CompartirQRPage({ embedded = false }: Props = {}) {
  const { toast, showToast } = useQrToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyResetRef = useRef<number | undefined>(undefined);
  const closeTimerRef = useRef<number | undefined>(undefined);
  const modalCloseTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('compartir-qr-standalone');
    const initialToast = window.setTimeout(() => {
      showToast('📤 Selecciona cómo compartir el código QR', 'info');
    }, 600);

    return () => {
      window.clearTimeout(initialToast);
      window.clearTimeout(copyResetRef.current);
      window.clearTimeout(closeTimerRef.current);
      window.clearTimeout(modalCloseTimerRef.current);
      document.body.classList.remove('compartir-qr-standalone');
    };
  }, [embedded, showToast]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModalOpen(false);
    };
    document.addEventListener('keydown', onKeydown);
    return () => document.removeEventListener('keydown', onKeydown);
  }, [modalOpen]);

  const copyLink = async (message: string) => {
    const success = await copyText(SHARE_LINK);
    showToast(success ? message : 'No se pudo copiar el enlace', success ? 'success' : 'warning');
    return success;
  };

  const handlePrimaryCopy = async () => {
    const success = await copyLink('✅ Enlace copiado al portapapeles');
    if (!success) return;
    setCopied(true);
    window.clearTimeout(copyResetRef.current);
    copyResetRef.current = window.setTimeout(() => setCopied(false), 2500);
  };

  const handleShareAction = async (action: string) => {
    switch (action) {
      case 'whatsapp': {
        const text = `Hola, te comparto el código QR para el paquete ${SHARE_CODE}:\n\n${SHARE_LINK}\n\nToken: ${SHARE_TOKEN}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
        showToast('Abriendo WhatsApp...', 'success');
        break;
      }
      case 'email': {
        const subject = `Código QR - Paquete ${SHARE_CODE} - Envío Fácil`;
        const body = `Hola,\n\nTe comparto el código QR para validar la entrega del paquete ${SHARE_CODE}:\n\nEnlace: ${SHARE_LINK}\nToken: ${SHARE_TOKEN}\n\nSaludos,\nJuan Pérez`;
        window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        showToast('Abriendo cliente de correo...', 'success');
        break;
      }
      case 'sms': {
        const text = `Código QR Paquete ${SHARE_CODE}: ${SHARE_LINK}`;
        window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
        showToast('Abriendo mensajes...', 'success');
        break;
      }
      case 'copy':
        await copyLink('✅ Enlace copiado al portapapeles');
        break;
      case 'download': {
        showToast('📥 Descargando imagen del código QR...', 'info');
        const success = await downloadQrImage(SHARE_LINK, 'qr-paquete-002.png');
        showToast(
          success ? '✅ Imagen descargada correctamente' : 'No se pudo descargar la imagen',
          success ? 'success' : 'error',
        );
        break;
      }
      case 'qrtext':
        setModalOpen(true);
        break;
      default:
        break;
    }
  };

  const handleClose = () => {
    showToast('Cerrando pantalla...', 'info');
    closeTimerRef.current = window.setTimeout(() => window.history.back(), 800);
  };

  const handleModalCopy = async () => {
    const success = await copyText(SHARE_CONTENT);
    if (!success) {
      showToast('No se pudo copiar', 'warning');
      return;
    }
    showToast('✅ Contenido del QR copiado', 'success');
    window.clearTimeout(modalCloseTimerRef.current);
    modalCloseTimerRef.current = window.setTimeout(() => setModalOpen(false), 800);
  };

  return (
    <div className="legacy-page compartir-qr-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <QrToast toast={toast} />

      <div
        className={`qr-text-modal${modalOpen ? ' active' : ''}`}
        id="qrTextModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qrTextTitle"
        aria-hidden={!modalOpen}
        onClick={event => {
          if (event.target === event.currentTarget) setModalOpen(false);
        }}
      >
        <div className="qr-text-content">
          <div className="qr-text-header">
            <div className="qr-text-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
            </div>
            <div>
              <div className="qr-text-title" id="qrTextTitle">Código QR en texto</div>
              <div className="qr-text-subtitle">Copia el contenido del código QR</div>
            </div>
          </div>
          <textarea className="qr-text-area" id="qrTextArea" readOnly value={SHARE_CONTENT} />
          <div className="qr-text-actions">
            <button className="qr-text-btn cancel" id="qrTextCancel" type="button" onClick={() => setModalOpen(false)}>
              <span>Cerrar</span>
            </button>
            <button className="qr-text-btn copy" id="qrTextCopy" type="button" onClick={() => { void handleModalCopy(); }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Copiar</span>
            </button>
          </div>
        </div>
      </div>

      <header className="header">
        <div className="header-content">
          <button
            className="back-btn"
            id="backBtn"
            type="button"
            onClick={() => {
              window.clearTimeout(closeTimerRef.current);
              window.history.back();
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">📤 COMPARTIR CÓDIGO QR</h1>
          <button className="close-btn" id="closeBtn" type="button" aria-label="Cerrar" onClick={handleClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      <main className="main-container">
        <div className="glass-card share-card">
          <div className="card-header">
            <span className="icon">📤</span>
            <h3>COMPARTIR CON EL TRANSPORTISTA</h3>
          </div>
          <p className="card-description">
            Selecciona cómo deseas compartir el código QR con el transportista para confirmar la recogida del paquete.
          </p>

          <div className="share-grid">
            <button className="share-option whatsapp" type="button" data-action="whatsapp" onClick={() => { void handleShareAction('whatsapp'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              </div>
              <span className="share-label">WhatsApp</span>
            </button>

            <button className="share-option email" type="button" data-action="email" onClick={() => { void handleShareAction('email'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </div>
              <span className="share-label">Correo electrónico</span>
            </button>

            <button className="share-option sms" type="button" data-action="sms" onClick={() => { void handleShareAction('sms'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <span className="share-label">SMS</span>
            </button>

            <button className="share-option copy" type="button" data-action="copy" onClick={() => { void handleShareAction('copy'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </div>
              <span className="share-label">Copiar enlace</span>
            </button>

            <button className="share-option download" type="button" data-action="download" onClick={() => { void handleShareAction('download'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </div>
              <span className="share-label">Descargar imagen</span>
            </button>

            <button className="share-option qrtext" type="button" data-action="qrtext" onClick={() => { void handleShareAction('qrtext'); }}>
              <div className="share-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
              </div>
              <span className="share-label">Código QR en texto</span>
            </button>
          </div>
        </div>

        <div className="glass-card link-card">
          <div className="link-label">
            <span className="icon">🔗</span>
            <span>Enlace de validación</span>
          </div>

          <div className="link-wrapper">
            <input type="text" className="link-input" id="linkInput" value={SHARE_LINK} readOnly />
            <button
              className="copy-mini-btn"
              id="copyMiniBtn"
              type="button"
              aria-label="Copiar enlace"
              onClick={() => { void copyLink('✅ Enlace copiado'); }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>

          <button className={`primary-cta${copied ? ' copied' : ''}`} id="primaryCopyBtn" type="button" onClick={() => { void handlePrimaryCopy(); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" id="primaryIcon">
              {copied ? (
                <polyline points="20 6 9 17 4 12" />
              ) : (
                <>
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </>
              )}
            </svg>
            <span id="primaryLabel">{copied ? '¡Enlace copiado!' : 'Copiar enlace'}</span>
          </button>

          <div className="info-banner">
            <span className="info-icon">💡</span>
            <div>
              <strong>Consejo:</strong> Comparte este enlace directamente con el transportista para que pueda validar el código QR y confirmar la transacción de forma segura en blockchain.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
