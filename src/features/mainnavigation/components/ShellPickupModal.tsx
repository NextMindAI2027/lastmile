import { useEffect } from 'react';
import type { MyBid, VisibleShipment } from '../../../services/auth';
import type { ShellPickupModalState } from '../models/mainnavigation.model';

type Props = {
  state: ShellPickupModalState | null;
  onClose: () => void;
  onTrackReceiver: (shipment: VisibleShipment) => void;
  onTimelineReceiver: (shipment: VisibleShipment) => void;
  onScanDelivery: (shipment: VisibleShipment) => void;
  onTrackTransporter: (bid: MyBid) => void;
  onScanPickup: (bid: MyBid) => void;
};

const RECEIVER_STATUS: Record<string, { label: string; className: string }> = {
  ASIGNADA: { label: 'Asignada', className: 'asignado' },
  ASIGNADA_PREFERENTE: { label: 'Asignada preferente', className: 'asignado' },
  PENDIENTE_RECOGIDA: { label: 'Pendiente recogida', className: 'asignado' },
  EN_TRANSITO: { label: 'En tránsito', className: 'en_transito' },
  DEVOLUCION: { label: 'Devolución', className: 'en_transito' },
  DEVOLUCION_EN_TRANSITO: { label: 'Devolución en tránsito', className: 'en_transito' },
  DEVOLUCION_RECIBIDA: { label: 'Devolución recibida', className: 'entregado' },
  INCIDENTE: { label: 'Incidente', className: 'incidente' },
  NO_ENTREGADO: { label: 'No entregado', className: 'no-entregado' },
  ENTREGADO: { label: 'Entregado', className: 'entregado' },
  CANCELADA: { label: 'Cancelada', className: 'cancelada' },
};

function formatDate(value: string | null | undefined) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : date.toLocaleDateString('es-CO');
}

function formatStatus(value: string | null | undefined) {
  return String(value || 'PENDIENTE_RECOGIDA').replace(/_/g, ' ');
}

function formatMoney(bid: MyBid) {
  const amount = Number(bid.amount);
  return Number.isFinite(amount) ? `${bid.currency || 'COP'} ${amount.toLocaleString('es-CO')}` : '---';
}

function initialsOf(name: string | null | undefined) {
  return (String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('') || 'SA').toUpperCase();
}

function ReceiverCard({
  shipment,
  onTrack,
  onTimeline,
  onScan,
}: {
  shipment: VisibleShipment;
  onTrack: () => void;
  onTimeline: () => void;
  onScan: () => void;
}) {
  const status = RECEIVER_STATUS[shipment.status] ?? { label: formatStatus(shipment.status), className: 'asignado' };
  return (
    <article className="package-card" data-shipment-id={shipment.id}>
      <div className="package-card-header">
        <div className="package-id-line">
          <span className="icon">📦</span>
          <span>
            Paquete{' '}
            <span
              className="package-id"
              role="button"
              tabIndex={0}
              title="Abrir timeline de la entrega"
              onClick={event => {
                event.stopPropagation();
                onTimeline();
              }}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onTimeline();
              }}
            >
              #{shipment.code}
            </span>
          </span>
        </div>
        <span className={`status-badge ${status.className}`}>
          <span className="status-dot" />
          {status.label}
        </span>
      </div>

      <div className="package-info">
        <div className="info-row">
          <span className="label">De:</span>
          <span className="value">{shipment.sender_name || 'Sin asignar'}</span>
          <span style={{ color: 'var(--text-muted)' }}>|</span>
          <button className="route pickup-receiver-route" type="button" onClick={onTrack}>
            <span>{shipment.origin || 'Origen'}</span>
            <span className="arrow">→</span>
            <span>{shipment.destination || 'Destino'}</span>
          </button>
        </div>
        <div className="info-row">
          <span className="label">Transportista:</span>
          {shipment.carrier_name ? (
            <span className="transporter">
              <span className="avatar">{initialsOf(shipment.carrier_name)}</span>
              {shipment.carrier_name}
            </span>
          ) : (
            <span className="value">Sin asignar</span>
          )}
        </div>
      </div>

      <div className="delivery-info">
        <span className="icon">🕐</span>
        <span className="text">Llegada estimada</span>
        <span className="time">{formatDate(shipment.suggested_delivery_at)}</span>
      </div>

      <div className="package-card-footer pickup-receiver-actions">
        <button className="package-action-btn" type="button" onClick={onTimeline}>
          <span>Ver detalles</span>
        </button>
        {shipment.status === 'EN_TRANSITO' && (
          <button className="package-action-btn primary" type="button" onClick={onScan}>
            <span>Confirmar recepción</span>
          </button>
        )}
      </div>
    </article>
  );
}

