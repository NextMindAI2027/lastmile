import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSession } from '../../../services/auth';
import CreacionSolicitudEntregaPage from '../../creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage';

export default function CreateView() {
  const navigate = useNavigate();
  const session = getSession();
  const role = String(session?.user?.role || '').trim().toLowerCase();

  useEffect(() => {
    if (role && role !== 'remitente') {
      navigate('/app/home', { replace: true });
    }
  }, [navigate, role]);

  useEffect(() => {
    const closeCreateRequest = () => {
      // Refresca los dashboards que pudieron quedar desactualizados tras crear el envío.
      window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
      window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
      navigate('/app/home');
    };

    window.addEventListener('close-create-request', closeCreateRequest);
    return () => window.removeEventListener('close-create-request', closeCreateRequest);
  }, [navigate]);

  if (role !== 'remitente') {
    return null;
  }

  return (
    <div className="view active" id="view-create">
      <CreacionSolicitudEntregaPage embedded />
    </div>
  );
}
