import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearSession, getSession, getVisibleShipments, type AuthSession, type VisibleShipment } from '../../../services/auth';
import './confirmacion-exitosa-acciones.css';

type ShipmentFilter = 'EN_PUJA' | 'EN_TRANSITO' | undefined;

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'EN PUJA',
  EN_TRANSITO: 'EN TRÁNSITO',
  DEVOLUCION: 'DEVOLUCIÓN',
  DEVOLUCION_EN_TRANSITO: 'DEVOLUCIÓN EN TRÁNSITO',
  DEVOLUCION_RECIBIDA: 'DEVOLUCIÓN RECIBIDA',
  ENTREGADO: 'ENTREGADO',
};

export default function ConfirmacionExitosaAccionesPage() {
  const navigate = useNavigate();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [shipments, setShipments] = useState<VisibleShipment[]>([]);
  const [filter, setFilter] = useState<ShipmentFilter>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const currentSession = getSession();
    if (!currentSession) {
      navigate('/login', { replace: true });
      return;
    }
    setSession(currentSession);
  }, [navigate]);

  const loadShipments = async (status?: ShipmentFilter) => {
    if (!session) return;
    setFilter(status);
    setLoading(true);
    setError('');
    try {
      setShipments(await getVisibleShipments(session, status));
    } catch (cause) {
      if (cause instanceof Error && /sesión|token|autenticación/i.test(cause.message)) {
        clearSession();
        navigate('/login', { replace: true });
        return;
      }
      setError(cause instanceof Error ? cause.message : 'No fue posible cargar los envíos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!session || (!session.user.is_admin && session.user.role !== 'administrador')) return;
    void loadShipments();
  }, [session]);

  if (!session) return null;

  const role = session.user.role;
  const action = {
    remitente: { label: 'Crear Solicitud de Entrega', icon: '＋' },
    transportista: { label: 'Ver Pujas', icon: '↗' },
    receptor: { label: 'Recibir Paquete', icon: '✓' },
    administrador: { label: 'Ver todos los envíos', icon: '⌕' },
  }[role];

  const handleAction = () => {
    if (role === 'remitente') {
      navigate('/creacionsolicitudentrega');
      return;
    }
    if (role === 'transportista') void loadShipments('EN_PUJA');
    else if (role === 'receptor') void loadShipments('EN_TRANSITO');
    else void loadShipments();
  };

  return (
    <main className="success-profile-page">
      <header className="success-profile-hero">
        <div className="success-profile-check" aria-hidden="true">✓</div>
        <p className="success-profile-eyebrow">Envío Fácil</p>
        <h1>¡Proceso completado!</h1>
        <p>Continúa con la siguiente acción de tu perfil.</p>
        <span className="success-profile-user">{session.user.name} · {roleLabel(role)}</span>
      </header>

      <section className="success-profile-actions" aria-labelledby="next-action-title">
        <div>
          <p className="success-profile-eyebrow">Siguiente paso</p>
          <h2 id="next-action-title">¿Qué quieres hacer ahora?</h2>
        </div>
        <button className="success-profile-action-button" type="button" onClick={handleAction}>
          <span aria-hidden="true">{action.icon}</span>
          {action.label}
        </button>
      </section>

      {(role !== 'remitente' || session.user.is_admin) && (loading || filter !== undefined || role === 'administrador' || session.user.is_admin) && (
        <section className="success-profile-shipments" aria-live="polite">
          <div className="success-profile-list-heading">
            <div>
              <p className="success-profile-eyebrow">Envíos relacionados con tu cuenta</p>
              <h2>{listTitle(role, filter, session.user.is_admin)}</h2>
            </div>
            <span className="success-profile-count">{shipments.length}</span>
          </div>

          {loading && <p className="success-profile-state">Cargando envíos…</p>}
          {error && <p className="success-profile-state error" role="alert">{error}</p>}
          {!loading && !error && shipments.length === 0 && (
            <p className="success-profile-state">No hay envíos relacionados que coincidan con este estado.</p>
          )}
          {!loading && shipments.length > 0 && (
            <div className="success-profile-shipment-list">
              {shipments.map(shipment => (
                <article className="success-profile-shipment" key={shipment.id}>
                  <div className="success-profile-shipment-top">
                    <span className="package-id success-profile-code">#{shipment.code}</span>
                    <span className="success-profile-status">{STATUS_LABELS[shipment.status] || shipment.status.replaceAll('_', ' ')}</span>
                  </div>
                  <h3>{shipment.origin} <span aria-hidden="true">→</span> {shipment.destination}</h3>
                  <p>{shipment.description}</p>
                  <div className="success-profile-shipment-meta">
                    <span>Remitente: {shipment.sender_name}</span>
                    <span>Receptor: {shipment.recipient_name}</span>
                    <span>Peso: {shipment.weight_kg} kg</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function roleLabel(role: AuthSession['user']['role']): string {
  return {
    remitente: 'Remitente',
    transportista: 'Transportista',
    receptor: 'Receptor',
    administrador: 'Administrador',
  }[role];
}

function listTitle(role: AuthSession['user']['role'], filter?: ShipmentFilter, isAdmin = false): string {
  if (role === 'transportista') return 'Envíos en puja relacionados contigo';
  if (role === 'receptor') return 'Envíos en tránsito o devolución dirigidos a ti';
  if (role === 'administrador' || isAdmin) return 'Todos los envíos';
  return filter === 'EN_PUJA' ? 'Envíos en puja' : 'Envíos en tránsito o devolución';
}
