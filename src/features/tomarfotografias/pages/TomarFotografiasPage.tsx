import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import type { CapturedPhotoType } from '../../../models/domain.model';
import {
  MAX_OBSERVATIONS_LENGTH,
  MAX_PHOTOS,
  type TomarFotografia,
} from '../models/tomarfotografias.model';
import {
  MAX_IMAGE_FILE_BYTES,
  compressImageFile,
} from '../../../utils/image';
import './tomar-fotografias.css';

type ToastType = 'info' | 'success' | 'warning' | 'error';

interface ToastState {
  message: string;
  type: ToastType;
  visible: boolean;
}

const TYPE_LABELS: Record<CapturedPhotoType, string> = {
  general: 'General',
  damage: 'Daños',
  label: 'Etiqueta',
  seal: 'Sellos',
};

const PHOTO_TYPES: Array<{ value: CapturedPhotoType; label: string; icon: string }> = [
  { value: 'general', label: 'General', icon: '📦' },
  { value: 'damage', label: 'Daños', icon: '⚠️' },
  { value: 'label', label: 'Etiqueta', icon: '🏷️' },
  { value: 'seal', label: 'Sellos', icon: '🔒' },
];

function photoTime(date: Date): string {
  return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
}

function photoDate(date: Date): string {
  return date.toLocaleDateString('es-CO');
}

