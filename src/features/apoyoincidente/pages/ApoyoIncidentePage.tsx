import { useCallback, useEffect, useState } from 'react';
import {
  createIncidentSupportPlan,
  getIncidentSupportCandidates,
  getSession,
  type IncidentSupportCandidateDto,
} from '../../../services/auth';

export default function ApoyoIncidentePage() {
  const [candidates, setCandidates] = useState<IncidentSupportCandidateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [intactByIncident, setIntactByIncident] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const session = getSession();
    if (!session) return;
    setLoading(true);
    try {
      setCandidates(await getIncidentSupportCandidates(session, true));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No fue posible cargar los incidentes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createPlan(candidate: IncidentSupportCandidateDto) {
    const session = getSession();
    if (!session) return;
    if (candidate.severity === 'critical' || !intactByIncident[candidate.incident_id]) return;
    setBusyId(candidate.incident_id);
    setMessage('');
    try {
      const plan = await createIncidentSupportPlan(session, candidate.incident_id, {
        package_intact: true,
        notes: 'Recoger en el sitio del incidente y entregar en la dirección del destinatario.',
      });
      setMessage(`Plan creado. ${plan.notified_drivers} conductores fueron notificados.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No fue posible crear el plan de apoyo');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="incident-support-page">
      <div className="incident-support-header">
        <div>
          <p className="admin-eyebrow">Operación logística</p>
          <h2>Apoyo incidente</h2>
          <p>Evalúa la gravedad, confirma que el paquete está intacto y activa una recogida de apoyo.</p>
        </div>
        <button className="btn btn-ghost" type="button" onClick={() => void load()}>Actualizar</button>
      </div>
      {message && <div className="incident-support-message">{message}</div>}
      {loading ? <div className="incident-support-empty">Cargando incidentes...</div> : candidates.length === 0 ? (
        <div className="incident-support-empty">No hay incidentes no críticos disponibles para apoyo.</div>
      ) : (
        <div className="incident-support-list">
          {candidates.map(candidate => {
            const hasPlan = Boolean(candidate.support_plan_status);
            const isCritical = candidate.severity === 'critical';
            const packageIntact = Boolean(intactByIncident[candidate.incident_id]);
            return (
              <article className="incident-support-card" key={candidate.incident_id}>
                <div className="incident-support-card-top">
                  <div>
                    <span className="incident-support-code">{candidate.incident_code}</span>
                    <h3>Envío {candidate.shipment_code}</h3>
                  </div>
                  <span className={`incident-support-severity ${candidate.severity}`}>{candidate.severity_label}</span>
                </div>
                <p>{candidate.description}</p>
                <div className="incident-support-route">
                  <div><small>Recogida en incidente</small><strong>{candidate.incident_location || 'Coordenadas registradas'}</strong></div>
                  <div><small>Destino</small><strong>{candidate.destination_address}</strong></div>
                  <div><small>Destinatario</small><strong>{candidate.recipient_name}</strong></div>
                </div>
                <label className="incident-support-check">
                  <input
                    type="checkbox"
                    checked={packageIntact}
                    disabled={isCritical || hasPlan}
                    onChange={event => setIntactByIncident(previous => ({ ...previous, [candidate.incident_id]: event.target.checked }))}
                  />
                  Confirmo que el paquete sigue intacto
                </label>
                <div className="incident-support-actions">
                  <span>{hasPlan ? `Plan ${candidate.support_plan_status}` : isCritical ? 'Requiere atención crítica' : 'Sin plan de apoyo'}</span>
                  <button className="btn btn-primary" type="button" disabled={hasPlan || isCritical || !packageIntact || busyId === candidate.incident_id} onClick={() => void createPlan(candidate)}>
                    {busyId === candidate.incident_id ? 'Creando...' : hasPlan ? 'Plan creado' : isCritical ? 'No elegible' : 'Crear plan y notificar'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