function TransporterRows({
  bids,
  onTrack,
  onScan,
}: {
  bids: MyBid[];
  onTrack: (bid: MyBid) => void;
  onScan: (bid: MyBid) => void;
}) {
  return (
    <>
      <table className="pickup-modal-table">
        <thead>
          <tr>
            <th>Envío</th>
            <th>Creación</th>
            <th>Ruta</th>
            <th>Monto</th>
            <th>Estado</th>
            <th>Fecha puja</th>
            <th>Recoger</th>
          </tr>
        </thead>
        <tbody>
          {bids.map(bid => (
            <tr key={bid.id}>
              <td><span className="pickup-code">{bid.shipment_code || 'Sin código'}</span></td>
              <td>
                <span
                  title={`${bid.sender_name || 'Remitente no registrado'}${bid.sender_email ? `\n${bid.sender_email}` : ''}`}
                >
                  {formatDate(bid.shipment_created_at)}
                </span>
              </td>
              <td>
                <div
                  className="pickup-route"
                  role="button"
                  tabIndex={0}
                  title={`Recogida: ${bid.origin || 'Sin origen'} → Entrega: ${bid.destination || 'Sin destino'}`}
                  onClick={() => onTrack(bid)}
                  onKeyDown={event => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    onTrack(bid);
                  }}
                >
                  <span>{bid.origin || 'Sin origen'}</span>
                  <span>→</span>
                  <span>{bid.destination || 'Sin destino'}</span>
                </div>
              </td>
              <td><span className="pickup-price">{formatMoney(bid)}</span></td>
              <td><span className="pickup-status">PENDIENTE RECOGIDA</span></td>
              <td>{formatDate(bid.created_at)}</td>
              <td>
                <button
                  className="package-action-btn primary pickup-collect-btn"
                  type="button"
                  onClick={() => onScan(bid)}
                >
                  Recoger
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pickup-modal-mobile">
        {bids.map(bid => (
          <article className="package-card-mobile pickup-transport-card" key={bid.id}>
            <div className="package-card-header">
              <span className="package-id package-card-id">{bid.shipment_code || 'Sin código'}</span>
              <span className="pickup-status">PENDIENTE RECOGIDA</span>
            </div>
            <div className="package-card-created">Creado: {formatDate(bid.shipment_created_at)}</div>
            <div className="package-card-dest">
              <div
                className="pickup-route"
                role="button"
                tabIndex={0}
                onClick={() => onTrack(bid)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onTrack(bid);
                }}
              >
                <span>{bid.origin || 'Sin origen'}</span>
                <span>→</span>
                <span>{bid.destination || 'Sin destino'}</span>
              </div>
            </div>
            <div className="package-card-footer">
              <span className="package-card-price">{formatMoney(bid)}</span>
              <button className="package-action-btn primary pickup-collect-btn" type="button" onClick={() => onScan(bid)}>
                Recoger
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default function ShellPickupModal({
  state,
  onClose,
  onTrackReceiver,
  onTimelineReceiver,
  onScanDelivery,
  onTrackTransporter,
  onScanPickup,
}: Props) {
  useEffect(() => {
    if (!state) return;
    document.body.classList.add('pickup-modal-open');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('pickup-modal-open');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [state, onClose]);

  const isReceiver = state?.profile === 'receptor';
  return (
    <div
      className="pickup-modal-overlay"
      id="pickupShipmentsModal"
      hidden={!state}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`pickup-modal${isReceiver ? ' pickup-modal-receiver' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pickupModalTitle"
      >
        <header className="pickup-modal-header">
          <div>
            <h2 id="pickupModalTitle">{isReceiver ? 'Envíos pendientes por recibir' : 'Envíos pendientes por recogida'}</h2>
            <p id="pickupModalSubtitle">
              {isReceiver
                ? 'Estos son los envíos que están en camino hacia ti.'
                : 'Selecciona un envío para consultar sus datos antes de recogerlo.'}
            </p>
          </div>
          <button className="pickup-modal-close" id="closePickupShipmentsModal" type="button" aria-label="Cerrar envíos pendientes" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="pickup-modal-body" id="pickupShipmentsContent">
          {state?.status === 'loading' && <p className="pickup-modal-loading">Cargando envíos pendientes...</p>}
          {state?.status === 'error' && <p className="pickup-modal-empty">No fue posible cargar los envíos pendientes.</p>}
          {state?.status === 'ready' && isReceiver && state.profile === 'receptor' && (
            state.shipments.length === 0
              ? <p className="pickup-modal-empty">No tienes envíos en tránsito.</p>
              : (
                <div className="pickup-receiver-list">
                  {state.shipments.map(shipment => (
                    <ReceiverCard
                      key={shipment.id}
                      shipment={shipment}
                      onTrack={() => onTrackReceiver(shipment)}
                      onTimeline={() => onTimelineReceiver(shipment)}
                      onScan={() => onScanDelivery(shipment)}
                    />
                  ))}
                </div>
              )
          )}
          {state?.status === 'ready' && state.profile === 'transportista' && (
            state.bids.length === 0
              ? <p className="pickup-modal-empty">No tienes envíos pendientes por recoger.</p>
              : <TransporterRows bids={state.bids} onTrack={onTrackTransporter} onScan={onScanPickup} />
          )}
        </div>
      </section>
    </div>
  );
}
