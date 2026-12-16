import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import PujaPage from '../../puja/pages/PujaPage';
import {
  acceptBid,
  getBidVehicles,
  getSession,
  getShipmentBids,
  getVisibleShipments,
} from '../../../services/auth';

type ShipmentContext = {
  shipmentId?: string;
  code: string;
  status?: string;
  origin: string;
  destination: string;
  weight?: string;
  description?: string;
  declaredValue?: string;
  currency?: string;
  deliveryAt?: string | null;
  senderName?: string;
  senderEmail?: string;
  recipientName?: string;
  recipientEmail?: string;
  preferredCarrierId?: string | null;
};

function toContext(raw: {
  id: string;
  code: string;
  status?: string;
  origin: string;
  destination: string;
  weight_kg?: number | null;
  description?: string | null;
  declared_value?: string | null;
  declared_value_currency?: string | null;
  suggested_delivery_at?: string | null;
  actual_delivery_at?: string | null;
  sender_name?: string | null;
  sender_email?: string | null;
  recipient_name?: string | null;
  recipient_email?: string | null;
  preferred_carrier_id?: string | null;
}, fallback: ShipmentContext | null): ShipmentContext {
  const amount = raw.declared_value != null ? Number(raw.declared_value) : Number.NaN;
  return {
    shipmentId: raw.id,
    code: raw.code,
    status: raw.status || fallback?.status,
    origin: raw.origin,
    destination: raw.destination,
    weight: raw.weight_kg != null ? String(raw.weight_kg) : fallback?.weight,
    description: raw.description || fallback?.description,
    declaredValue: Number.isFinite(amount)
      ? `${raw.declared_value_currency || 'COP'} ${amount.toLocaleString('es-CO')}`
      : fallback?.declaredValue,
    currency: raw.declared_value_currency || fallback?.currency,
    // Para la consulta de pujas se usa la fecha deseada, no la entrega real.
    deliveryAt: raw.suggested_delivery_at || raw.actual_delivery_at || fallback?.deliveryAt || null,
    senderName: raw.sender_name || fallback?.senderName,
    senderEmail: raw.sender_email || fallback?.senderEmail,
    recipientName: raw.recipient_name || fallback?.recipientName,
    recipientEmail: raw.recipient_email || fallback?.recipientEmail,
    preferredCarrierId: raw.preferred_carrier_id || fallback?.preferredCarrierId,
  };
}

export default function PujaView() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialShipment = useMemo(
    () => (location.state as { shipment?: ShipmentContext } | null)?.shipment ?? null,
    [location.state],
  );
  const [shipment, setShipment] = useState<ShipmentContext | null>(initialShipment);

  useEffect(() => {
    if (!initialShipment?.shipmentId) {
      navigate('/app/home', { replace: true });
      return undefined;
    }

    setShipment(initialShipment);
    const session = getSession();
    if (!session) return undefined;

    let cancelled = false;
    void getVisibleShipments(
      session,
      undefined,
      undefined,
      undefined,
      initialShipment.shipmentId,
      true,
    )
      .then(rows => {
        if (cancelled) return;
        const raw = (Array.isArray(rows) ? rows : []).find(
          row => String(row.id) === String(initialShipment.shipmentId),
        );
        if (raw) setShipment(toContext(raw, initialShipment));
      })
      .catch(error => {
        console.warn('No fue posible completar los datos del envío para las pujas:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [initialShipment, navigate]);

  useEffect(() => {
    // Aceptar una puja, volver o cerrar emite este evento (igual que el panel anterior).
    const onClose = () => navigate('/app/home', { replace: true });
    window.addEventListener('close-shipment-bids', onClose);
    return () => window.removeEventListener('close-shipment-bids', onClose);
  }, [navigate]);

  if (!shipment) return null;

  return createPortal(
    <div className="view active" id="view-pujas">
      <PujaPage
        embedded
        shipment={shipment}
        onLoadBids={async (shipmentId) => {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          return getShipmentBids(session, shipmentId);
        }}
        onLoadVehicles={async (bidId) => {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          return getBidVehicles(session, bidId);
        }}
        onAcceptBid={async (bidId) => {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          return acceptBid(session, bidId);
        }}
      />
    </div>,
    document.body,
  );
}
