import { useCallback, useEffect, useState } from 'react';
import PhotoCapture from '../../../shared/media/PhotoCapture';
import SignaturePad from '../../confirmacionrecepcion/components/SignaturePad';
import {
  preparePhotoDataUrl,
  type LocalPhoto,
} from '../../../shared/media/photoCaptureUtils';
import {
  completeAutonomousPickup,
  getSession,
  type VisibleShipment,
} from '../../../services/auth';
import './autonomous-pickup.css';

type Props = {
  shipmentId: string;
  code?: string;
  onClose: () => void;
  onCompleted?: (shipment: VisibleShipment) => void;
};

type LocationState = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
};

export default function AutonomousPickupModal({ shipmentId, code, onClose, onCompleted }: Props) {
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [handoverName, setHandoverName] = useState('');
  const [handoverDocument, setHandoverDocument] = useState('');
  const [handoverPhone, setHandoverPhone] = useState('');
  const [observation, setObservation] = useState('');
  const [location, setLocation] = useState<LocationState | null>(null);
  const [locationError, setLocationError] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const captureLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('Este navegador no permite obtener la ubicación.');
      return;
    }
    setLocationLoading(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      position => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        });
        setLocationLoading(false);
      },
      geoError => {
        const geoCode = Number(geoError?.code);
        setLocationError(
          geoCode === 1
            ? 'Permiso de ubicación denegado. Actívalo para registrar la recogida.'
            : geoCode === 2
              ? 'La ubicación no está disponible. Verifica el GPS.'
              : geoCode === 3
                ? 'Se agotó el tiempo para obtener la ubicación.'
                : 'No fue posible obtener la ubicación.',
        );
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    captureLocation();
  }, [captureLocation]);

  const showMessage = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 4000);
  };

  const handleSubmit = async () => {
    if (saving) return;
    setError('');
    if (photos.length === 0) {
      setError('Debes registrar al menos una fotografía del paquete.');
      return;
    }
    if (!hasSignature || !signatureDataUrl) {
      setError('Debes registrar la firma autógrafa de quien entrega el paquete.');
      return;
    }
    if (handoverName.trim().length < 2) {
      setError('Ingresa el nombre de quien entrega el paquete.');
      return;
    }
    if (handoverDocument.trim().length < 3) {
      setError('Ingresa el documento de quien entrega el paquete.');
      return;
    }
    if (!location) {
      setError(locationError || 'Debes obtener la ubicación GPS de la recogida.');
      return;
    }
    const session = getSession();
    if (!session) {
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    setSaving(true);
    try {
      let photoDataUrls: string[];
      try {
        photoDataUrls = await Promise.all(photos.map(photo => preparePhotoDataUrl(photo.file)));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No fue posible preparar las fotografías.');
        return;
      }
      const updated = await completeAutonomousPickup(session, shipmentId, {
        photoDataUrls,
        signatureDataUrl,
        handoverPersonName: handoverName.trim(),
        handoverPersonDocument: handoverDocument.trim(),
        handoverPersonPhone: handoverPhone.trim(),
        handoverPartyType: 'tercero',
        observation: observation.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
        accuracyM: location.accuracyM,
      });
      showMessage('Recogida autónoma confirmada. El envío pasó a EN_TRÁNSITO.');
      onCompleted?.(updated);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible confirmar la recogida autónoma.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rlp-wrap" data-autonomous-pickup={shipmentId}>
      <header className="rlp-header">
        <div>
          <span className="rlp-kicker">Recogida de paquete · Recogida autónoma</span>
          <h2>Recoger paquete {code ? `#${code}` : ''}</h2>
          <p>
            Registra la fotografía del paquete, la firma autógrafa y el documento de quien entrega.
            Quien entrega se clasifica como <strong>Tercero</strong>.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
          Cerrar
        </button>
      </header>

      {toast && <div className="rlp-toast" role="status">{toast}</div>}

      <section className="rlp-card">
        <div className="rlp-step-head">
          <span className="rlp-step-number">1</span>
          <div>
            <h3>Fotografía del paquete</h3>
            <p>Captura una o varias fotos como evidencia de la recogida.</p>
          </div>
        </div>
        <PhotoCapture
          photos={photos}
          onChange={setPhotos}
          maxPhotos={5}
          disabled={saving}
          onNotify={showMessage}
        />
      </section>

      <section className="rlp-card">
        <div className="rlp-step-head">
          <span className="rlp-step-number">2</span>
          <div>
            <h3>Datos de quien entrega</h3>
            <p>Esta persona se registra como tercero responsable de la entrega del paquete.</p>
          </div>
        </div>
        <div className="rlp-fields">
          <label className="rlp-field">
            <span>Nombre completo</span>
            <input
              id="rlpPickupName"
              type="text"
              maxLength={160}
              value={handoverName}
              onChange={event => setHandoverName(event.target.value)}
              disabled={saving}
              placeholder="Nombre de quien entrega"
            />
          </label>
          <label className="rlp-field">
            <span>Documento</span>
            <input
              id="rlpPickupDocument"
              type="text"
              maxLength={40}
              value={handoverDocument}
              onChange={event => setHandoverDocument(event.target.value)}
              disabled={saving}
              placeholder="Número de documento"
            />
          </label>
          <label className="rlp-field">
            <span>Teléfono (opcional)</span>
            <input
              id="rlpPickupPhone"
              type="tel"
              maxLength={40}
              value={handoverPhone}
              onChange={event => setHandoverPhone(event.target.value)}
              disabled={saving}
              placeholder="Teléfono de contacto"
            />
          </label>
          <div className="rlp-classification">
            <span>Clasificación</span>
            <strong>Tercero</strong>
          </div>
        </div>
      </section>

      <section className="rlp-card">
        <div className="rlp-step-head">
          <span className="rlp-step-number">3</span>
          <div>
            <h3>Firma autógrafa</h3>
            <p>Firma en pantalla con el dedo o lápiz; la firma queda asociada al documento.</p>
          </div>
        </div>
        <SignaturePad
          onChange={signed => {
            setHasSignature(signed);
            if (!signed) setSignatureDataUrl('');
          }}
          onExport={setSignatureDataUrl}
        />
      </section>

      <section className="rlp-card">
        <div className="rlp-step-head">
          <span className="rlp-step-number">4</span>
          <div>
            <h3>Ubicación de la recogida</h3>
            <p>Se registra el GPS donde se recoge el paquete.</p>
          </div>
        </div>
        <div className="rlp-location">
          {location ? (
            <span>
              {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
              {location.accuracyM != null ? ` · precisión ${Math.round(location.accuracyM)} m` : ''}
            </span>
          ) : (
            <span>{locationLoading ? 'Obteniendo ubicación…' : locationError || 'Sin ubicación registrada'}</span>
          )}
          <button type="button" className="btn btn-ghost" onClick={captureLocation} disabled={locationLoading || saving}>
            {locationLoading ? 'Obteniendo…' : 'Actualizar ubicación'}
          </button>
        </div>
        <label className="rlp-field">
          <span>Observación (opcional)</span>
          <textarea
            id="rlpPickupObservation"
            rows={2}
            maxLength={1000}
            value={observation}
            onChange={event => setObservation(event.target.value)}
            disabled={saving}
            placeholder="Novedades de la recogida"
          />
        </label>
      </section>

      {error && <p className="rlp-error" role="alert">{error}</p>}

      <div className="rlp-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary" id="rlpPickupConfirm" onClick={() => void handleSubmit()} disabled={saving}>
          {saving ? 'Confirmando recogida…' : 'Confirmar recogida autónoma'}
        </button>
      </div>
    </div>
  );
}
