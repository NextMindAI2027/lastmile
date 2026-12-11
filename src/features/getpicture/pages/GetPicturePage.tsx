import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type { CapturedPicture } from '../models/getpicture.model';
import {
  MAX_IMAGE_FILE_BYTES,
  buildJpegFileName,
  captureVideoFrame,
  compressImageFile,
} from '../../../utils/image';
import './get-picture.css';

type StatusState = 'idle' | 'loading' | 'success' | 'error';

const INITIAL_HINT = 'La vista de cámara aparecerá aquí cuando la actives.';

function cameraErrorMessage(error: unknown): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Permiso de cámara denegado. Habilita la cámara en el navegador o sube una imagen.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
    return 'No se encontró una cámara disponible. Sube una imagen desde tu dispositivo.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'La cámara está siendo usada por otra aplicación. Ciérrala o sube una imagen.';
  }
  if (name === 'AbortError') {
    return 'No fue posible iniciar la cámara. Inténtalo de nuevo o sube una imagen.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'No fue posible iniciar la cámara. Inténtalo de nuevo o sube una imagen.';
}

export default function GetPicturePage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadRequestRef = useRef(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [picture, setPicture] = useState<CapturedPicture | null>(null);
  const [hint, setHint] = useState(INITIAL_HINT);
  const [status, setStatus] = useState('Cámara apagada.');
  const [statusState, setStatusState] = useState<StatusState>('idle');

  const setNotice = useCallback((message: string, state: StatusState) => {
    setStatus(message);
    setStatusState(state);
  }, []);

  const releaseCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // El elemento puede estar desmontado; no hay nada que pausar.
      }
      video.srcObject = null;
    }
  }, []);

  useEffect(() => {
    document.body.classList.add('get-picture-standalone');
    return () => {
      document.body.classList.remove('get-picture-standalone');
      uploadRequestRef.current += 1;
      releaseCamera();
    };
  }, [releaseCamera]);

  const handleStartCamera = async () => {
    if (cameraActive || starting) return;

    if (!window.isSecureContext) {
      setHint('La cámara requiere HTTPS o localhost. Puedes subir una imagen.');
      setNotice(
        'La cámara requiere un contexto seguro (HTTPS o localhost). Sube una imagen desde tu dispositivo.',
        'error',
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setHint('Este navegador no permite acceder a la cámara. Puedes subir una imagen.');
      setNotice(
        'La cámara no está disponible en este navegador. Usa “Subir archivo” para adjuntar una imagen.',
        'error',
      );
      return;
    }

    setStarting(true);
    setNotice('Solicitando permiso de cámara…', 'loading');
    releaseCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        return;
      }
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);
      setHint('Vista de cámara activa. Encuadra la evidencia y toma la foto.');
      setNotice('Cámara activa. Encuadra la evidencia y toma la foto.', 'success');
    } catch (error) {
      releaseCamera();
      setCameraActive(false);
      setHint('No fue posible activar la cámara. Puedes subir una imagen.');
      setNotice(cameraErrorMessage(error), 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !cameraActive) {
      setNotice('Activa la cámara antes de tomar la foto.', 'error');
      return;
    }

    try {
      const captured = captureVideoFrame(video, {
        maxSide: 1600,
        quality: 0.85,
        fileNamePrefix: 'foto',
      });
      setPicture({
        ...captured,
        source: 'camera',
        capturedAt: new Date().toISOString(),
      });
      releaseCamera();
      setCameraActive(false);
      setHint('Foto capturada. Revisa la vista previa o vuelve a activar la cámara.');
      setNotice('Foto capturada. Revísala y guárdala como JPG.', 'success');
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : 'No fue posible capturar la fotografía.',
        'error',
      );
    }
  };

  const handleUploadClick = () => {
    uploadInputRef.current?.click();
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setHint('No se pudo cargar el archivo. Selecciona una imagen JPG, PNG o WEBP.');
      setNotice('El archivo debe ser una imagen (JPG, PNG o WEBP).', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setHint('La imagen supera el tamaño permitido. Selecciona un archivo más pequeño.');
      setNotice('La imagen es demasiado grande (máximo 10 MB).', 'error');
      return;
    }

    const requestId = uploadRequestRef.current + 1;
    uploadRequestRef.current = requestId;
    releaseCamera();
    setCameraActive(false);
    setHint('Procesando la imagen seleccionada…');
    setNotice('Procesando la imagen seleccionada…', 'loading');

    try {
      const compressed = await compressImageFile(file, {
        maxSide: 1600,
        quality: 0.85,
        fileNamePrefix: 'foto',
      });
      if (uploadRequestRef.current !== requestId) return;
      setPicture({
        ...compressed,
        source: 'upload',
        capturedAt: new Date().toISOString(),
      });
      setHint('Imagen cargada. Revisa la vista previa y guárdala como JPG.');
      setNotice('Imagen cargada. Ya puedes guardarla como JPG.', 'success');
    } catch (error) {
      if (uploadRequestRef.current !== requestId) return;
      setHint('No se pudo procesar la imagen. Intenta con otro archivo.');
      setNotice(
        error instanceof Error ? error.message : 'No fue posible procesar la imagen seleccionada.',
        'error',
      );
    }
  };

  const handleSave = () => {
    if (!picture) return;
    const link = document.createElement('a');
    link.href = picture.dataUrl;
    link.download = picture.fileName || buildJpegFileName('foto');
    document.body.appendChild(link);
    link.click();
    link.remove();
    setNotice('Fotografía guardada como JPG.', 'success');
  };

  const handleVideoPlaying = () => {
    setCameraActive(true);
    setHint('Vista de cámara activa. Encuadra la evidencia y toma la foto.');
    setStatus(current =>
      current.startsWith('Solicitando') || current === 'Cámara apagada.' || current.startsWith('Cámara activa')
        ? 'Cámara activa. Encuadra la evidencia y toma la foto.'
        : current,
    );
    setStatusState(current =>
      current === 'error' ? current : current === 'loading' ? 'success' : current,
    );
  };

  const handleVideoEmptied = () => {
    setCameraActive(false);
  };

  return (
    <div className="legacy-page get-picture-page">
      <div className="ec-shell" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
        <main className="ec-content" style={{ width: 'min(920px,100%)' }}>
          <header className="ec-page-heading">
            <div>
              <p className="ec-eyebrow">Envío Fácil · Evidencia</p>
              <h1 className="ec-title">Tomar fotografía</h1>
              <p className="ec-subtitle">
                Activa la cámara, captura una imagen y guárdala en tu dispositivo.
              </p>
            </div>
            <Link className="ec-button" to="/app/home">
              Volver al inicio
            </Link>
          </header>

          <section className="ec-card ec-panel" data-ec-camera aria-labelledby="camera-title">
            <h2 className="ec-panel-title" id="camera-title">
              Captura de fotografía
            </h2>
            <p className="ec-panel-description">
              El navegador solicitará permiso para usar la cámara.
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
                    hidden={!cameraActive}
                    aria-label="Vista previa de cámara"
                    onPlaying={handleVideoPlaying}
                    onEmptied={handleVideoEmptied}
                  />
                  <p className="ec-media-placeholder" data-camera-hint hidden={cameraActive}>
                    {hint}
                  </p>
                </div>
                <p
                  className="ec-media-status"
                  data-ec-media-status
                  role="status"
                  aria-live="polite"
                  data-state={statusState}
                >
                  {status}
                </p>
              </div>

              <div className="ec-form">
                <div className="ec-form-actions">
                  <button
                    className="ec-button ec-button-primary"
                    type="button"
                    data-ec-camera-start
                    disabled={cameraActive || starting}
                    onClick={() => void handleStartCamera()}
                  >
                    {starting ? 'Activando…' : cameraActive ? 'Cámara activa' : 'Activar cámara'}
                  </button>
                  <button
                    className="ec-button"
                    type="button"
                    data-ec-camera-capture
                    disabled={!cameraActive || starting}
                    onClick={handleCapture}
                  >
                    Tomar foto
                  </button>
                  <button
                    className="ec-button"
                    type="button"
                    data-ec-camera-save
                    disabled={!picture}
                    onClick={handleSave}
                  >
                    Guardar foto
                  </button>
                  <button className="ec-button" type="button" onClick={handleUploadClick}>
                    Subir archivo
                  </button>
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={event => void handleUpload(event)}
                  />
                </div>

                <div className="ec-card ec-panel">
                  <p className="ec-panel-title">Foto capturada</p>
                  <p className="ec-panel-description">La imagen se descarga como archivo JPG.</p>
                  <img
                    data-ec-camera-preview
                    alt="Fotografía capturada"
                    hidden={!picture}
                    src={picture?.dataUrl}
                    style={{ width: '100%', marginTop: 14, borderRadius: 10 }}
                  />
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
