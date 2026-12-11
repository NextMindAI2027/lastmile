import {
  createShipmentIncident,
  getSession,
  getShipmentIncidents,
  resendShipmentIncident,
  updateShipmentIncident,
} from '../../../services/auth';
import type { IncidentApi } from '../models/incident.model';

function requireSession() {
  const session = getSession();
  if (!session) throw new Error('Sesión no disponible');
  return session;
}

export const incidentApi: IncidentApi = {
  load: shipmentId => getShipmentIncidents(requireSession(), shipmentId),
  create: (shipmentId, payload) => createShipmentIncident(requireSession(), shipmentId, payload),
  update: (shipmentId, incidentId, payload) =>
    updateShipmentIncident(requireSession(), shipmentId, incidentId, payload),
  resend: (shipmentId, incidentId) =>
    resendShipmentIncident(requireSession(), shipmentId, incidentId),
};
