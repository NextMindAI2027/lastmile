import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { decodeQrFromVideo, stopMediaStream } from '../../../shared/qr/client';
import './get-info-qr.css';

type StatusState = '' | 'error' | 'success';

export default function GetInfoQRPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | undefined>(undefined);
  const requestRef = useRef(0);
  const startingRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState('Lector apagado.');
  const [statusState, setStatusState] = useState<StatusState>('');
  const [result, setResult] = useState('Aún no se ha leído ningún código.');
  const [hintVisible, setHintVisible] = useState(true);

  const stopScanner = useCallback((message?: string, state: StatusState = '') => {
    requestRef.current += 1;
    startingRef.current = false;
    window.clearInterval(intervalRef.current);
    intervalRef.current = undefined;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // El navegador pudo haber detenido la reproducción.
      }
      video.srcObject = null;
    }
    setScanning(false);
    setHintVisible(true);
    if (message !== undefined) {
      setStatus(message);
      setStatusState(state);
    }
  }, []);

  useEffect(() => {
    document.body.classList.add('get-info-qr-standalone');
    return () => {
      document.body.classList.remove('get-info-qr-standalone');
      stopScanner();
    };
  }, [stopScanner]);

  const startScanner = async () => {
    if (scanning || startingRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('Este navegador no permite acceder a la cámara. Abre la página mediante HTTPS o localhost.');
      setStatusState('error');
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    startingRef.current = true;
    setStatus('Iniciando lector…');
    setStatusState('');
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (requestRef.current !== requestId) {
        stopMediaStream(stream);
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setScanning(true);
      setHintVisible(false);
      setResult('Aún no se ha leído ningún código.');
      setStatus('Apunta la cámara al código QR.');
      setStatusState('');

      intervalRef.current = window.setInterval(() => {
        if (!video || !canvas) return;
        const found = decodeQrFromVideo(video, canvas, {
          maxSide: 720,
          inversionAttempts: 'attemptBoth',
        });
        if (!found) return;
        setResult(found);
        stopScanner('Código QR leído correctamente.', 'success');
      }, 300);
    } catch {
      stopScanner('No se pudo iniciar el lector. Revisa los permisos de cámara y vuelve a intentarlo.', 'error');
    } finally {
      startingRef.current = false;
    }
  };

  return (
    <div className="get-info-qr-page">
      <div className="ec-shell" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
        <main className="ec-content" style={{ width: 'min(920px,100%)' }}>
          <header className="ec-page-heading">
            <div>
              <p className="ec-eyebrow">Envío Fácil · Verificación</p>
              <h1 className="ec-title">Leer código QR</h1>
              <p className="ec-subtitle">
                Escanea un código con la cámara para consultar la información que contiene.
              </p>
            </div>
            <Link className="ec-button" to="/app/home">
              Volver al inicio
            </Link>
          </header>

          <section className="ec-card ec-panel" data-ec-qr-scanner aria-labelledby="qr-title">
            <h2 className="ec-panel-title" id="qr-title">
              Lector QR
            </h2>
            <p className="ec-panel-description">
              La lectura requiere permiso de cámara y un navegador compatible.
            </p>
            <div className="ec-media-layout" style={{ marginTop: 18 }}>
              <div>
                <div className="ec-media-frame">
                  <video
                    ref={videoRef}
                    data-ec-camera-video
                    autoPlay
                    playsInline
                    muted
                    hidden={!scanning}
                    aria-label="Vista previa del lector QR"
                  />
                  {hintVisible && (
                    <p className="ec-media-placeholder" data-qr-hint>
                      Activa el lector y apunta al código QR.
                    </p>
                  )}
                </div>
                <p
                  className="ec-media-status"
                  data-ec-media-status
                  data-state={statusState || undefined}
                  role="status"
                  aria-live="polite"
                >
                  {status}
                </p>
              </div>
              <div className="ec-form">
                <div className="ec-form-actions">
                  <button
                    className="ec-button ec-button-primary"
                    type="button"
                    data-ec-qr-start
                    disabled={scanning}
                    onClick={() => {
                      void startScanner();
                    }}
                  >
                    Activar lector
                  </button>
                  <button
                    className="ec-button"
                    type="button"
                    data-ec-qr-stop
                    disabled={!scanning}
                    onClick={() => stopScanner('Lectura detenida.')}
                  >
                    Detener lector
                  </button>
                </div>
                <div className="ec-card ec-panel">
                  <h3 className="ec-panel-title">Información del código</h3>
                  <p
                    className="ec-panel-description ec-qr-result"
                    data-ec-qr-result
                    aria-live="polite"
                  >
                    {result}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>

      <canvas ref={canvasRef} hidden aria-hidden="true" />
    </div>
  );
}
