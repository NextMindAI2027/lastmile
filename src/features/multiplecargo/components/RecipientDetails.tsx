import { useState } from 'react';
import { createPortal } from 'react-dom';
import { getSession, getVisibleShipments, type VisibleShipment } from '../../../services/auth';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import FloatingField from '../../../shared/components/FloatingField';

export type RecipientDraft = {
  name: string;
  email: string;
  phone: string;
  department: string;
  city: string;
  address: string;
  distance: string;
};

export const EMPTY_RECIPIENT: RecipientDraft = {
  name: '',
  email: '',
  phone: '',
  department: 'Cundinamarca',
  city: 'Bogotá',
  address: '',
  distance: '',
};

type RecipientDetailsProps = {
  recipient: RecipientDraft;
  onRecipientChange: (key: keyof RecipientDraft, value: string) => void;
  fieldClass: (key: string, base?: string) => string;
  onValidateAddress: () => void;
  onAddressEdited: () => void;
  onApplyPreviousShipment: (shipment: VisibleShipment) => void;
  onAddressBlur?: () => void;
  addressInputId?: string;
};

function formatPreviousDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export default function RecipientDetails({
  recipient,
  onRecipientChange,
  fieldClass,
  onValidateAddress,
  onAddressEdited,
  onApplyPreviousShipment,
  onAddressBlur,
  addressInputId,
}: RecipientDetailsProps) {
  const [previousOpen, setPreviousOpen] = useState(false);
  const [previousShipments, setPreviousShipments] = useState<VisibleShipment[]>([]);
  const [previousLoading, setPreviousLoading] = useState(false);
  const [previousError, setPreviousError] = useState('');

  const openPreviousShipments = async () => {
    setPreviousOpen(true);
    setPreviousLoading(true);
    setPreviousError('');
    const session = getSession();
    if (!session) {
      setPreviousError('Tu sesión expiró. Inicia sesión nuevamente.');
      setPreviousLoading(false);
      return;
    }
    try {
      const rows = await getVisibleShipments(session, 'ENTREGADO');
      setPreviousShipments(
        rows.filter(row => row.status === 'ENTREGADO' && row.sender_id === session.user.id),
      );
    } catch (cause) {
      setPreviousError(
        cause instanceof Error ? cause.message : 'No fue posible cargar los envíos anteriores.',
      );
    } finally {
      setPreviousLoading(false);
    }
  };

  const applyPreviousShipment = (shipment: VisibleShipment) => {
    onApplyPreviousShipment(shipment);
    setPreviousOpen(false);
  };

  return (
    <>
      <div className="shipping-route-recipient-step">
        <div className="shipping-route-step-actions">
          <button type="button" className="shipping-route-secondary" onClick={() => void openPreviousShipments()}>
            ENVÍOS ANTERIORES
          </button>
        </div>
        <div className="shipping-route-grid">
          <div className="shipping-route-row shipping-route-row-four">
            <FloatingField htmlFor="multipleCargoRecipientName" label="Nombre del destinatario" hasValue={Boolean(recipient.name)} className="shipping-route-field">
              <input id="multipleCargoRecipientName" className={fieldClass('recipientName')} value={recipient.name} onChange={event => onRecipientChange('name', event.target.value)} placeholder="Nombre completo" />
            </FloatingField>
            <FloatingField htmlFor="multipleCargoRecipientEmail" label="Correo" hasValue={Boolean(recipient.email)} className="shipping-route-field">
              <input id="multipleCargoRecipientEmail" className={fieldClass('recipientEmail')} type="email" value={recipient.email} onChange={event => onRecipientChange('email', event.target.value)} placeholder="destinatario@correo.com" />
            </FloatingField>
            <FloatingField htmlFor="multipleCargoRecipientPhone" label="Teléfono" hasValue={Boolean(recipient.phone)} className="shipping-route-field">
              <input id="multipleCargoRecipientPhone" className={fieldClass('recipientPhone')} type="tel" inputMode="numeric" maxLength={10} value={recipient.phone} onChange={event => onRecipientChange('phone', event.target.value)} placeholder="3001234567" />
            </FloatingField>
            <FloatingField htmlFor="multipleCargoRecipientDistance" label="Distancia (km)" hasValue={Boolean(recipient.distance)} className="shipping-route-field">
              <input id="multipleCargoRecipientDistance" className={fieldClass('recipientDistance')} type="number" min="0" step="0.1" value={recipient.distance} onChange={event => onRecipientChange('distance', event.target.value)} />
            </FloatingField>
          </div>
          <div className="shipping-route-section-separator" role="separator" aria-label="Dirección de entrega">
            Dirección de entrega
          </div>
          <div className="shipping-route-sender-address-row">
            <div className="shipping-route-field">
              <span>Departamento</span>
              <span className="shipping-route-static-value">{recipient.department || '—'}</span>
            </div>
            <div className="shipping-route-field">
              <span>Ciudad</span>
              <span className="shipping-route-static-value">{recipient.city || '—'}</span>
            </div>
            <FloatingField htmlFor={addressInputId || 'multipleCargoRecipientAddress'} label="Dirección de entrega" hasValue={Boolean(recipient.address)} className="shipping-route-field">
              <AddressAbbreviationInput
                id={addressInputId}
                className={fieldClass('recipientAddress')}
                value={recipient.address}
                onChange={event => {
                  onRecipientChange('address', event.target.value);
                  onAddressEdited();
                }}
                onBlur={event => {
                  const next = event.relatedTarget as HTMLElement | null;
                  if (next?.classList.contains('shipping-route-validate')) return;
                  onAddressBlur?.();
                }}
                placeholder="Carrera 45 # 10-20"
              />
            </FloatingField>
            <button type="button" className="shipping-route-validate" onClick={onValidateAddress}>
              Validar Estándar
            </button>
          </div>
        </div>
      </div>

      {previousOpen && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setPreviousOpen(false);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-previous-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="previousShipmentsTitle"
          >
            <div className="shipping-route-previous-header">
              <h2 id="previousShipmentsTitle">Envíos anteriores</h2>
              <button type="button" className="shipping-route-modal-close" onClick={() => setPreviousOpen(false)} aria-label="Cerrar">
                ×
              </button>
            </div>
            <div className="shipping-route-previous-body">
              {previousLoading && <p className="shipping-route-empty">Cargando envíos anteriores…</p>}
              {!previousLoading && previousError && <p className="shipping-route-error">{previousError}</p>}
              {!previousLoading && !previousError && previousShipments.length === 0 && (
                <p className="shipping-route-empty">No tienes envíos entregados anteriores.</p>
              )}
              {!previousLoading && !previousError && previousShipments.length > 0 && (
                <ul className="shipping-route-previous-list">
                  {previousShipments.map(shipment => (
                    <li key={shipment.id}>
                      <button type="button" onClick={() => applyPreviousShipment(shipment)}>
                        <div className="shipping-route-previous-top">
                          <strong>{shipment.code}</strong>
                          <span>{formatPreviousDate(shipment.created_at)}</span>
                        </div>
                        <div className="shipping-route-previous-route">
                          {shipment.origin} → {shipment.destination}
                        </div>
                        <div className="shipping-route-previous-meta">
                          Destinatario: {shipment.recipient_name}
                          {shipment.recipient_email ? ` · ${shipment.recipient_email}` : ''}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
