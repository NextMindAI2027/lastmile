import { ChatIcon, IncidentIcon } from './icons';

type Props = {
  shipmentId: string;
  code: string;
  canIncident: boolean;
  onChat: () => void;
  onIncident: () => void;
};

export default function ShipmentActionIcons({ shipmentId, code, canIncident, onChat, onIncident }: Props) {
  return (
    <div className="shipment-action-icons">
      <button
        className="chat-icon-btn"
        type="button"
        data-chat-shipment={shipmentId}
        aria-label={`Abrir chat del envío ${code}`}
        title="Abrir chat"
        onClick={event => {
          event.stopPropagation();
          onChat();
        }}
      >
        <ChatIcon />
      </button>
      {canIncident ? (
        <button
          className="chat-icon-btn incident-icon-btn"
          type="button"
          data-incident-shipment={shipmentId}
          data-incident-code={code}
          aria-label={`Reportar incidente del envío ${code}`}
          title="Reportar incidente"
          onClick={event => {
            event.stopPropagation();
            onIncident();
          }}
        >
          <IncidentIcon />
        </button>
      ) : null}
    </div>
  );
}