export default function TomarFotografiasPage() {
  const [photos, setPhotos] = useState<TomarFotografia[]>([]);
  const [selectedType, setSelectedType] = useState<CapturedPhotoType>('general');
  const [observations, setObservations] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<TomarFotografia | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const cancelTimerRef = useRef<number | undefined>(undefined);
  const confirmTimersRef = useRef<number[]>([]);
  const confirmingRef = useRef(false);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type, visible: true });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(current => (current ? { ...current, visible: false } : current));
    }, 3000);
  }, []);

  useEffect(() => {
    document.body.classList.add('tomar-fotografias-standalone');
    const initialTimer = window.setTimeout(() => {
      showToast('📷 Cámara lista para capturar fotos del paquete', 'info');
    }, 600);

    return () => {
      document.body.classList.remove('tomar-fotografias-standalone');
      document.body.style.overflow = '';
      window.clearTimeout(initialTimer);
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(cancelTimerRef.current);
      confirmTimersRef.current.forEach(timer => window.clearTimeout(timer));
      confirmTimersRef.current = [];
    };
  }, [showToast]);

  useEffect(() => {
    if (lightboxPhoto) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [lightboxPhoto]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && lightboxPhoto) setLightboxPhoto(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto]);

  const addPhotoFromFile = useCallback(
    async (file: File, showPreview: boolean): Promise<boolean> => {
      if (!file.type.startsWith('image/')) {
        showToast('El archivo debe ser una imagen', 'error');
        return false;
      }
      if (file.size > MAX_IMAGE_FILE_BYTES) {
        showToast('La imagen es demasiado grande (máx 10MB)', 'error');
        return false;
      }

      try {
        const compressed = await compressImageFile(file, {
          maxSide: 1280,
          quality: 0.82,
          fileNamePrefix: 'foto-paquete',
        });
        const now = new Date();
        const photo: TomarFotografia = {
          id: Date.now() + Math.random(),
          src: compressed.dataUrl,
          type: selectedType,
          time: photoTime(now),
          date: photoDate(now),
          fileName: compressed.fileName,
          size: compressed.size,
        };

        setPhotos(current => {
          if (current.length >= MAX_PHOTOS) return current;
          return [...current, photo];
        });
        if (showPreview) setPreview(compressed.dataUrl);
        showToast('📸 Foto agregada exitosamente', 'success');
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'No fue posible procesar la fotografía',
          'error',
        );
        return false;
      }
    },
    [selectedType, showToast],
  );

  const openCameraInput = () => {
    if (photos.length >= MAX_PHOTOS) {
      showToast(`Máximo ${MAX_PHOTOS} fotos permitidas`, 'warning');
      return;
    }
    cameraInputRef.current?.click();
  };

  const openGalleryInput = () => {
    if (photos.length >= MAX_PHOTOS) {
      showToast(`Máximo ${MAX_PHOTOS} fotos permitidas`, 'warning');
      return;
    }
    galleryInputRef.current?.click();
  };

  const handleCameraChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await addPhotoFromFile(file, true);
  };

  const handleGalleryChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      showToast(`Máximo ${MAX_PHOTOS} fotos permitidas`, 'warning');
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Solo se agregaron ${remaining} fotos (máximo ${MAX_PHOTOS})`, 'warning');
    }

    for (let index = 0; index < toProcess.length; index += 1) {
      await addPhotoFromFile(toProcess[index], index === toProcess.length - 1);
    }
  };

  const handleRetake = () => {
    setPreview(null);
    showToast('Listo para tomar otra foto', 'info');
  };

  const removePhoto = (id: number) => {
    setPhotos(current => current.filter(photo => photo.id !== id));
    showToast('Foto eliminada', 'info');
  };

  const handleClearAll = () => {
    if (photos.length === 0) return;
    if (!window.confirm(`¿Eliminar las ${photos.length} fotos capturadas?`)) return;
    setPhotos([]);
    setPreview(null);
    showToast('Todas las fotos eliminadas', 'info');
  };

  const openLightbox = (photo: TomarFotografia) => {
    setLightboxPhoto(photo);
  };

  const closeLightbox = () => {
    setLightboxPhoto(null);
  };

  const handleConfirm = () => {
    if (photos.length === 0) {
      showToast('Debes tomar al menos una foto', 'warning');
      return;
    }
    if (confirmingRef.current) return;

    confirmingRef.current = true;
    const count = photos.length;
    showToast('📤 Subiendo fotos a blockchain...', 'info');

    const firstTimer = window.setTimeout(() => {
      showToast(`✅ ${count} foto(s) y observaciones registradas`, 'success');
      const secondTimer = window.setTimeout(() => {
        showToast('Redirigiendo a confirmación...', 'info');
        confirmingRef.current = false;
      }, 1500);
      confirmTimersRef.current.push(secondTimer);
    }, 1800);
    confirmTimersRef.current.push(firstTimer);
  };

  const handleCancel = () => {
    const dirty = photos.length > 0 || observations.trim().length > 0;
    if (!dirty) {
      window.history.back();
      return;
    }
    if (!window.confirm('¿Deseas cancelar? Se perderán las fotos y observaciones.')) return;

    showToast('Cancelado', 'info');
    window.clearTimeout(cancelTimerRef.current);
    cancelTimerRef.current = window.setTimeout(() => window.history.back(), 800);
  };

  const handleBack = () => {
    if (photos.length > 0) {
      if (!window.confirm('¿Salir? Tienes fotos sin confirmar.')) return;
    }
    window.history.back();
  };

  const handleLightboxClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) closeLightbox();
  };

  return (
    <div className="legacy-page tomar-fotografias-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div
        className={`toast ${toast?.type ?? 'info'}${toast?.visible ? ' show' : ''}`}
        id="toast"
        role="status"
        aria-live="polite"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ width: 18, height: 18 }}
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <div
        className={`lightbox${lightboxPhoto ? ' active' : ''}`}
        id="lightbox"
        aria-hidden={!lightboxPhoto}
        onClick={handleLightboxClick}
      >
        <div className="lightbox-content">
          <button className="lightbox-close" id="lightboxClose" aria-label="Cerrar" type="button" onClick={closeLightbox}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <img id="lightboxImage" src={lightboxPhoto?.src ?? undefined} alt="Foto ampliada" />
          <div className="lightbox-info">
            <div id="lightboxCaption">
              {lightboxPhoto
                ? `Foto ${TYPE_LABELS[lightboxPhoto.type].toLowerCase()} del paquete #002`
                : 'Foto del paquete'}
            </div>
            <div className="time" id="lightboxTime">
              {lightboxPhoto ? `${lightboxPhoto.date} • ${lightboxPhoto.time}` : ''}
            </div>
          </div>
        </div>
      </div>

      <header className="header">
        <div className="header-content">
          <button className="back-btn" id="backBtn" type="button" onClick={handleBack}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">📸 TOMAR FOTOGRAFÍA</h1>
          <span className="counter-badge">
            <span>📷</span>
            <span className="count" id="photoCount">
              {photos.length}
            </span>
            <span>/{MAX_PHOTOS}</span>
          </span>
        </div>
      </header>

      <main className="main-container">
        <div className="package-banner">
          <div className="package-banner-icon">📦</div>
          <div className="package-banner-content">
            <div className="package-banner-title">
              Paquete <span className="package-id pkg-id">#002</span>
            </div>
            <div className="package-banner-meta">
              <span className="route-badge">
                <span>Bogotá</span>
                <span className="arrow">→</span>
                <span>Medellín</span>
              </span>
              <span>👤 Juan Pérez</span>
            </div>
          </div>
        </div>

        <div className="glass-card camera-card">
          <div className="card-header">
            <span className="icon">📷</span>
            <h3>CAPTURA DE FOTOGRAFÍA</h3>
          </div>

          <div className="camera-viewport" id="cameraViewport">
            <div className="camera-overlay-top">
              <div className="camera-chip">
                <span className="rec-dot" />
                <span>CÁMARA ACTIVA</span>
              </div>
              <div className="camera-chip">
                <span>📍</span>
                <span>GPS activo</span>
              </div>
            </div>

            <div className={`viewfinder${preview ? ' hidden' : ''}`} id="viewfinder">
              <div className="viewfinder-corner tl" />
              <div className="viewfinder-corner tr" />
              <div className="viewfinder-corner bl" />
              <div className="viewfinder-corner br" />
            </div>

            <div className={`camera-placeholder${preview ? ' hidden' : ''}`} id="cameraPlaceholder">
              <div className="camera-placeholder-icon">📷</div>
              <div className="camera-placeholder-title">Vista de cámara</div>
              <div className="camera-placeholder-desc">
                Toca el botón central para tomar una foto o selecciona una imagen de tu galería
              </div>
            </div>

            <img
              className={`camera-preview${preview ? ' visible' : ''}`}
              id="cameraPreview"
              alt="Vista previa"
              src={preview ?? undefined}
            />
          </div>

          <div className="capture-controls">
            <button type="button" className="secondary-btn" id="galleryBtn" onClick={openGalleryInput}>
              <div className="btn-icon">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
              </div>
              <span>Galería</span>
            </button>

            <button
              type="button"
              className="capture-btn"
              id="captureBtn"
              aria-label="Tomar foto"
              onClick={openCameraInput}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </button>

            <button type="button" className="secondary-btn" id="retakeBtn" onClick={handleRetake}>
              <div className="btn-icon">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
              </div>
              <span>Repetir</span>
            </button>
          </div>

          <div className="tips-banner">
            <span className="tip-icon">💡</span>
            <div>
              <strong>Consejo:</strong> Asegúrate de que el paquete sea visible, la imagen esté
              enfocada y bien iluminada para una mejor verificación.
            </div>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            id="cameraInput"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={event => void handleCameraChange(event)}
          />
          <input
            ref={galleryInputRef}
            type="file"
            id="galleryInput"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={event => void handleGalleryChange(event)}
          />
        </div>

        <div
          className="glass-card"
          style={{ animation: 'fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.25s backwards' }}
        >
          <div className="card-header">
            <span className="icon">🏷️</span>
            <h3>TIPO DE FOTOGRAFÍA</h3>
          </div>

          <div className="photo-types">
            {PHOTO_TYPES.map(option => (
              <div className="photo-type-option" key={option.value}>
                <input
                  type="radio"
                  name="photoType"
                  id={`type${option.value.charAt(0).toUpperCase()}${option.value.slice(1)}`}
                  value={option.value}
                  checked={selectedType === option.value}
                  onChange={() => setSelectedType(option.value)}
                />
                <label
                  className="photo-type-card"
                  htmlFor={`type${option.value.charAt(0).toUpperCase()}${option.value.slice(1)}`}
                >
                  <span className="photo-type-icon">{option.icon}</span>
                  <span className="photo-type-label">{option.label}</span>
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card gallery-card">
          <div className="gallery-header">
            <div className="gallery-title">
              <span>🖼️</span>
              <span>FOTOS CAPTURADAS</span>
              <span className="gallery-count" id="galleryCount">
                {photos.length}
              </span>
            </div>
            <button
              className="clear-all-btn"
              id="clearAllBtn"
              type="button"
              style={{ display: photos.length ? 'flex' : 'none' }}
              onClick={handleClearAll}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              <span>Limpiar todo</span>
            </button>
          </div>

          <div id="galleryContainer">
            <div
              className="gallery-empty"
              id="galleryEmpty"
              style={{ display: photos.length === 0 ? 'block' : 'none' }}
            >
              <div className="gallery-empty-icon">📷</div>
              <div className="gallery-empty-title">Sin fotos aún</div>
              <div className="gallery-empty-text">
                Toma una foto usando el botón central o selecciona imágenes desde tu galería
              </div>
            </div>
            <div className="photo-grid" id="photoGrid">
              {photos.map((photo, index) => (
                <div className="photo-item" data-id={photo.id} key={photo.id} onClick={() => openLightbox(photo)}>
                  <img src={photo.src} alt={`Foto ${index + 1}`} loading="lazy" />
                  <div className="photo-number">{index + 1}</div>
                  <div className="photo-overlay">
                    <div className="photo-caption">
                      {TYPE_LABELS[photo.type]} • {photo.type === 'damage' ? '⚠️' : '✓'}
                    </div>
                    <div className="photo-time">{photo.time}</div>
                  </div>
                  <button
                    className="photo-remove"
                    data-remove={photo.id}
                    aria-label="Eliminar foto"
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      removePhoto(photo.id);
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="glass-card observations-card">
          <div className="card-header">
            <span className="icon">📝</span>
            <h3>OBSERVACIONES</h3>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="observations">
              <span className="icon">💭</span>
              <span>Comentarios adicionales</span>
              <span className="optional-tag">Opcional</span>
            </label>
            <textarea
              id="observations"
              className="form-textarea"
              placeholder="Describe el estado del paquete, condiciones de entrega, observaciones relevantes..."
              maxLength={MAX_OBSERVATIONS_LENGTH}
              value={observations}
              onChange={event => setObservations(event.target.value)}
            />
            <div className="char-counter">
              <span id="charCount">{observations.length}</span>/{MAX_OBSERVATIONS_LENGTH}
            </div>
          </div>
        </div>

        <div className="action-buttons">
          <button type="button" className="action-btn cancel" id="cancelBtn" onClick={handleCancel}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>Cancelar</span>
          </button>
          <button
            type="button"
            className="action-btn confirm"
            id="confirmBtn"
            disabled={photos.length === 0}
            onClick={handleConfirm}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>Confirmar fotos</span>
          </button>
        </div>
      </main>
    </div>
  );
}
