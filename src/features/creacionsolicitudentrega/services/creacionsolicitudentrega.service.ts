import {
  createShipment,
  getCarrierOptions,
  getMyProfile,
  getVisibleShipments,
  lookupRecipient as lookupRecipientRequest,
  uploadShipmentAttachment,
  type AuthSession,
  type CarrierOption,
  type RecipientLookupResult,
  type ShipmentAttachmentUpload,
  type ShipmentCreatePayload,
  type UserProfile,
  type VisibleShipment,
} from '../../../services/auth';
import type { CreacionSolicitudEntregaViewModel } from '../models/creacionsolicitudentrega.model';

export const creacionsolicitudentregaService = {
  getPage(): Pick<CreacionSolicitudEntregaViewModel, 'page'> {
    return { page: 'creacionsolicitudentrega' };
  },

  getProfile(session: AuthSession): Promise<UserProfile> {
    return getMyProfile(session);
  },

  listCarriers(session: AuthSession): Promise<CarrierOption[]> {
    return getCarrierOptions(session);
  },

  lookupRecipient(session: AuthSession, email: string): Promise<RecipientLookupResult> {
    return lookupRecipientRequest(session, email);
  },

  async listPreviousShipments(session: AuthSession): Promise<VisibleShipment[]> {
    const shipments = await getVisibleShipments(session, 'ENTREGADO');
    return shipments.filter(shipment => (
      shipment.status === 'ENTREGADO' && shipment.sender_id === session.user.id
    ));
  },

  async createWithAttachments(
    session: AuthSession,
    payload: ShipmentCreatePayload,
    attachments: ShipmentAttachmentUpload[],
  ): Promise<VisibleShipment> {
    const created = await createShipment(session, payload);
    for (const attachment of attachments) {
      try {
        await uploadShipmentAttachment(session, created.id, attachment);
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : 'error desconocido';
        throw new Error(
          `La solicitud #${created.code} se creó, pero no se pudo guardar "${attachment.file.name}": ${detail}`,
        );
      }
    }
    return created;
  },
};
