import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  getRouteReceipt,
  getRouteReceiptPdf,
  getSession,
  getShipmentAttachmentFile,
  type AuthSession,
  type RouteReceiptDto,
  type ShipmentAttachment,
} from '../../../services/auth';
import FullscreenPhotoViewer from '../../../shared/media/FullscreenPhotoViewer';
import './shippingroute.css';

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'EN PUJA',
  EN_TRANSITO: 'EN TRÁNSITO',
  DEVOLUCION: 'DEVOLUCIÓN',
  DEVOLUCION_EN_TRANSITO: 'DEVOLUCIÓN EN TRÁNSITO',
  DEVOLUCION_RECIBIDA: 'DEVOLUCIÓN RECIBIDA',
  ENTREGADO: 'ENTREGADO',
  INCIDENTE: 'INCIDENTE',
  PENDIENTE_RECOGIDA: 'PEND. RECOGIDA',
  BORRADOR: 'BORRADOR',
  CANCELADA: 'CANCELADA',
  CERRADO: 'CERRADO',
};

function formatDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function EvidenceImage({
  session,
  attachment,
  code,
  onPreview,
}: {
  session: AuthSession;
  attachment: ShipmentAttachment;
  code: string;
  onPreview: (url: string, label: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl = '';
    let active = true;
    setUrl('');
    setFailed(false);
    getShipmentAttachmentFile(session, attachment.shipment_id, attachment.id)
      .then(blob => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, attachment.shipment_id, session]);

  const label = attachment.kind === 'firma' ? 'Firma del receptor' : 'Foto de entrega';
  return (
    <figure className="route-receipt-evidence">
      {url ? (
        <button
          type="button"
          className="route-receipt-evidence-button"
          onClick={() => onPreview(url, label)}
          aria-label={`Ver ${label} en pantalla completa`}
          title="Ver en pantalla completa"
        >
          <img src={url} alt={label} />
        </button>
      ) : (
        <div className="route-receipt-evidence-placeholder">
          {failed ? 'No disponible' : 'Cargando evidencia…'}
        </div>
      )}
      <figcaption>
        {label}
        {code ? <span>{code}</span> : null}
      </figcaption>
    </figure>
  );
}

export default function RouteReceiptPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const routeId = params.get('routeId') || '';
  const recipientId = params.get('recipientId') || '';
  const session = getSession();
  const [receipt, setReceipt] = useState<RouteReceiptDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    const session = getSession();
    if (!session || !routeId || !recipientId) {      setError('No se identificó la ruta o la parada del recibo.');
      setLoading(false);
      return;
    }
    setLoading(true);
    getRouteReceipt(session, routeId, recipientId)
      .then(data => {
        setReceipt(data);
        setError('');
      })
      .catch(cause => {
        setError(cause instanceof Error ? cause.message : 'No fue posible cargar el recibo.');
      })
      .finally(() => setLoading(false));
  }, [routeId, recipientId]);

  const download = async () => {
    const session = getSession();
    if (!session || !receipt || downloading) return;
    setDownloading(true);
    try {
      const blob = await getRouteReceiptPdf(session, receipt.route_id, receipt.recipient_id);
      downloadBlob(blob, `recibo_${receipt.route_code}_${receipt.recipient_id.split('-', 1)[0].toUpperCase()}.pdf`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible descargar el recibo.');
    } finally {
      setDownloading(false);
    }
  };

  const codeByShipment = new Map(
    (receipt?.packages ?? []).map(pkg => [pkg.id, pkg.code]),
  );
  const evidence = (receipt?.attachments ?? []).filter(
    attachment => attachment.kind === 'firma' || attachment.kind === 'foto',
  );

  return (
    <div className="shipping-route-page route-receipt-page">
      <header className="shipping-route-header">
        <div>
          <span className="shipping-route-kicker">Recibo de entrega</span>
          <h1>{receipt ? `Ruta ${receipt.route_code}` : 'Recibo'}</h1>
        </div>
        <div className="shipping-route-header-actions">
          <button type="button" className="shipping-route-link" onClick={() => navigate('/app/rutas')}>
            Volver a rutas
          </button>
          <button
            type="button"
            className="shipping-route-primary"
            onClick={() => void download()}
            disabled={!receipt || downloading}
          >
            {downloading ? 'Generando…' : 'Descargar recibo'}
          </button>
        </div>
      </header>

      {error && <p className="shipping-route-error" role="alert">{error}</p>}

      {loading ? (
        <p className="shipping-route-empty">Cargando recibo…</p>
      ) : receipt ? (
        <article className="route-receipt-card">
          <header className="route-receipt-header">
            <div>
              <h2>Recibo de entrega</h2>
              <p>Parada de {receipt.recipient_name}</p>
            </div>
            <span className={`shipping-route-badge ${receipt.status.toLowerCase()}`}>
              {STATUS_LABELS[receipt.status] || receipt.status}
            </span>
          </header>

          <dl className="route-receipt-info">
            <div><dt>Remitente</dt><dd>{receipt.sender_name || '---'}</dd></div>
            <div><dt>Transportador</dt><dd>{receipt.carrier_name || '---'}</dd></div>
            <div><dt>Destinatario</dt><dd>{receipt.recipient_name}</dd></div>
            <div><dt>Correo</dt><dd>{receipt.recipient_email || '---'}</dd></div>
            <div><dt>Teléfono</dt><dd>{receipt.recipient_phone || '---'}</dd></div>
            <div><dt>Dirección</dt><dd>{receipt.address}</dd></div>
            <div><dt>Fecha de entrega</dt><dd>{formatDate(receipt.delivered_at)}</dd></div>
            <div><dt>Total paquetes</dt><dd>{receipt.total_packages}</dd></div>
            <div><dt>Peso total</dt><dd>{Number(receipt.total_weight_kg)} kg</dd></div>
          </dl>

          <div className="route-receipt-packages">
            <div className="route-receipt-row route-receipt-row-head">
              <span>Código</span>
              <span>Descripción</span>
              <span>Peso</span>
              <span>Estado</span>
              <span>Entrega</span>
            </div>
            {receipt.packages.map(pkg => (
              <div key={pkg.id} className="route-receipt-row">
                <span className="route-receipt-code">{pkg.code}</span>
                <span>{pkg.description}</span>
                <span>{Number(pkg.weight_kg)} kg</span>
                <span className={`shipping-route-badge ${pkg.status.toLowerCase()}`}>
                  {STATUS_LABELS[pkg.status] || pkg.status}
                </span>
                <span>{formatDate(pkg.delivered_at)}</span>
              </div>
            ))}
          </div>

          <section className="route-receipt-evidence-section">
            <h3>Evidencia de entrega</h3>
            {evidence.length > 0 && session ? (
              <div className="route-receipt-evidence-grid">
                {evidence.map(attachment => (
                  <EvidenceImage
                    key={attachment.id}
                    session={session}
                    attachment={attachment}
                    code={codeByShipment.get(attachment.shipment_id) || ''}
                    onPreview={(src, label) => setFullscreenPhoto({ src, alt: label })}
                  />
                ))}
              </div>
            ) : (
              <p className="route-receipt-note">No hay evidencia de entrega registrada para esta parada.</p>
            )}
          </section>

          <p className="route-receipt-note">
            Este recibo certifica la entrega de los paquetes listados en la parada indicada.
          </p>
        </article>
      ) : null}

      {fullscreenPhoto && (
        <FullscreenPhotoViewer
          src={fullscreenPhoto.src}
          alt={fullscreenPhoto.alt}
          onClose={() => setFullscreenPhoto(null)}
        />
      )}
    </div>
  );
}
