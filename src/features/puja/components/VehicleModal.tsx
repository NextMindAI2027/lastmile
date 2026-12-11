import type { MouseEvent } from 'react';
import type { CarrierVehicleCrewMember, CarrierVehicleDetails } from '../../../services/auth';
import type { VehicleLoadState } from '../models/puja.model';
import { formatCapacity, formatVehicleType } from '../utils/puja.utils';

type VehicleModalProps = {
  open: boolean;
  transporterName: string;
  state: VehicleLoadState;
  vehicles: CarrierVehicleDetails[];
  selectedId: string | null;
  onSelect: (vehicleId: string | null) => void;
  onClose: () => void;
};

function CrewPerson({ label, person }: { label: string; person: CarrierVehicleCrewMember }) {
  return (
    <div className="vehicle-crew-person">
      <span className="vehicle-crew-label">{label}</span>
      <span className="vehicle-crew-name">{person.name}</span>
      <span className="vehicle-crew-detail">
        <strong>Documento</strong> {person.document}
      </span>
      <span className="vehicle-crew-detail">
        <strong>Teléfono</strong> {person.phone}
      </span>
      {person.license && (
        <span className="vehicle-crew-detail">
          <strong>Licencia</strong> {person.license}
        </span>
      )}
    </div>
  );
}

function VehicleOption({
  vehicle,
  selected,
  onSelect,
}: {
  vehicle: CarrierVehicleDetails;
  selected: boolean;
  onSelect: (vehicleId: string | null) => void;
}) {
  const description = [formatVehicleType(vehicle.vehicle_type), vehicle.model, formatCapacity(vehicle.capacity_kg)]
    .filter(Boolean)
    .join(' · ');
  const crew = [vehicle.driver, vehicle.helper].filter(Boolean);

  return (
    <label className={`vehicle-option${selected ? ' selected' : ''}`}>
      <input
        className="vehicle-check"
        type="checkbox"
        value={vehicle.id}
        checked={selected}
        onChange={event => onSelect(event.target.checked ? vehicle.id : null)}
      />
      <span className="vehicle-option-content">
        <span className="vehicle-option-header">
          <span className="vehicle-option-plate">{vehicle.plate}</span>
          <span className="vehicle-option-type">{formatVehicleType(vehicle.vehicle_type)}</span>
        </span>
        <span className="vehicle-option-meta">{description}</span>
        <span className="vehicle-crew">
          {vehicle.driver && <CrewPerson label="Conductor" person={vehicle.driver} />}
          {vehicle.helper && <CrewPerson label="Ayudante" person={vehicle.helper} />}
          {crew.length === 0 && <p className="vehicle-crew-empty">Sin conductor ni ayudante registrados.</p>}
        </span>
      </span>
    </label>
  );
}

export default function VehicleModal({
  open,
  transporterName,
  state,
  vehicles,
  selectedId,
  onSelect,
  onClose,
}: VehicleModalProps) {
  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      className={`modal-overlay vehicle-modal-overlay${open ? ' active' : ''}`}
      id="vehicleModalOverlay"
      onClick={handleBackdrop}
    >
      <div className="modal vehicle-modal" role="dialog" aria-modal="true" aria-labelledby="vehicleModalTitle">
        <div className="vehicle-modal-header">
          <div className="vehicle-modal-heading">
            <span className="vehicle-modal-eyebrow">Vehículos registrados</span>
            <h3 id="vehicleModalTitle">Vehículos del transportador</h3>
            <p className="vehicle-modal-subtitle" id="vehicleModalTransporter">
              {transporterName || '—'}
            </p>
          </div>
          <button className="vehicle-modal-close" id="vehicleModalClose" type="button" aria-label="Cerrar" onClick={onClose}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="vehicle-modal-list" id="vehicleModalList">
          {(state === 'idle' || state === 'loading') && (
            <p className="vehicle-modal-message">Cargando vehículos...</p>
          )}
          {state === 'empty' && (
            <p className="vehicle-modal-message">El transportador no tiene vehículos registrados.</p>
          )}
          {state === 'error' && (
            <p className="vehicle-modal-message">No se pudieron cargar los vehículos de este transportador.</p>
          )}
          {state === 'ready' && (
            <div className="vehicle-list">
              {vehicles.map(vehicle => (
                <VehicleOption
                  key={vehicle.id}
                  vehicle={vehicle}
                  selected={selectedId === vehicle.id}
                  onSelect={onSelect}
                />
              ))}
            </div>
          )}
        </div>
        <div className="vehicle-modal-footer">
          <button className="modal-btn cancel" id="vehicleModalDone" type="button" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
