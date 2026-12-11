import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getSession } from '../../../services/auth';
import { userHasActiveTrackingAddon } from '../../ratemanagement/services/ratemanagement.service';
import TrakingShipment from '../components/TrakingShipment';
import './traking-shipment-page.css';
import type { TrackingShipmentData } from '../models/trackingshipment.model';
import { fetchTrackingShipment } from '../services/trackingshipment.service';

type PageState =
  | { status: 'loading' }
  | { status: 'ready'; data: TrackingShipmentData }
  | { status: 'error'; message: string };

export default function TrakingShipmentPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shipmentId = searchParams.get('shipmentId') || searchParams.get('shipment') || '';
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<PageState>({ status: 'loading' });
  const trackingAddonActive = useMemo(
    () => userHasActiveTrackingAddon(getSession()?.user),
    [],
  );

  useEffect(() => {
    document.body.classList.add('tracking-page-open');
    return () => document.body.classList.remove('tracking-page-open');
  }, []);

  useEffect(() => {
    if (!shipmentId) {
      setState({ status: 'error', message: 'No se indicó el envío que deseas seguir.' });
      return;
    }
    const session = getSession();
    if (!session) {
      navigate('/login', { replace: true });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading' });
    fetchTrackingShipment(session, shipmentId)
      .then(data => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message:
            reason instanceof Error
              ? reason.message
              : 'No fue posible cargar el seguimiento del envío.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt, navigate, shipmentId]);

  const goBack = () => {
    const historyIndex = Number(window.history.state?.idx ?? 0);
    if (historyIndex > 0) {
      navigate(-1);
    } else {
      navigate('/app/home');
    }
  };

  if (state.status === 'ready') {
    return (
      <TrakingShipment
        data={state.data}
        trackingAddonActive={trackingAddonActive}
        onBack={goBack}
        onContact={() =>
          navigate(`/app/chat?shipment=${encodeURIComponent(state.data.shipmentId)}&locked=1`)
        }
      />
    );
  }

  return (
    <div className="tracking-shipment tracking-state-page">
      <div className="tracking-bg-blob tracking-blob-1" />
      <div className="tracking-bg-blob tracking-blob-2" />
      <div className="tracking-state-card" role="status" aria-live="polite">
        {state.status === 'loading' ? (
          <>
            <div className="tracking-state-spinner" aria-hidden="true" />
            <h1>Cargando seguimiento</h1>
            <p>Estamos ubicando la ruta y los hitos del envío.</p>
          </>
        ) : (
          <>
            <div className="tracking-state-icon" aria-hidden="true">!</div>
            <h1>No pudimos abrir el seguimiento</h1>
            <p>{state.message}</p>
            <div className="tracking-state-actions">
              <button type="button" className="tracking-state-btn" onClick={goBack}>
                Volver
              </button>
              <button
                type="button"
                className="tracking-state-btn primary"
                onClick={() => setAttempt(current => current + 1)}
              >
                Reintentar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
