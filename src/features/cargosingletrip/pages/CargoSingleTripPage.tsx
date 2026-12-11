import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CreacionSolicitudEntregaPage from '../../creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage';

type CargoSingleTripPageProps = {
  embedded?: boolean;
};

/**
 * Carga de un solo viaje: reutiliza el formulario de solicitud con la
 * naturaleza "Carga Pesada" y crea exactamente un envío por solicitud.
 */
export default function CargoSingleTripPage({ embedded = false }: CargoSingleTripPageProps) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!embedded) return;

    const closeCargoSingleTrip = () => {
      window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
      navigate('/app/home');
    };

    window.addEventListener('close-create-request', closeCargoSingleTrip);
    return () => window.removeEventListener('close-create-request', closeCargoSingleTrip);
  }, [embedded, navigate]);

  return (
    <CreacionSolicitudEntregaPage
      embedded={embedded}
      cargoNature="Carga Pesada"
      variant="carga"
    />
  );
}
