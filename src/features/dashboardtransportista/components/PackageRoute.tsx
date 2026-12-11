import type { KeyboardEvent } from 'react';
import { TRACKING_ROUTE_TOOLTIP } from '../utils/dashboardtransportista.helpers';
import { PinIcon } from './icons';

type Props = {
  origin: string;
  destination: string;
  description: string;
  shipmentId: string;
  code: string;
  variant: 'table' | 'grid';
  onOpenTracking: (shipmentId: string) => void;
};

export default function PackageRoute({
  origin,
  destination,
  description,
  shipmentId,
  code,
  variant,
  onOpenTracking,
}: Props) {
  const activate = () => onOpenTracking(shipmentId);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activate();
  };

  if (variant === 'grid') {
    return (
      <div
        className="package-grid-route"
        data-tracking-id={shipmentId}
        role="button"
        tabIndex={0}
        aria-label={`Abrir seguimiento del envío ${code}`}
        title={`Recogida: ${origin} → Entrega: ${destination}\n${TRACKING_ROUTE_TOOLTIP}`}
        onClick={activate}
        onKeyDown={onKeyDown}
      >
        <span>{origin}</span>
        <span className="arrow">→</span>
        <span>{destination}</span>
      </div>
    );
  }

  return (
    <div
      className="package-route"
      data-tracking-id={shipmentId}
      role="button"
      tabIndex={0}
      aria-label={`Abrir seguimiento del envío ${code}`}
      title={`${description || `Recogida: ${origin} → Entrega: ${destination}`}\n${TRACKING_ROUTE_TOOLTIP}`}
      onClick={activate}
      onKeyDown={onKeyDown}
    >
      <span className="package-route-origin">
        <PinIcon />
        {origin}
      </span>
      <span className="package-route-arrow">→</span>
      <span className="package-route-dest">
        <PinIcon />
        {destination}
      </span>
    </div>
  );
}
