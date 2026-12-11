import { useState } from 'react';
import { QrStandardModal } from '../../../shared/qr/QrStandard';

export type RouteDeliveryPackage = {
  packageId: string;
  shipmentId: string;
  code: string;
};

type Props = {
  route: { id: string; code: string };
  recipient: { id: string; name: string };
  packages: RouteDeliveryPackage[];
  carrier: { id: string; name: string; email: string };
  onClose: () => void;
  onValidate: () => Promise<boolean>;
  onDelivered: () => void;
};

export default function RouteDeliveryQrModal({
  route,
  recipient,
  packages,
  carrier,
  onClose,
  onValidate,
  onDelivered,
}: Props) {
  const [deliveredAt] = useState(() => new Date().toISOString());
  const [checking, setChecking] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('');

  const payload = JSON.stringify({
    tipo: 'EC1_ENTREGA_GRUPAL',
    version: 1,
    ruta: { id: route.id, codigo: route.code },
    parada: { id: recipient.id, nombre: recipient.name },
    envios: packages.map(pkg => ({ id: pkg.shipmentId, codigo: pkg.code })),
    transportador: { id: carrier.id, nombre: carrier.name, correo: carrier.email },
    receptor: { nombre: recipient.name },
    fecha_entrega: deliveredAt,
  });

  const validate = async () => {
    if (checking || confirmed) return;
    setChecking(true);
    setMessage('');
    try {
      const done = await onValidate();
      if (done) {
        setConfirmed(true);
        setMessage('Entrega confirmada por el receptor.');
        onDelivered();
      } else {
        setMessage('La entrega aún no ha sido confirmada por el receptor.');
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'No fue posible validar la entrega.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <QrStandardModal
      caseType="group-delivery"
      value={payload}
      code={route.code}
      modalTitle="Entrega de paquetes"
      modalSubtitle={`Parada ${recipient.name} · ${packages.length} paquete(s)`}
      generatedAt={deliveredAt}
      overlayId="routeDeliveryQrOverlay"
      qrId="routeDeliveryQrCode"
      titleId="routeDeliveryTitle"
      locationFallback="Las coordenadas se registran cuando el receptor confirma la entrega"
      extraMeta={[
        { label: 'Transportador', value: carrier.name || carrier.email },
        { label: 'Receptor', value: recipient.name },
        { label: 'Paquetes', value: String(packages.length) },
      ]}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="shipping-route-secondary qr-standard-secondary" onClick={onClose}>
            Cerrar
          </button>
          <button
            type="button"
            className="shipping-route-primary qr-standard-primary"
            onClick={() => void validate()}
            disabled={checking || confirmed}
          >
            {checking ? 'Validando…' : confirmed ? 'Entrega confirmada' : 'Validar entrega'}
          </button>
        </>
      )}
    >
      <ul className="qr-standard-package-list">
        {packages.map(pkg => (
          <li key={pkg.packageId}>
            <strong>{pkg.code}</strong>
            <span>Paquete de la parada</span>
          </li>
        ))}
      </ul>

      {message && (
        <p
          className={`qr-standard-feedback${confirmed ? ' is-success' : ''}`}
          role="status"
        >
          {message}
        </p>
      )}
    </QrStandardModal>
  );
}
