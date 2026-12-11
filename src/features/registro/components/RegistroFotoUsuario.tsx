import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import './registro-foto-usuario.css';

interface RegistroFotoUsuarioProps {
  value: string;
  onChange: (value: string) => void;
}

const MAX_PHOTO_SIDE = 1280;
const PHOTO_QUALITY = 0.86;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer la fotografía.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No fue posible procesar la fotografía.'));
    image.src = source;
  });
}

async function preparePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }
  const original = await readFileAsDataUrl(file);
  const image = await loadImage(original);
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No fue posible procesar la fotografía.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" />
    </svg>
  );
}

export default function RegistroFotoUsuario({ value, onChange }: RegistroFotoUsuarioProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captureButtonRef = useRef<HTMLButtonElement>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setVideoReady(false);
  }, []);

  const closeCamera = useCallback(() => {
    stopCamera();
    setCameraOpen(false);
    setCameraError('');
    setIsStarting(false);
  }, [stopCamera]);

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;

    const start = async () => {
      setIsStarting(true);
      setCameraError('');
      setVideoReady(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este dispositivo no permite acceder a la cámara. Puedes subir una imagen.');
        setIsStarting(false);
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
            audio: false,
          });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'OverconstrainedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } else {
            throw error;
          }
        }
        if (cancelled) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            setCameraError('No fue posible iniciar la vista previa de la cámara.');
          });
        }
      } catch (error) {
        const name = error instanceof DOMException ? error.name : '';
        const message =
          name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilítalo o sube una imagen desde tu dispositivo.'
            : name === 'NotFoundError'
              ? 'No se encontró una cámara disponible. Puedes subir una imagen.'
              : name === 'NotReadableError'
                ? 'La cámara está siendo usada por otra aplicación. Cierra esa aplicación e inténtalo de nuevo.'
                : error instanceof Error
                  ? error.message
                  : 'No fue posible acceder a la cámara.';
        setCameraError(message);
      } finally {
        if (!cancelled) setIsStarting(false);
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, stopCamera]);

  useEffect(() => {
    if (!cameraOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCamera();
    };
    document.addEventListener('keydown', onKeyDown);
    window.setTimeout(() => captureButtonRef.current?.focus(), 80);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [cameraOpen, closeCamera]);

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('La cámara todavía no está lista para capturar.');
      return;
    }
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('No fue posible capturar la fotografía.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    onChange(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
    closeCamera();
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsProcessing(true);
    setCameraError('');
    try {
      onChange(await preparePhoto(file));
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'No fue posible procesar la fotografía.');
    } finally {
      setIsProcessing(false);
    }
  };

  const removePhoto = () => {
    onChange('');
    setCameraError('');
  };

  return (
    <section className="rf-photo" aria-labelledby="registerPhotoTitle">
      <div className="rf-photo-heading">
        <span className="rf-photo-icon"><CameraIcon /></span>
        <div className="rf-photo-copy">
          <div className="rf-photo-title-row">
            <h2 id="registerPhotoTitle">Foto de la persona</h2>
            <span className="rf-optional">Opcional</span>
          </div>
          <p>Adjunta una fotografía reciente para asociarla a tu registro de usuario.</p>
        </div>
      </div>

      <div className={`rf-photo-content${value ? ' has-photo' : ''}`}>
        <div className="rf-photo-preview" aria-hidden={!value}>
          {value ? <img src={value} alt="Vista previa de la fotografía de registro" /> : <CameraIcon />}
        </div>
        <div className="rf-photo-actions">
          <span className="rf-photo-status" aria-live="polite">
            {value ? 'Fotografía lista para guardarse' : 'Aún no has agregado una fotografía'}
          </span>
          <div className="rf-photo-buttons">
            <button type="button" className="rf-button rf-button-primary" onClick={() => setCameraOpen(true)}>
              <CameraIcon />
              {value ? 'Cambiar foto' : 'Tomar foto'}
            </button>
            <button
              type="button"
              className="rf-button rf-button-secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
            >
              <UploadIcon />
              {isProcessing ? 'Procesando…' : 'Subir imagen'}
            </button>
            {value ? (
              <button type="button" className="rf-button rf-button-danger" onClick={removePhoto} aria-label="Quitar fotografía">
                <TrashIcon />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {cameraError && !cameraOpen ? <p className="rf-photo-error" role="alert">{cameraError}</p> : null}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={handleUpload}
      />

      {cameraOpen
        ? createPortal(
            <div className="rf-camera-overlay">
              <div className="rf-camera-modal" role="dialog" aria-modal="true" aria-labelledby="registerCameraTitle">
                <header className="rf-camera-header">
                  <div>
                    <span className="rf-camera-kicker">Registro de usuario</span>
                    <h2 id="registerCameraTitle">Tomar fotografía</h2>
                  </div>
                  <button type="button" className="rf-camera-close" onClick={closeCamera} aria-label="Cerrar cámara">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </header>

                <div className="rf-camera-stage">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={videoReady && !cameraError ? 'is-visible' : ''}
                    onLoadedMetadata={() => setVideoReady(true)}
                  />
                  {!videoReady && !cameraError ? (
                    <div className="rf-camera-placeholder">
                      <span className="rf-camera-spinner" />
                      <p>{isStarting ? 'Iniciando cámara…' : 'Preparando vista previa…'}</p>
                    </div>
                  ) : null}
                  {cameraError ? (
                    <div className="rf-camera-placeholder is-error">
                      <CameraIcon />
                      <p>{cameraError}</p>
                    </div>
                  ) : null}
                  <span className="rf-camera-frame" aria-hidden="true" />
                </div>

                <footer className="rf-camera-footer">
                  <span>Centra el rostro de la persona y asegúrate de tener buena iluminación.</span>
                  <div className="rf-camera-footer-actions">
                    <button type="button" className="rf-button rf-button-secondary" onClick={closeCamera}>
                      Cancelar
                    </button>
                    <button
                      ref={captureButtonRef}
                      type="button"
                      className="rf-button rf-button-primary"
                      onClick={capturePhoto}
                      disabled={!videoReady || Boolean(cameraError) || isStarting}
                    >
                      Capturar foto
                    </button>
                  </div>
                </footer>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
