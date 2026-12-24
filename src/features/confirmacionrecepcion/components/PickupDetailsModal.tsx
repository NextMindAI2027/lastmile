import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getSession,
  getShipmentAttachmentFile,
  getShipmentCarrierPhoto,
  getShipmentReceipt,
  type ShipmentAttachment,
} from '../../../services/auth';
import { displayCode } from '../services/confirmacionrecepcion.service';
import './pickup-details-modal.css';

type PickupDetailsModalProps = {
  shipmentIds: string[];
  fallbackCarrierName?: string;
  onClose: () => void;
};

type LoadState = 'loading' | 'ready' | 'error';

type PickupPhoto = {
  key: string;
  url: string;
  shipmentCodes: string[];
  pickupAt: string | null;
};

type PickupDetails = {
  carrierName: string;
  carrierPhotoUrl: string | null;
  pickupAt: string | null;
  photos: PickupPhoto[];
  totalPackages: number;
};

function initialsOf(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? parts[0]?.[1] ?? ''}`.toUpperCase();
}

function formatPickupDate(value: string | null): string {
  if (!value) return 'Sin registrar';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin registrar';
  return date.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatPickupTime(value: string | null): string {
  if (!value) return 'Sin registrar';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin registrar';
  return date.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

async function blobsAreEqual(first: Blob, second: Blob): Promise<boolean> {
  if (first.size !== second.size) return false;
  const [firstBuffer, secondBuffer] = await Promise.all([
    first.arrayBuffer(),
    second.arrayBuffer(),
  ]);
  if (firstBuffer.byteLength !== secondBuffer.byteLength) return false;
  const firstBytes = new Uint8Array(firstBuffer);
  const secondBytes = new Uint8Array(secondBuffer);
  for (let index = 0; index < firstBytes.length; index += 1) {
    if (firstBytes[index] !== secondBytes[index]) return false;
  }
  return true;
}

function photoCaption(photo: PickupPhoto, totalPackages: number): string {
  const time = photo.pickupAt ? formatPickupTime(photo.pickupAt) : '';
  if (photo.shipmentCodes.length > 1) {
    const codes = photo.shipmentCodes.map(displayCode).join(' · ');
    return `Paquetes ${codes}${time ? ` · ${time}` : ''}`;
  }
  if (totalPackages > 1) {
    const code = displayCode(photo.shipmentCodes[0]);
    return `Paquete ${code}${time ? ` · ${time}` : ''}`;
  }
  return 'Foto de recogida';
}

export default function PickupDetailsModal({
  shipmentIds,
  fallbackCarrierName,
  onClose,
}: PickupDetailsModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const fullscreenCloseRef = useRef<HTMLButtonElement>(null);
  const lastPhotoButtonRef = useRef<HTMLButtonElement | null>(null);
  const fullscreenPhotoRef = useRef<PickupPhoto | null>(null);
  const [status, setStatus] = useState<LoadState>('loading');
  const [pickup, setPickup] = useState<PickupDetails | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<PickupPhoto | null>(null);
  const shipmentKey = shipmentIds.join('|');
  fullscreenPhotoRef.current = fullscreenPhoto;

  useEffect(() => {
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (fullscreenPhotoRef.current) {
        setFullscreenPhoto(null);
        return;
      }
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (fullscreenPhoto) {
      fullscreenCloseRef.current?.focus();
      return;
    }
    if (lastPhotoButtonRef.current) {
      lastPhotoButtonRef.current.focus();
      lastPhotoButtonRef.current = null;
    }
  }, [fullscreenPhoto]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    setStatus('loading');
    setPickup(null);
    setError('');

    const load = async () => {
      const session = getSession();
      if (!session) throw new Error('Tu sesión ha expirado. Inicia sesión nuevamente.');
      if (shipmentIds.length === 0) throw new Error('No se identificaron los paquetes de la recogida.');

      const receipts = await Promise.all(
        shipmentIds.map(shipmentId => getShipmentReceipt(session, shipmentId)),
      );
      const carrierReceipt = receipts.find(receipt => receipt.carrier);
      const carrier = carrierReceipt?.carrier ?? null;
      const carrierName = carrier?.name?.trim() || fallbackCarrierName?.trim() || 'Transportador no asignado';

      let carrierPhotoUrl: string | null = null;
      if (carrierReceipt) {
        try {
          const carrierPhoto = await getShipmentCarrierPhoto(session, carrierReceipt.id);
          if (carrierPhoto) {
            const objectUrl = URL.createObjectURL(carrierPhoto);
            createdUrls.push(objectUrl);
            carrierPhotoUrl = objectUrl;
          }
        } catch {
          carrierPhotoUrl = null;
        }
      }

      const rawPhotos: Array<{
        attachment: ShipmentAttachment;
        shipmentId: string;
        shipmentCode: string;
        pickupAt: string | null;
      }> = receipts.flatMap(receipt => receipt.attachments
        .filter(attachment => attachment.kind === 'foto_recogida')
        .map(attachment => ({
          attachment,
          shipmentId: receipt.id,
          shipmentCode: receipt.code,
          pickupAt: receipt.pickup_at || attachment.created_at,
        })));

      const photos: PickupPhoto[] = [];
      const loadedBlobs: Blob[] = [];
      for (const raw of rawPhotos) {
        if (cancelled) break;
        try {
          const blob = await getShipmentAttachmentFile(session, raw.shipmentId, raw.attachment.id);
          let duplicateIndex = -1;
          for (let index = 0; index < loadedBlobs.length; index += 1) {
            if (await blobsAreEqual(loadedBlobs[index], blob)) {
              duplicateIndex = index;
              break;
            }
          }
          if (duplicateIndex >= 0) {
            const existing = photos[duplicateIndex];
            if (!existing.shipmentCodes.includes(raw.shipmentCode)) {
              existing.shipmentCodes.push(raw.shipmentCode);
            }
            continue;
          }
          const objectUrl = URL.createObjectURL(blob);
          createdUrls.push(objectUrl);
          loadedBlobs.push(blob);
          photos.push({
            key: raw.attachment.id,
            url: objectUrl,
            shipmentCodes: [raw.shipmentCode],
            pickupAt: raw.pickupAt,
          });
        } catch {
          // Si una fotografía puntual no está disponible, se muestran las demás.
        }
      }

      const pickupDates = [
        ...receipts.map(receipt => receipt.pickup_at),
        ...rawPhotos.map(item => item.pickupAt),
      ]
        .filter((value): value is string => Boolean(value))
        .map(value => new Date(value))
        .filter(date => !Number.isNaN(date.getTime()))
        .sort((first, second) => first.getTime() - second.getTime());
      const pickupAt = pickupDates[0]?.toISOString() ?? null;

      if (cancelled) {
        createdUrls.forEach(url => URL.revokeObjectURL(url));
        return;
      }
      setPickup({
        carrierName,
        carrierPhotoUrl,
        pickupAt,
        photos,
        totalPackages: receipts.length,
      });
      setStatus('ready');
    };

    void load().catch(cause => {
      if (cancelled) return;
      createdUrls.forEach(url => URL.revokeObjectURL(url));
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar los datos de la recogida.');
      setStatus('error');
    });

    return () => {
      cancelled = true;
      createdUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [fallbackCarrierName, reloadKey, shipmentKey]);

  const openFullscreen = (photo: PickupPhoto, button: HTMLButtonElement) => {
    lastPhotoButtonRef.current = button;
    setFullscreenPhoto(photo);
  };

  return createPortal(
    <>
    <div
      id="pickupDetailsModal"
      className="pickup-details-overlay active"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pickup-details-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pickupDetailsTitle"
      >
        <header className="pickup-details-header">
          <div>
            <span className="pickup-details-kicker">Evidencia de recogida</span>
            <h2 id="pickupDetailsTitle">Datos de la recogida</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="pickup-details-close"
            id="pickupDetailsClose"
            aria-label="Cerrar datos de la recogida"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {status === 'loading' && (
          <div className="pickup-details-state" role="status">
            <span className="pickup-details-spinner" aria-hidden="true" />
            <p>Cargando datos y fotografías de la recogida…</p>
          </div>
        )}

        {status === 'error' && (
          <div className="pickup-details-state is-error" role="alert">
            <span className="pickup-details-state-icon" aria-hidden="true">!</span>
            <p>{error || 'No fue posible cargar los datos de la recogida.'}</p>
            <button
              type="button"
              className="pickup-details-retry"
              onClick={() => setReloadKey(current => current + 1)}
            >
              Reintentar
            </button>
          </div>
        )}

        {status === 'ready' && pickup && (
          <div className="pickup-details-body">
            <div className="pickup-details-summary">
              <div className="pickup-details-carrier">
                <span className="pickup-details-label">Foto Transportador</span>
                <div className="pickup-details-carrier-row">
                  {pickup.carrierPhotoUrl ? (
                    <img
                      id="pickupDetailsCarrierPhoto"
                      className="pickup-details-carrier-photo"
                      src={pickup.carrierPhotoUrl}
                      alt={`Foto del transportador ${pickup.carrierName}`}
                    />
                  ) : (
                    <span className="pickup-details-carrier-placeholder" aria-label="Sin foto registrada del transportador">
                      {initialsOf(pickup.carrierName)}
                    </span>
                  )}
                  <div className="pickup-details-carrier-copy">
                    <strong id="pickupDetailsCarrierName">{pickup.carrierName}</strong>
                    <span>{pickup.carrierPhotoUrl ? 'Transportador asignado' : 'Sin foto registrada'}</span>
                  </div>
                </div>
              </div>

              <div className="pickup-details-meta">
                <div className="pickup-details-meta-item">
                  <span className="pickup-details-label">Fecha</span>
                  <strong id="pickupDetailsDate">{formatPickupDate(pickup.pickupAt)}</strong>
                </div>
                <div className="pickup-details-meta-item">
                  <span className="pickup-details-label">Hora</span>
                  <strong id="pickupDetailsTime">{formatPickupTime(pickup.pickupAt)}</strong>
                </div>
              </div>
            </div>

            <section className="pickup-details-photos-section" aria-labelledby="pickupDetailsPhotosTitle">
              <div className="pickup-details-photos-header">
                <h3 id="pickupDetailsPhotosTitle">Fotografías tomadas del paquete en la recogida</h3>
                <span className="pickup-details-count" id="pickupDetailsPhotoCount">{pickup.photos.length}</span>
              </div>
              {pickup.photos.length > 0 ? (
                <div className="pickup-details-photo-grid" id="pickupDetailsPhotos">
                  {pickup.photos.map((photo, index) => (
                    <figure className="pickup-details-photo-card" key={photo.key}>
                      <button
                        type="button"
                        className="pickup-details-photo-button"
                        aria-label={`Ampliar fotografía de recogida ${index + 1}`}
                        title="Ver en pantalla completa"
                        onClick={event => openFullscreen(photo, event.currentTarget)}
                      >
                        <img
                          src={photo.url}
                          alt={`Foto de recogida ${index + 1}`}
                          loading="lazy"
                        />
                      </button>
                      <figcaption>{photoCaption(photo, pickup.totalPackages)}</figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <p className="pickup-details-empty">
                  No se encontraron fotografías tomadas del paquete en la recogida.
                </p>
              )}
            </section>

            <footer className="pickup-details-footer">
              <button type="button" className="pickup-details-ok" onClick={onClose}>
                Cerrar
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
    {fullscreenPhoto && (
      <div
        id="pickupPhotoFullscreen"
        className="pickup-photo-fullscreen"
        role="dialog"
        aria-modal="true"
        aria-label="Fotografía de recogida en pantalla completa"
        onMouseDown={event => {
          if (event.target === event.currentTarget) setFullscreenPhoto(null);
        }}
      >
        <button
          ref={fullscreenCloseRef}
          type="button"
          className="pickup-photo-fullscreen-close"
          id="pickupPhotoFullscreenClose"
          aria-label="Cerrar fotografía ampliada"
          onClick={() => setFullscreenPhoto(null)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <img
          id="pickupPhotoFullscreenImage"
          className="pickup-photo-fullscreen-image"
          src={fullscreenPhoto.url}
          alt="Fotografía de recogida ampliada"
        />
      </div>
    )}
    </>,
    document.body,
  );
}
