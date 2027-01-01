import { Component, Suspense, lazy, type ReactNode } from 'react';
import type { FlowNode } from './design.data';
import type { ShipmentBid } from '../../../../services/auth';
import { QrStandardCard } from '../../../../shared/qr/QrStandard';

const LoginPage = lazy(() => import('../../../login/pages/LoginPage'));
const CreacionSolicitudEntregaPage = lazy(
  () => import('../../../creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage'),
);
const CompartirQRPage = lazy(() => import('../../../compartirqr/pages/CompartirQRPage'));
const QREscaneoPage = lazy(() => import('../../../qrescaneo/pages/QREscaneoPage'));
const PujarFletePage = lazy(() => import('../../../pujarflete/pages/PujarFletePage'));
const PujaPage = lazy(() => import('../../../puja/pages/PujaPage'));
const QRAsignacionPage = lazy(() => import('../../../qrasignacion/pages/QRAsignacionPage'));
const QRGeneradoPage = lazy(() => import('../../../qrgenerado/pages/QRGeneradoPage'));
const ConfirmacionRecepcionPage = lazy(
  () => import('../../../confirmacionrecepcion/pages/ConfirmacionRecepcionPage'),
);
const ConfirmacionTransaccionPage = lazy(
  () => import('../../../confirmaciontransaccion/pages/ConfirmacionTransaccionPage'),
);

const DEMO_SHIPMENT = {
  shipmentId: '00000000-0000-4000-8000-000000000002',
  code: '#002',
  status: 'EN_PUJA',
  origin: 'Bogotá',
  destination: 'Medellín',
  weight: '15 kg',
  description: 'Documentos y equipos electrónicos',
  declaredValue: 'COP 2.500.000',
  currency: 'COP',
  deliveryAt: '2026-12-30T16:00:00.000Z',
  senderName: 'Juan Pérez',
  senderEmail: 'juan@example.com',
  recipientName: 'María Gómez',
  recipientEmail: 'maria@example.com',
};

const DEMO_BIDS: ShipmentBid[] = [
  {
    id: 'bid-1',
    transportista_id: 'carrier-1',
    transportista_nombre: 'Transportes Rápidos',
    monto: '185000',
    moneda: 'COP',
    estado: 'OFRECIDA',
    tiempo_entrega: '6 horas',
    servicios: ['Seguro incluido', 'GPS'],
    nota: 'Entrega el mismo día.',
    created_at: '2026-12-29T10:00:00.000Z',
    rating_avg: 4.8,
    rating_count: 32,
  },
  {
    id: 'bid-2',
    transportista_id: 'carrier-2',
    transportista_nombre: 'Logística Andina',
    monto: '172000',
    moneda: 'COP',
    estado: 'OFRECIDA',
    tiempo_entrega: '9 horas',
    servicios: ['GPS'],
    nota: 'Recogemos en la tarde.',
    created_at: '2026-12-29T09:15:00.000Z',
    rating_avg: 4.5,
    rating_count: 18,
  },
];

const DEMO_DELIVERY_PAYLOAD = JSON.stringify({
  tipo: 'EC1_ENTREGA',
  version: 1,
  envio: { id: DEMO_SHIPMENT.shipmentId, codigo: DEMO_SHIPMENT.code },
  transportador: {
    id: 'carrier-1',
    nombre: 'Transportes Rápidos',
    correo: 'transportes@example.com',
  },
  receptor: { nombre: DEMO_SHIPMENT.recipientName },
  fecha_entrega: '2026-12-29T15:30:00.000Z',
});

function previewFor(node: FlowNode): ReactNode {
  switch (node.id) {
    case 1:
      return <LoginPage embedded />;
    case 2:
      return <CreacionSolicitudEntregaPage embedded />;
    case 3:
      return <CompartirQRPage embedded />;
    case 4:
    case 8:
    case 10:
      return <QREscaneoPage embedded autoStart={false} mode="pickup" />;
    case 5:
      return <PujarFletePage embedded shipment={DEMO_SHIPMENT} />;
    case 6:
      return (
        <PujaPage
          embedded
          shipment={DEMO_SHIPMENT}
          onLoadBids={async () => DEMO_BIDS}
        />
      );
    case 7:
      return <QRAsignacionPage embedded />;
    case 9:
      return <QRGeneradoPage embedded shipment={{ shipmentId: DEMO_SHIPMENT.shipmentId, code: DEMO_SHIPMENT.code }} />;
    case 11:
      return (
        <QrStandardCard
          caseType="delivery"
          value={DEMO_DELIVERY_PAYLOAD}
          code={DEMO_SHIPMENT.code}
          subtitle={`${DEMO_SHIPMENT.origin} → ${DEMO_SHIPMENT.destination}`}
          showTimer={false}
          showLocation={false}
          showHelp={false}
          showActions={false}
          extraMeta={[
            { label: 'Transportador', value: 'Transportes Rápidos' },
            { label: 'Receptor', value: DEMO_SHIPMENT.recipientName },
          ]}
        />
      );
    case 12:
      return <QREscaneoPage embedded autoStart={false} mode="delivery" />;
    case 13:
      return <ConfirmacionRecepcionPage embedded />;
    case 14:
      return <ConfirmacionTransaccionPage embedded />;
    default:
      return null;
  }
}

class PreviewErrorBoundary extends Component<
  { children: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="design-form-fallback">
          <strong>No fue posible renderizar la vista previa.</strong>
          <span>Puedes abrir el formulario desde su ruta en una pestaña nueva.</span>
        </div>
      );
    }
    return this.props.children;
  }
}

type Props = {
  node: FlowNode;
};

export default function DesignFormPreview({ node }: Props) {
  if (!node.form) {
    return (
      <div className="design-form-empty">
        <span className="design-form-empty-icon" aria-hidden="true">📄</span>
        <strong>Este paso no tiene un formulario asociado.</strong>
        <span>{node.desc}</span>
      </div>
    );
  }

  return (
    <div className="design-form-preview">
      <div className="design-form-meta">
        <div className="design-form-meta-copy">
          <span className="design-form-eyebrow">Formulario asociado</span>
          <h3>{node.form.name}</h3>
          <p>{node.form.description}</p>
          <div className="design-form-file-row">
            <code>{node.form.route}</code>
            <span>{node.form.file}</span>
          </div>
        </div>
        <a
          className="btn btn-ghost design-form-open-link"
          href={node.form.route}
          target="_blank"
          rel="noreferrer"
        >
          Abrir ruta
        </a>
      </div>

      <div className="design-form-frame" aria-label={`Vista previa de ${node.form.name}`}>
        <div className="design-form-canvas" aria-hidden="true">
          <PreviewErrorBoundary>
            <Suspense
              fallback={(
                <div className="design-form-loading">
                  <span className="design-form-spinner" aria-hidden="true" />
                  <span>Cargando formulario…</span>
                </div>
              )}
            >
              {previewFor(node)}
            </Suspense>
          </PreviewErrorBoundary>
        </div>
        <div className="design-form-readonly">
          Vista previa de solo lectura del formulario real
        </div>
      </div>
    </div>
  );
}
