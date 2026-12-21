import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type {
  CarrierVehicleCrewMember,
  CarrierVehicleInput,
  CarrierVehicleType,
} from '../../../services/auth';
import { PHONE_VALIDATION_MESSAGE, isValidPhone, sanitizePhoneInput } from '../../../utils/phone';
import FloatingField from '../../../shared/components/FloatingField';
import './registro-vehiculos.css';

interface RegistroVehiculosTransportadorProps {
  vehicles: CarrierVehicleInput[];
  onChange: (vehicles: CarrierVehicleInput[]) => void;
  mode?: 'registration' | 'management';
}

interface VehicleDraft {
  type: CarrierVehicleType | '';
  plate: string;
  capacity: string;
  model: string;
}

interface CrewDraft {
  name: string;
  document: string;
  phone: string;
  license: string;
}

interface CrewModalState {
  kind: 'driver' | 'helper';
  vehicleIndex: number;
}

const VEHICLE_TYPE_LABELS: Record<CarrierVehicleType, string> = {
  camioneta: 'Camioneta',
  camion: 'Camión',
  tractomula: 'Tractomula',
  furgon: 'Furgón',
  moto: 'Moto',
  van: 'Van',
  otro: 'Otro',
};

const VEHICLE_TYPE_OPTIONS = Object.entries(VEHICLE_TYPE_LABELS) as Array<
  [CarrierVehicleType, string]
>;

const EMPTY_VEHICLE: VehicleDraft = {
  type: '',
  plate: '',
  capacity: '',
  model: '',
};

const EMPTY_CREW: CrewDraft = {
  name: '',
  document: '',
  phone: '',
  license: '',
};

function formatPlate(value: string): string {
  const compact = value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return compact.length > 3 ? `${compact.slice(0, 3)}-${compact.slice(3)}` : compact;
}

function isValidPlateForType(plate: string, type: CarrierVehicleType | ''): boolean {
  const compact = plate.replace(/[^A-Z0-9]/g, '');
  if (type === 'moto') return /^[A-Z]{3}[0-9]{2}[A-Z]?$/.test(compact);
  if (type) return /^[A-Z]{3}[0-9]{3}$/.test(compact);
  return false;
}

function plateHint(type: CarrierVehicleType | ''): string {
  return type === 'moto'
    ? 'Motos: ABC-12D (formato actual) o ABC-12 (series anteriores).'
    : 'Automotores: ABC-123, con tres letras y tres números.';
}

function VehicleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1" y="3" width="15" height="13" rx="1.5" />
      <path d="M16 8h4l3 3v5h-7" />
      <circle cx="5.5" cy="18.5" r="2.5" />
      <circle cx="18.5" cy="18.5" r="2.5" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" />
    </svg>
  );
}

function DriverIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function HelperIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

