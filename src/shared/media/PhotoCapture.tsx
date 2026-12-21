import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  MAX_EVIDENCE_PHOTOS,
  capturePhotoFileFromVideo,
  createLocalPhoto,
  releaseLocalPhotos,
  type LocalPhoto,
} from './photoCaptureUtils';
import './PhotoCapture.css';

type PhotoCaptureToastType = 'success' | 'info' | 'warning' | 'error';

type PhotoCaptureProps = {
  photos: LocalPhoto[];
  onChange: (photos: LocalPhoto[]) => void;
  maxPhotos?: number;
  disabled?: boolean;
  onNotify?: (message: string, type?: PhotoCaptureToastType) => void;
};

export default function PhotoCapture({
  photos,
  onChange,
  maxPhotos = MAX_EVIDENCE_PHOTOS,
  disabled = false,
  onNotify,
}: PhotoCaptureProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<LocalPhoto[]>(photos);
  const previousPhotosRef = useRef<LocalPhoto[]>(photos);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    photosRef.current = photos;
    const previous = previousPhotosRef.current;
    const currentUrls = new Set(photos.map(photo => photo.url));
    previous.forEach(photo => {
      if (!currentUrls.has(photo.url)) URL.revokeObjectURL(photo.url);
    });
    previousPhotosRef.current = photos;
  }, [photos]);

  function disposeCamera() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  const stopCamera = () => {
    disposeCamera();
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      disposeCamera();
      releaseLocalPhotos(photosRef.current);
    };
  }, []);

  const appendPhotoFiles = (files: File[]) => {
    if (files.length === 0) return;
    const current = photosRef.current;
    const available = maxPhotos - current.length;
    if (available <= 0) {
      onNotify?.(`Máximo ${maxPhotos} fotos permitidas`, 'warning');
      return;
    }
    const accepted = files.slice(0, available);
    const next = [...current, ...accepted.map(createLocalPhoto)];
    photosRef.current = next;
    onChange(next);
    if (files.length > available) {
      onNotify?.(`Solo se agregaron ${available} foto(s) (máximo ${maxPhotos})`, 'warning');
    } else {
      onNotify?.(`${accepted.length} foto(s) cargada(s) exitosamente`, 'success');
    }
  };

  const startCamera = async () => {
    if (disabled || cameraStarting || cameraActive) return;
    if (photosRef.current.length >= maxPhotos) {
      onNotify?.(`Máximo ${maxPhotos} fotos permitidas`, 'warning');
      return;
    }
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('La cámara no está disponible. Usa “Subir foto” para adjuntar la imagen.');
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        setCameraActive(true);
        await video.play().catch(() => {});
      } else {
        setCameraActive(true);
      }
    } catch (cause) {
      stopCamera();
      const name = (cause as { name?: string } | null)?.name;
      setCameraError(
        name === 'NotAllowedError'
          ? 'Permiso de cámara denegado. Puedes subir una foto desde el dispositivo.'
          : 'No fue posible iniciar la cámara. Usa “Subir foto”.',
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('La cámara todavía no está lista.');
      return;
    }
    void capturePhotoFileFromVideo(video, 'foto')
      .then(file => {
        stopCamera();
        setCameraError('');
        appendPhotoFiles([file]);
      })
      .catch(cause => {
        setCameraError(cause instanceof Error ? cause.message : 'No fue posible capturar la fotografía.');
      });
  };

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    appendPhotoFiles(files);
  };

  const removePhoto = (index: number) => {
    const current = photosRef.current;
    const target = current[index];
    if (!target) return;
    URL.revokeObjectURL(target.url);
    const next = current.filter((_, position) => position !== index);
    photosRef.current = next;
    onChange(next);
    onNotify?.('Foto eliminada', 'info');
  };

  const photoLimitReached = photos.length >= maxPhotos;

  return (
    <div className={`photo-capture${photos.length > 0 ? ' has-photo' : ''}${cameraActive ? ' is-camera' : ''}`} id="photoUpload">
      {photos.length > 0 && (
        <div className="photo-capture-grid">
          {photos.map((item, index) => (
            <div className="photo-capture-thumb" key={item.url}>
              <img
                id={index === 0 ? 'photoPreview' : undefined}
                className="photo-capture-preview"
                src={item.url}
                alt={`Vista previa: ${item.name}`}
              />
              <button
                type="button"
                className="photo-capture-remove"
                onClick={() => removePhoto(index)}
                disabled={disabled}
                aria-label={`Quitar foto ${index + 1}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="photo-capture-camera-wrap" hidden={!cameraActive}>
        <video
          ref={videoRef}
          className="photo-capture-camera"
          autoPlay
          muted
          playsInline
          aria-label="Cámara para fotografiar el paquete"
        />
        <div className="photo-capture-camera-actions">
          <button type="button" className="photo-capture-camera-capture" id="capturePhotoBtn" onClick={capturePhoto} disabled={disabled}>
            Capturar foto
          </button>
          <button type="button" className="photo-capture-camera-cancel" id="cancelCameraBtn" onClick={stopCamera} disabled={disabled}>
            Cancelar cámara
          </button>
        </div>
      </div>

      {!cameraActive && !photoLimitReached && (
        <div className={`photo-capture-actions${photos.length > 0 ? ' has-photos' : ''}`}>
          <button
            type="button"
            className="photo-capture-camera-btn"
            id="takePhotoBtn"
            onClick={() => void startCamera()}
            disabled={disabled || cameraStarting}
          >
            {cameraStarting ? 'Abriendo cámara…' : photos.length > 0 ? '📷 Agregar otra foto' : '📷 Tomar foto'}
          </button>
          <button
            type="button"
            className="photo-capture-upload-btn"
            id="uploadPhotoBtn"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            {photos.length > 0 ? '🖼️ Subir otra foto' : '🖼️ Subir foto'}
          </button>
        </div>
      )}

      {cameraError && <p className="photo-capture-error" role="alert">{cameraError}</p>}

      <input
        ref={inputRef}
        type="file"
        id="photoInput"
        accept="image/*"
        multiple
        hidden
        onChange={handlePhotoChange}
      />
    </div>
  );
}
