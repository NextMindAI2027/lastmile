import type { MouseEvent } from 'react';
import type { PujarFleteServiceId, PujarFleteServices } from '../models/pujarflete.model';

type ServicesModalProps = {
  open: boolean;
  services: PujarFleteServices;
  premiumHint: string;
  onToggle: (service: PujarFleteServiceId, checked: boolean) => void;
  onClose: () => void;
};

const SERVICE_OPTIONS: Array<{
  id: PujarFleteServiceId;
  icon: string;
  label: string;
  description: string;
}> = [
  {
    id: 'insurance',
    icon: '🛡️',
    label: 'Seguro hasta $1.000.000',
    description: 'Protección completa del paquete',
  },
  {
    id: 'gpsTracking',
    icon: '📍',
    label: 'Rastreo GPS en vivo',
    description: 'Seguimiento en tiempo real',
  },
  {
    id: 'expressDelivery',
    icon: '⚡',
    label: 'Entrega express',
    description: 'Prioridad en la entrega',
  },
];

export default function ServicesModal({ open, services, premiumHint, onToggle, onClose }: ServicesModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="servicesOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="servicesTitle"
      aria-hidden={open ? 'false' : 'true'}
      onClick={handleBackdrop}
    >
      <div className="modal">
        <div className="modal-header">
          <h3 id="servicesTitle">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4-6.2-4.6-6.2 4.6 2.4-7.4L2 9.4h7.6z" />
            </svg>
            Servicios Adicionales
          </h3>
          <button className="modal-close" id="servicesClose" type="button" aria-label="Cerrar servicios" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          <p className="modal-hint">
            Selecciona los servicios que quieres incluir en tu puja. Puedes elegirlos todos o solo algunos.
          </p>
          <p className="premium-hint" id="premiumServicesHint">
            {premiumHint}
          </p>
          <div className="checkbox-group">
            {SERVICE_OPTIONS.map(option => (
              <label className="checkbox-item" key={option.id}>
                <input
                  type="checkbox"
                  id={option.id}
                  checked={services[option.id]}
                  onChange={event => onToggle(option.id, event.target.checked)}
                />
                <span className="checkbox-mark">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <div className="checkbox-content">
                  <span className="checkbox-icon">{option.icon}</span>
                  <div>
                    <div className="checkbox-label">{option.label}</div>
                    <div className="checkbox-desc">{option.description}</div>
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" id="servicesApply" type="button" onClick={onClose}>
            <span>Aplicar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
