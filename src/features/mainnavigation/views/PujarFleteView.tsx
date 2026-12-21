import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PujarFletePage from '../../pujarflete/pages/PujarFletePage';
import { createBid, getSession } from '../../../services/auth';

type ShipmentContext = {
  shipmentId?: string;
  code: string;
  origin: string;
  destination: string;
  weight?: string;
  description?: string;
  declaredValue?: string;
  currency?: string;
  distanceKm?: string | number | null;
  deliveryAt?: string | null;
};

export default function PujarFleteView() {
  const navigate = useNavigate();
  const location = useLocation();
  const shipment = (location.state as { shipment?: ShipmentContext } | null)?.shipment ?? null;

  useEffect(() => {
    if (!shipment) navigate('/app/home', { replace: true });
  }, [shipment, navigate]);

  useEffect(() => {
    // El formulario embebido cierra la puja con este evento (cancelar, enviar o volver).
    const onClose = () => navigate('/app/home', { replace: true });
    window.addEventListener('close-shipment-bids', onClose);
    return () => window.removeEventListener('close-shipment-bids', onClose);
  }, [navigate]);

  if (!shipment) return null;

  return (
    <div className="view active" id="view-pujar-flete">
      <PujarFletePage
        embedded
        shipment={shipment}
        onSubmit={async (payload) => {
          const session = getSession();
          if (!session) throw new Error('Sesión no disponible');
          await createBid(session, {
            shipment_id: payload.shipmentId,
            monto: payload.monto,
            moneda: payload.moneda,
            tiempo_entrega: payload.tiempoEntrega,
            nota: payload.nota,
            servicios: payload.servicios,
          });
        }}
      />
    </div>
  );
}
