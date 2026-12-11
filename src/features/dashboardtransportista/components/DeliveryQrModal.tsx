import { useEffect } from 'react';
import type { DeliveryQrData } from '../models/dashboardtransportista.model';
import { QrStandardModal } from '../../../shared/qr/QrStandard';

type Props = {
  data: DeliveryQrData;
  validating: boolean;
  onClose: () => void;
  onValidate: () => void;
};

export default function DeliveryQrModal({ data, validating, onClose, onValidate }: Props) {
  useEffect(() => {
    document.body.classList.add('delivery-qr-open');
    return () => document.body.classList.remove('delivery-qr-open');
  }, []);

  const carrierLabel = data.carrier.nombre
    ? `${data.carrier.nombre}${data.carrier.id ? ` · ${String(data.carrier.id).slice(0, 8).toUpperCase()}` : ''}`
    : data.carrier.id
      ? String(data.carrier.id).slice(0, 8).toUpperCase()
      : 'Sin asignar';

  return (
    <QrStandardModal
      caseType="delivery"
      value={data.payload}
      code={data.code}
      modalTitle="Entrega del paquete"
      modalSubtitle="Código QR para el receptor"
      generatedAt={data.deliveredAt}
      overlayId="deliveryQrOverlay"
      qrId="deliveryQrCode"
      titleId="deliveryQrTitle"
      locationFallback="Las coordenadas se registran cuando el receptor confirma la entrega"
      extraMeta={[
        {
          label: 'Transportador',
          value: carrierLabel,
          id: 'deliveryQrCarrier',
        },
        {
          label: 'Receptor',
          value: data.recipientName || 'Sin destinatario asignado',
          id: 'deliveryQrRecipient',
        },
      ]}
      onClose={onClose}
      footer={(
        <button
          className="mini-btn deliver-btn delivery-qr-done qr-standard-primary"
          id="deliveryQrDone"
          type="button"
          disabled={validating}
          onClick={onValidate}
        >
          VALIDAR LA ENTREGA
        </button>
      )}
    />
  );
}