interface ModalProps {
  title: string;
  accent: 'cyan' | 'violet';
  icon: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

function Modal({ title, accent, icon, onClose, children }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeRef.current();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return createPortal(
    <div
      className="rv-modal-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`rv-modal rv-modal-${accent}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="rv-modal-header">
          <div className="rv-modal-heading">
            <span className="rv-modal-icon">{icon}</span>
            <h3 id={titleId}>{title}</h3>
          </div>
          <button type="button" className="rv-icon-button" onClick={onClose} aria-label="Cerrar">
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function crewSummary(crew: CarrierVehicleCrewMember | null | undefined): string {
  if (!crew) return '';
  return crew.license ? `${crew.name} · Lic. ${crew.license}` : crew.name;
}

export default function RegistroVehiculosTransportador({
  vehicles,
  onChange,
  mode = 'registration',
}: RegistroVehiculosTransportadorProps) {
  const managementMode = mode === 'management';
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState<VehicleDraft>(EMPTY_VEHICLE);
  const [vehicleError, setVehicleError] = useState('');
  const [crewModal, setCrewModal] = useState<CrewModalState | null>(null);
  const [crewDraft, setCrewDraft] = useState<CrewDraft>(EMPTY_CREW);
  const [crewError, setCrewError] = useState('');

  const openNewVehicle = () => {
    setEditingIndex(null);
    setVehicleDraft(EMPTY_VEHICLE);
    setVehicleError('');
    setVehicleModalOpen(true);
  };

  const openEditVehicle = (index: number) => {
    const vehicle = vehicles[index];
    if (!vehicle) return;
    setEditingIndex(index);
    setVehicleDraft({
      type: vehicle.vehicle_type,
      plate: vehicle.plate,
      capacity: String(vehicle.capacity_kg),
      model: vehicle.model,
    });
    setVehicleError('');
    setVehicleModalOpen(true);
  };

  const closeVehicleModal = () => {
    setVehicleModalOpen(false);
    setVehicleError('');
  };

  const saveVehicle = () => {
    if (!vehicleDraft.type) {
      setVehicleError('Selecciona el tipo de vehículo.');
      return;
    }
    const plate = formatPlate(vehicleDraft.plate);
    if (!isValidPlateForType(plate, vehicleDraft.type)) {
      setVehicleError(
        vehicleDraft.type === 'moto'
          ? 'Ingresa una placa de moto válida: ABC-12D o ABC-12.'
          : 'Ingresa una placa de automotor válida: ABC-123.',
      );
      return;
    }
    if (vehicles.some((vehicle, index) => vehicle.plate === plate && index !== editingIndex)) {
      setVehicleError(`Ya existe un vehículo con la placa ${plate}.`);
      return;
    }
    const capacity = Number(vehicleDraft.capacity);
    if (!Number.isFinite(capacity) || capacity <= 0 || capacity > 100000) {
      setVehicleError('Ingresa una capacidad mayor que 0 y menor o igual a 100000 kg.');
      return;
    }
    const model = vehicleDraft.model.trim();
    if (!model) {
      setVehicleError('Ingresa el modelo del vehículo.');
      return;
    }

    if (editingIndex === null) {
      onChange([
        ...vehicles,
        {
          vehicle_type: vehicleDraft.type,
          plate,
          capacity_kg: capacity,
          model,
          driver: null,
          helper: null,
        },
      ]);
    } else {
      const current = vehicles[editingIndex];
      if (!current) return;
      onChange(
        vehicles.map((vehicle, index) =>
          index === editingIndex
            ? {
                ...vehicle,
                vehicle_type: vehicleDraft.type as CarrierVehicleType,
                plate,
                capacity_kg: capacity,
                model,
              }
            : vehicle,
        ),
      );
    }
    closeVehicleModal();
  };

  const removeVehicle = (index: number) => {
    const vehicle = vehicles[index];
    if (!vehicle) return;
    if (!window.confirm(`¿Eliminar el vehículo con placa ${vehicle.plate}?`)) return;
    onChange(vehicles.filter((_, vehicleIndex) => vehicleIndex !== index));
  };

  const openCrewModal = (kind: 'driver' | 'helper', vehicleIndex: number) => {
    const vehicle = vehicles[vehicleIndex];
    if (!vehicle) return;
    const member = kind === 'driver' ? vehicle.driver : vehicle.helper;
    setCrewModal({ kind, vehicleIndex });
    setCrewDraft({
      name: member?.name ?? '',
      document: member?.document ?? '',
      phone: sanitizePhoneInput(member?.phone ?? ''),
      license: member?.license ?? '',
    });
    setCrewError('');
  };

  const closeCrewModal = () => {
    setCrewModal(null);
    setCrewError('');
  };

  const saveCrew = () => {
    if (!crewModal) return;
    const name = crewDraft.name.trim();
    const document = crewDraft.document.trim();
    const phone = crewDraft.phone.trim();
    const license = crewDraft.license.trim();
    if (!name || !document || !phone) {
      setCrewError('Completa nombre, documento y teléfono.');
      return;
    }
    if (!isValidPhone(phone)) {
      setCrewError(PHONE_VALIDATION_MESSAGE);
      return;
    }
    if (crewModal.kind === 'driver' && !license) {
      setCrewError('La licencia del conductor es obligatoria.');
      return;
    }

    const vehicle = vehicles[crewModal.vehicleIndex];
    if (!vehicle) {
      closeCrewModal();
      return;
    }
    const member: CarrierVehicleCrewMember = {
      name,
      document,
      phone,
      license: license || null,
    };
    onChange(
      vehicles.map((item, index) => {
        if (index !== crewModal.vehicleIndex) return item;
        return crewModal.kind === 'driver'
          ? { ...item, driver: member }
          : { ...item, helper: member };
      }),
    );
    closeCrewModal();
  };

  const activeCrewVehicle = crewModal ? vehicles[crewModal.vehicleIndex] : null;
  const activeCrewMember = crewModal?.kind === 'driver' ? activeCrewVehicle?.driver : activeCrewVehicle?.helper;
  const crewKindLabel = crewModal?.kind === 'driver' ? 'Conductor' : 'Ayudante';

  return (
    <>
      <section className="rv-panel" aria-labelledby="rv-panel-title">
        <header className="rv-panel-header">
          <span className="rv-panel-icon">
            <VehicleIcon />
          </span>
          <div className="rv-panel-copy">
            <div className="rv-panel-title-row">
              <h2 id="rv-panel-title">Vehículos del transportista</h2>
              <span className="rv-count">{vehicles.length}</span>
            </div>
            <p>
              {managementMode
                ? 'Administra los vehículos asociados a tu cuenta de transportador.'
                : 'Registra los vehículos que usarás para transportar las cargas.'}
            </p>
          </div>
        </header>

        {vehicles.length === 0 ? (
          <div className="rv-empty">
            <span className="rv-empty-icon"><VehicleIcon /></span>
            <strong>Aún no has registrado vehículos</strong>
            <span>
              {managementMode
                ? 'Puedes agregar tu primer vehículo ahora.'
                : 'Necesitas al menos uno para crear la cuenta de transportista.'}
            </span>
          </div>
        ) : (
          <div className="rv-list">
            {vehicles.map((vehicle, index) => (
              <article className="rv-card" key={`${vehicle.plate}-${index}`}>
                <div className="rv-card-top">
                  <span className="rv-plate">{vehicle.plate}</span>
                  <div className="rv-card-actions">
                    <button
                      type="button"
                      className="rv-icon-button"
                      onClick={() => openEditVehicle(index)}
                      aria-label={`Editar vehículo ${vehicle.plate}`}
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className="rv-icon-button rv-icon-danger"
                      onClick={() => removeVehicle(index)}
                      aria-label={`Eliminar vehículo ${vehicle.plate}`}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
                <div className="rv-meta">
                  <span>{VEHICLE_TYPE_LABELS[vehicle.vehicle_type]}</span>
                  <span>{vehicle.capacity_kg.toLocaleString('es-CO')} kg</span>
                  <span>Modelo {vehicle.model}</span>
                </div>
                <div className="rv-crew">
                  <button
                    type="button"
                    className={`rv-crew-button${vehicle.driver ? ' is-assigned' : ''}`}
                    onClick={() => openCrewModal('driver', index)}
                  >
                    <span className="rv-crew-icon rv-crew-driver"><DriverIcon /></span>
                    <span className="rv-crew-copy">
                      <span className="rv-crew-label">Conductor</span>
                      <span className="rv-crew-value">
                        {crewSummary(vehicle.driver) || 'Asignar conductor'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`rv-crew-button${vehicle.helper ? ' is-assigned' : ''}`}
                    onClick={() => openCrewModal('helper', index)}
                  >
                    <span className="rv-crew-icon rv-crew-helper"><HelperIcon /></span>
                    <span className="rv-crew-copy">
                      <span className="rv-crew-label">Ayudante</span>
                      <span className="rv-crew-value">
                        {crewSummary(vehicle.helper) || 'Asignar ayudante'}
                      </span>
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <button type="button" className="rv-add-button" onClick={openNewVehicle}>
          <PlusIcon />
          {managementMode ? 'Agregar vehículo' : 'Registrar vehículo'}
        </button>
        {!managementMode && (
          <p className="rv-required-hint">
            Obligatorio al menos un vehículo. El conductor y el ayudante son opcionales.
          </p>
        )}
      </section>

      {vehicleModalOpen && (
        <Modal
          title={editingIndex === null ? 'Registrar vehículo' : 'Editar vehículo'}
          accent="cyan"
          icon={<VehicleIcon />}
          onClose={closeVehicleModal}
        >
          <form
            className="rv-modal-form"
            onSubmit={event => {
              event.preventDefault();
              event.stopPropagation();
              saveVehicle();
            }}
          >
            <div className="rv-modal-body">
              <div className="rv-field-grid">
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-vehicle-type"
                  label={<>Tipo <b>*</b></>}
                  alwaysFloat
                >
                  <select
                    id="rv-vehicle-type"
                    value={vehicleDraft.type}
                    onChange={event =>
                      setVehicleDraft(draft => ({
                        ...draft,
                        type: event.target.value as CarrierVehicleType | '',
                      }))
                    }
                    autoFocus
                    required
                  >
                    <option value="">Selecciona un tipo</option>
                    {VEHICLE_TYPE_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-vehicle-plate"
                  label={<>Placa <b>*</b></>}
                  hasValue={vehicleDraft.plate.length > 0}
                >
                  <input
                    id="rv-vehicle-plate"
                    type="text"
                    value={vehicleDraft.plate}
                    onChange={event =>
                      setVehicleDraft(draft => ({ ...draft, plate: formatPlate(event.target.value) }))
                    }
                    placeholder={vehicleDraft.type === 'moto' ? 'ABC-12D' : 'ABC-123'}
                    maxLength={7}
                    autoCapitalize="characters"
                    spellCheck={false}
                    required
                  />
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-vehicle-capacity"
                  label={<>Capacidad (kg) <b>*</b></>}
                  hasValue={vehicleDraft.capacity.length > 0}
                >
                  <input
                    id="rv-vehicle-capacity"
                    type="number"
                    value={vehicleDraft.capacity}
                    onChange={event =>
                      setVehicleDraft(draft => ({ ...draft, capacity: event.target.value }))
                    }
                    placeholder="1500"
                    min={1}
                    max={100000}
                    step={1}
                    required
                  />
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-vehicle-model"
                  label={<>Modelo <b>*</b></>}
                  hasValue={vehicleDraft.model.length > 0}
                >
                  <input
                    id="rv-vehicle-model"
                    type="text"
                    value={vehicleDraft.model}
                    onChange={event =>
                      setVehicleDraft(draft => ({ ...draft, model: event.target.value }))
                    }
                    placeholder="2024"
                    maxLength={80}
                    required
                  />
                </FloatingField>
              </div>
              {vehicleError && <p className="rv-form-error" role="alert">{vehicleError}</p>}
              <p className="rv-form-hint">{plateHint(vehicleDraft.type)}</p>
            </div>
            <div className="rv-modal-footer">
              <button type="button" className="rv-secondary-button" onClick={closeVehicleModal}>
                Cancelar
              </button>
              <button type="submit" className="rv-primary-button">
                {editingIndex === null ? 'Agregar vehículo' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {crewModal && activeCrewVehicle && (
        <Modal
          title={`${activeCrewMember ? 'Editar' : 'Asignar'} ${crewKindLabel.toLowerCase()}`}
          accent={crewModal.kind === 'driver' ? 'cyan' : 'violet'}
          icon={crewModal.kind === 'driver' ? <DriverIcon /> : <HelperIcon />}
          onClose={closeCrewModal}
        >
          <form
            className="rv-modal-form"
            onSubmit={event => {
              event.preventDefault();
              event.stopPropagation();
              saveCrew();
            }}
          >
            <div className="rv-modal-body">
              <div className="rv-vehicle-chip">
                <span>Vehículo</span>
                <strong>{activeCrewVehicle.plate}</strong>
              </div>
              <div className="rv-field-stack">
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-crew-name"
                  label={<>Nombre <b>*</b></>}
                  hasValue={crewDraft.name.length > 0}
                >
                  <input
                    id="rv-crew-name"
                    type="text"
                    value={crewDraft.name}
                    onChange={event =>
                      setCrewDraft(draft => ({ ...draft, name: event.target.value }))
                    }
                    placeholder="Nombre completo"
                    maxLength={180}
                    autoFocus
                    required
                  />
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-crew-document"
                  label={<>Documento <b>*</b></>}
                  hasValue={crewDraft.document.length > 0}
                >
                  <input
                    id="rv-crew-document"
                    type="text"
                    value={crewDraft.document}
                    onChange={event =>
                      setCrewDraft(draft => ({ ...draft, document: event.target.value }))
                    }
                    placeholder="Número de documento"
                    maxLength={40}
                    required
                  />
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-crew-phone"
                  label={<>Teléfono <b>*</b></>}
                  hasValue={crewDraft.phone.length > 0}
                >
                  <input
                    id="rv-crew-phone"
                    type="tel"
                    inputMode="numeric"
                    value={crewDraft.phone}
                    onChange={event =>
                      setCrewDraft(draft => ({ ...draft, phone: sanitizePhoneInput(event.target.value) }))
                    }
                    placeholder="3001234567"
                    maxLength={10}
                    required
                  />
                </FloatingField>
                <FloatingField
                  className="rv-field"
                  htmlFor="rv-crew-license"
                  label={<>Licencia {crewModal.kind === 'driver' ? <b>*</b> : <em>(opcional)</em>}</>}
                  hasValue={crewDraft.license.length > 0}
                >
                  <input
                    id="rv-crew-license"
                    type="text"
                    value={crewDraft.license}
                    onChange={event =>
                      setCrewDraft(draft => ({ ...draft, license: event.target.value }))
                    }
                    placeholder={crewModal.kind === 'driver' ? 'Número de licencia' : 'Si aplica'}
                    maxLength={40}
                    required={crewModal.kind === 'driver'}
                  />
                </FloatingField>
              </div>
              {crewError && <p className="rv-form-error" role="alert">{crewError}</p>}
            </div>
            <div className="rv-modal-footer">
              <button type="button" className="rv-secondary-button" onClick={closeCrewModal}>
                Cancelar
              </button>
              <button type="submit" className="rv-primary-button">
                Guardar {crewKindLabel.toLowerCase()}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
