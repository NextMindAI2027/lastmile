import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import AddressModal from '../../address/components/AddressModal';
import {
  formatStoredAddressValue,
  hasCompleteAddress,
  parseAddressValue,
  type AddressValue,
} from '../../address/models/address.model';
import {
  RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE,
  RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION,
  RecipientOutsideTrustCircleError,
  closeShipment,
  createShipment,
  getMyProfile,
  getSession,
  getVisibleShipments,
  lookupRecipient,
  type AuthSession,
  type ShipmentAddressInput,
  type ShipmentCreatePayload,
  type UserProfile,
  type VisibleShipment,
} from '../../../services/auth';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import './reverselogistics.css';

type DestinationMode = 'self' | 'registered' | 'unregistered';
type AddressTarget = 'pickup' | 'destination';
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

const STATUS_LABELS: Record<string, string> = {
  EN_PUJA: 'En puja',
  PENDIENTE_RECOGIDA: 'Pendiente recogida',
  EN_TRANSITO: 'En tránsito',
  ENTREGADO: 'Entregado',
  CERRADO: 'Cerrado',
  CANCELADA: 'Cancelada',
  INCIDENTE: 'Incidente',
  NO_ENTREGADO: 'No entregado',
  DEVOLUCION: 'Devolución',
  DEVOLUCION_EN_TRANSITO: 'Devolución en tránsito',
  DEVOLUCION_RECIBIDA: 'Devolución recibida',
  VENCIDO: 'Vencido',
};

function toApiAddress(value: AddressValue): ShipmentAddressInput {
  return {
    country_code: 'CO',
    department: value.departamento,
    city: value.ciudad,
    address_line: value.direccion,
  };
}

function formatMoney(value: string | number | null | undefined): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return `$ ${amount.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

export default function ReverseLogisticsPage() {
  const navigate = useNavigate();
  const [session] = useState<AuthSession | null>(() => getSession());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [requests, setRequests] = useState<VisibleShipment[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [trustCircleOpen, setTrustCircleOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<ShipmentCreatePayload | null>(null);

  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupAddressData, setPickupAddressData] = useState<AddressValue | null>(null);
  const [pickupContact, setPickupContact] = useState('');
  const [pickupPhone, setPickupPhone] = useState('');
  const [addressTarget, setAddressTarget] = useState<AddressTarget | null>(null);

  const [destinationMode, setDestinationMode] = useState<DestinationMode>('self');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientRegistered, setRecipientRegistered] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [destinationName, setDestinationName] = useState('');
  const [destinationPhone, setDestinationPhone] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationAddressData, setDestinationAddressData] = useState<AddressValue | null>(null);

  const [description, setDescription] = useState('');
  const [cargoNature, setCargoNature] = useState<'Paquetería' | 'Carga Pesada'>('Paquetería');
  const [weight, setWeight] = useState('');
  const [length, setLength] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [declaredValue, setDeclaredValue] = useState('');
  const [deliveryAt, setDeliveryAt] = useState('');
  const [paymentTiming, setPaymentTiming] = useState<'contra_entrega' | 'pago_recogida'>('contra_entrega');
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [paymentProvider, setPaymentProvider] = useState<'nequi' | 'daviplata' | 'otros'>('nequi');
  const [observation, setObservation] = useState('');

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(current => (current?.message === message ? null : current)), 4500);
  }, []);

  const loadRequests = useCallback(async () => {
    if (!session) return;
    setRequestsLoading(true);
    try {
      const rows = await getVisibleShipments(session);
      setRequests(
        (Array.isArray(rows) ? rows : []).filter(
          row =>
            row.service_type === 'LOGISTICA_INVERSA' &&
            String(row.sender_id) === String(session.user.id),
        ),
      );
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'No fue posible cargar las solicitudes de logística inversa',
        'error',
      );
    } finally {
      setRequestsLoading(false);
    }
  }, [session, showToast]);

  useEffect(() => {
    if (!session) return;
    void loadRequests();
  }, [loadRequests, session]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    getMyProfile(session)
      .then(data => {
        if (!active) return;
        setProfile(data);
        setPickupContact(data.name || '');
        setPickupPhone(data.phone || '');
        setDestinationName(data.name || '');
        setDestinationPhone(data.phone || '');
        const parsed = parseAddressValue(data.address || '');
        if (parsed) {
          setPickupAddress(formatStoredAddressValue(parsed));
          setPickupAddressData(parsed);
          setDestinationAddress(formatStoredAddressValue(parsed));
          setDestinationAddressData(parsed);
        } else {
          setDestinationAddress(data.address || '');
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session]);

  const destinationSummary = useMemo(() => {
    if (destinationMode === 'self') return 'El paquete se entregará a tu propio perfil de receptor.';
    if (destinationMode === 'registered') return 'El paquete se entregará a otro receptor registrado.';
    return 'El transportista entregará el paquete a un destinatario no registrado con firma y documento.';
  }, [destinationMode]);

  const selectDestinationMode = (mode: DestinationMode) => {
    setDestinationMode(mode);
    setLookupError('');
    setRecipientRegistered(false);
    if (mode === 'self') {
      setDestinationName(profile?.name || '');
      setDestinationPhone(profile?.phone || '');
      const parsed = parseAddressValue(profile?.address || '');
      if (parsed) {
        setDestinationAddress(formatStoredAddressValue(parsed));
        setDestinationAddressData(parsed);
      }
    } else if (mode === 'registered') {
      setDestinationName('');
      setDestinationPhone('');
      setDestinationAddress('');
      setDestinationAddressData(null);
    } else {
      setDestinationName('');
      setDestinationPhone('');
      setDestinationAddress('');
      setDestinationAddressData(null);
    }
  };

  const handleLookupRecipient = async () => {
    if (!session) return;
    const email = recipientEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLookupError('Ingresa un correo electrónico válido.');
      setRecipientRegistered(false);
      return;
    }
    setLookupError('');
    try {
      const result = await lookupRecipient(session, email);
      if (!result.registered) {
        setRecipientRegistered(false);
        setLookupError('El correo no corresponde a un receptor registrado. Usa la opción de destinatario no registrado.');
        return;
      }
      setRecipientRegistered(true);
      setDestinationName(result.name || '');
      setDestinationPhone(result.phone || '');
      const parsed = parseAddressValue(result.address || '');
      if (parsed) {
        setDestinationAddress(formatStoredAddressValue(parsed));
        setDestinationAddressData(parsed);
      } else {
        setDestinationAddress(result.address || '');
        setDestinationAddressData(null);
      }
    } catch (cause) {
      setRecipientRegistered(false);
      setLookupError(cause instanceof Error ? cause.message : 'No fue posible validar el destinatario.');
    }
  };

  const validateForm = (): string => {
    if (!description.trim()) return 'Ingresa la descripción del paquete.';
    const weightValue = Number(weight);
    if (!Number.isFinite(weightValue) || weightValue <= 0) return 'Ingresa un peso válido mayor a cero.';
    if (!hasCompleteAddress(pickupAddressData) || !pickupAddress.trim()) {
      return 'Selecciona una dirección de recogida válida con ciudad y departamento.';
    }
    if (!pickupContact.trim()) return 'Ingresa el nombre de contacto para la recogida.';
    if (!hasCompleteAddress(destinationAddressData) || !destinationAddress.trim()) {
      return 'Selecciona una dirección de entrega válida con ciudad y departamento.';
    }
    if (!destinationName.trim()) return 'Ingresa el nombre del destinatario.';
    if (destinationMode === 'registered' && !recipientRegistered) {
      return 'Valida el correo de otro receptor registrado antes de continuar.';
    }
    if (paymentMethod === 'transferencia' && !paymentProvider) {
      return 'Selecciona la plataforma de transferencia.';
    }
    return '';
  };

  const submitRequest = async (payload: ShipmentCreatePayload) => {
    if (!session) {
      setError('La sesión no está disponible. Inicia sesión nuevamente.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await createShipment(session, payload);
      playLienzoSound();
      showToast(`Solicitud de logística inversa #${created.code} creada.`, 'success');
      setDescription('');
      setWeight('');
      setLength('');
      setWidth('');
      setHeight('');
      setDeclaredValue('');
      setDeliveryAt('');
      setObservation('');
      setRecipientEmail('');
      setRecipientRegistered(false);
      if (destinationMode !== 'self') {
        setDestinationName('');
        setDestinationPhone('');
        setDestinationAddress('');
        setDestinationAddressData(null);
      }
      await loadRequests();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (cause) {
      if (cause instanceof RecipientOutsideTrustCircleError) {
        setPendingPayload(payload);
        setTrustCircleOpen(true);
        return;
      }
      setError(cause instanceof Error ? cause.message : 'No fue posible crear la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!pickupAddressData || !destinationAddressData || !profile) {
      setError('Completa las direcciones de recogida y entrega.');
      return;
    }
    const parsedDelivery = deliveryAt ? new Date(deliveryAt) : null;
    if (parsedDelivery && Number.isNaN(parsedDelivery.getTime())) {
      setError('La fecha y hora de entrega no es válida.');
      return;
    }
    const payload: ShipmentCreatePayload = {
      service_type: 'LOGISTICA_INVERSA',
      description: description.trim(),
      cargo_nature: cargoNature,
      weight_kg: Number(weight),
      dimension_length_cm: length.trim() ? Number(length) : null,
      dimension_width_cm: width.trim() ? Number(width) : null,
      dimension_height_cm: height.trim() ? Number(height) : null,
      declared_value: declaredValue.trim() ? Number(declaredValue) : null,
      declared_value_currency: 'COP',
      origin_address: pickupAddress.trim(),
      origin_address_data: toApiAddress(pickupAddressData),
      origin_contact: pickupContact.trim(),
      origin_phone: pickupPhone.trim(),
      destination_address: destinationAddress.trim(),
      destination_address_data: toApiAddress(destinationAddressData),
      destination_contact: destinationName.trim(),
      destination_phone: destinationPhone.trim(),
      destination_email:
        destinationMode === 'unregistered'
          ? ''
          : destinationMode === 'self'
            ? profile.email
            : recipientEmail.trim().toLowerCase(),
      delivery_datetime: parsedDelivery ? parsedDelivery.toISOString() : undefined,
      delivery_date: parsedDelivery ? parsedDelivery.toISOString().slice(0, 10) : undefined,
      payment_timing: paymentTiming,
      payment_method: paymentMethod,
      payment_provider: paymentMethod === 'transferencia' ? paymentProvider : null,
      payment_observation: observation.trim(),
    };
    await submitRequest(payload);
  };

  const confirmOutsideTrustCircle = async () => {
    const payload = pendingPayload;
    setTrustCircleOpen(false);
    setPendingPayload(null);
    if (!payload) return;
    await submitRequest({ ...payload, confirm_outside_trust_circle: true });
  };

  const openBids = (shipment: VisibleShipment) => {
    navigate('/app/pujas', {
      state: {
        shipment: {
          shipmentId: shipment.id,
          code: shipment.code,
          status: shipment.status,
          origin: shipment.origin,
          destination: shipment.destination,
          weight: shipment.weight_kg != null ? String(shipment.weight_kg) : undefined,
          description: shipment.description,
          declaredValue:
            shipment.declared_value != null
              ? `${shipment.declared_value_currency || 'COP'} ${Number(shipment.declared_value).toLocaleString('es-CO')}`
              : undefined,
          currency: shipment.declared_value_currency || 'COP',
          deliveryAt: shipment.suggested_delivery_at || null,
          senderName: shipment.sender_name,
          senderEmail: shipment.sender_email,
          recipientName: shipment.recipient_name,
          recipientEmail: shipment.recipient_email,
          preferredCarrierId: shipment.preferred_carrier_id || null,
        },
      },
    });
  };

  const openTimeline = (shipment: VisibleShipment) => {
    window.dispatchEvent(
      new CustomEvent('open-shipment-timeline', {
        detail: {
          shipmentId: shipment.id,
          code: shipment.code,
          origin: shipment.origin,
          destination: shipment.destination,
          transport: shipment.carrier_name,
          recipientName: shipment.recipient_name,
          senderName: shipment.sender_name,
          status: shipment.status,
          createdAt: shipment.created_at,
          suggestedDeliveryAt: shipment.suggested_delivery_at,
          actualDeliveryAt: shipment.actual_delivery_at,
          weight: shipment.weight_kg != null ? String(shipment.weight_kg) : undefined,
          description: shipment.description,
        },
      }),
    );
  };

  const handleCloseRequest = async (shipment: VisibleShipment) => {
    if (!session) return;
    try {
      await closeShipment(session, shipment.id);
      showToast(`Solicitud #${shipment.code} cerrada.`, 'success');
      await loadRequests();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'No fue posible cerrar la solicitud.', 'error');
    }
  };

  if (!session) {
    return (
      <div className="rl-page">
        <div className="glass-card rl-empty">
          <p>La sesión no está disponible. Inicia sesión como receptor para crear solicitudes de logística inversa.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/login')}>
            Iniciar sesión
          </button>
        </div>
      </div>
    );
  }

  if (String(session.user.role || '').trim().toLowerCase() !== 'receptor') {
    return (
      <div className="rl-page">
        <div className="glass-card rl-empty">
          <p>La Logística Inversa solo está disponible para los actores receptores.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/app/home')}>
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rl-page">
      {toast && (
        <div className={`rl-toast rl-toast-${toast.type}`} role="status">
          <span>{toast.message}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setToast(null)}>×</button>
        </div>
      )}

      <header className="glass-card rl-header">
        <div>
          <span className="rl-kicker">Logística Inversa</span>
          <h1>Solicitar recogida de paquete</h1>
          <p>
            Crea una solicitud para recoger un paquete en un lugar específico y entregarlo a ti
            mismo, a otro receptor registrado o a un destinatario no registrado.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/app/home')}>
          Volver al inicio
        </button>
      </header>

      <div className="rl-layout">
        <form className="glass-card rl-form" onSubmit={event => void handleSubmit(event)}>
          <section className="rl-section">
            <h2>1. Paquete</h2>
            <div className="rl-row">
              <label className="rl-field rl-field-wide">
                <span>Descripción del paquete</span>
                <input
                  id="rlDescription"
                  type="text"
                  value={description}
                  maxLength={2000}
                  onChange={event => setDescription(event.target.value)}
                  placeholder="Ej: Caja de repuestos"
                />
              </label>
              <label className="rl-field">
                <span>Naturaleza</span>
                <select
                  id="rlCargoNature"
                  value={cargoNature}
                  onChange={event => setCargoNature(event.target.value as 'Paquetería' | 'Carga Pesada')}
                >
                  <option value="Paquetería">Paquetería</option>
                  <option value="Carga Pesada">Carga Pesada</option>
                </select>
              </label>
            </div>
            <div className="rl-row">
              <label className="rl-field">
                <span>Peso (kg)</span>
                <input id="rlWeight" type="number" min="0" step="0.01" value={weight} onChange={event => setWeight(event.target.value)} />
              </label>
              <label className="rl-field">
                <span>Largo (cm)</span>
                <input id="rlLength" type="number" min="0" step="0.01" value={length} onChange={event => setLength(event.target.value)} />
              </label>
              <label className="rl-field">
                <span>Ancho (cm)</span>
                <input id="rlWidth" type="number" min="0" step="0.01" value={width} onChange={event => setWidth(event.target.value)} />
              </label>
              <label className="rl-field">
                <span>Alto (cm)</span>
                <input id="rlHeight" type="number" min="0" step="0.01" value={height} onChange={event => setHeight(event.target.value)} />
              </label>
              <label className="rl-field">
                <span>Valor declarado (COP)</span>
                <input id="rlDeclaredValue" type="number" min="0" step="1" value={declaredValue} onChange={event => setDeclaredValue(event.target.value)} />
              </label>
            </div>
          </section>

          <section className="rl-section">
            <h2>2. Lugar de recogida</h2>
            <div className="rl-address-row">
              <label className="rl-field rl-field-wide">
                <span>Dirección específica de recogida</span>
                <input
                  id="rlPickupAddress"
                  type="text"
                  value={pickupAddress}
                  readOnly
                  placeholder="Selecciona la dirección de recogida"
                  onClick={() => setAddressTarget('pickup')}
                />
              </label>
              <button type="button" className="btn btn-ghost" id="rlPickupAddressBtn" onClick={() => setAddressTarget('pickup')}>
                Seleccionar
              </button>
            </div>
            <div className="rl-row">
              <label className="rl-field">
                <span>Contacto en la recogida</span>
                <input id="rlPickupContact" type="text" value={pickupContact} onChange={event => setPickupContact(event.target.value)} maxLength={160} />
              </label>
              <label className="rl-field">
                <span>Teléfono de contacto</span>
                <input id="rlPickupPhone" type="tel" value={pickupPhone} onChange={event => setPickupPhone(event.target.value)} maxLength={40} />
              </label>
            </div>
          </section>

          <section className="rl-section">
            <h2>3. Destinatario de la entrega</h2>
            <div className="rl-mode-group" role="radiogroup" aria-label="Destinatario final">
              <button
                type="button"
                className={`rl-mode-btn${destinationMode === 'self' ? ' is-active' : ''}`}
                id="rlDestinationSelf"
                onClick={() => selectDestinationMode('self')}
              >
                Para mí
              </button>
              <button
                type="button"
                className={`rl-mode-btn${destinationMode === 'registered' ? ' is-active' : ''}`}
                id="rlDestinationRegistered"
                onClick={() => selectDestinationMode('registered')}
              >
                Otro receptor registrado
              </button>
              <button
                type="button"
                className={`rl-mode-btn${destinationMode === 'unregistered' ? ' is-active' : ''}`}
                id="rlDestinationUnregistered"
                onClick={() => selectDestinationMode('unregistered')}
              >
                Destinatario no registrado
              </button>
            </div>
            <p className="rl-hint">{destinationSummary}</p>

            {destinationMode === 'registered' && (
              <div className="rl-address-row">
                <label className="rl-field rl-field-wide">
                  <span>Correo del destinatario registrado</span>
                  <input
                    id="rlRecipientEmail"
                    type="email"
                    value={recipientEmail}
                    onChange={event => {
                      setRecipientEmail(event.target.value);
                      setRecipientRegistered(false);
                    }}
                    onBlur={() => void handleLookupRecipient()}
                    placeholder="correo@ejemplo.com"
                  />
                </label>
                <button type="button" className="btn btn-ghost" id="rlLookupRecipientBtn" onClick={() => void handleLookupRecipient()}>
                  Validar
                </button>
              </div>
            )}
            {lookupError && <p className="rl-error" role="alert">{lookupError}</p>}

            <div className="rl-row">
              <label className="rl-field">
                <span>Nombre del destinatario</span>
                <input
                  id="rlDestinationName"
                  type="text"
                  value={destinationName}
                  onChange={event => setDestinationName(event.target.value)}
                  maxLength={160}
                  readOnly={destinationMode === 'self'}
                />
              </label>
              <label className="rl-field">
                <span>Teléfono del destinatario</span>
                <input
                  id="rlDestinationPhone"
                  type="tel"
                  value={destinationPhone}
                  onChange={event => setDestinationPhone(event.target.value)}
                  maxLength={40}
                  readOnly={destinationMode === 'self'}
                />
              </label>
            </div>
            <div className="rl-address-row">
              <label className="rl-field rl-field-wide">
                <span>Dirección de entrega</span>
                <input
                  id="rlDestinationAddress"
                  type="text"
                  value={destinationAddress}
                  readOnly
                  placeholder="Selecciona la dirección de entrega"
                  onClick={() => setAddressTarget('destination')}
                />
              </label>
              <button type="button" className="btn btn-ghost" id="rlDestinationAddressBtn" onClick={() => setAddressTarget('destination')}>
                Seleccionar
              </button>
            </div>
            {destinationMode === 'self' && (
              <p className="rl-hint">Correo de entrega: <strong>{profile?.email || session.user.email}</strong></p>
            )}
          </section>

          <section className="rl-section">
            <h2>4. Entrega y pago</h2>
            <div className="rl-row">
              <label className="rl-field">
                <span>Fecha y hora deseada de entrega (opcional)</span>
                <input id="rlDeliveryAt" type="datetime-local" value={deliveryAt} onChange={event => setDeliveryAt(event.target.value)} />
              </label>
              <label className="rl-field">
                <span>Momento de pago</span>
                <select id="rlPaymentTiming" value={paymentTiming} onChange={event => setPaymentTiming(event.target.value as 'contra_entrega' | 'pago_recogida')}>
                  <option value="contra_entrega">Contra entrega</option>
                  <option value="pago_recogida">Pago en recogida</option>
                </select>
              </label>
              <label className="rl-field">
                <span>Método de pago</span>
                <select id="rlPaymentMethod" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value as 'efectivo' | 'transferencia')}>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </label>
              {paymentMethod === 'transferencia' && (
                <label className="rl-field">
                  <span>Plataforma</span>
                  <select id="rlPaymentProvider" value={paymentProvider} onChange={event => setPaymentProvider(event.target.value as 'nequi' | 'daviplata' | 'otros')}>
                    <option value="nequi">Nequi</option>
                    <option value="daviplata">Daviplata</option>
                    <option value="otros">Otros</option>
                  </select>
                </label>
              )}
            </div>
            <label className="rl-field rl-field-wide">
              <span>Observaciones</span>
              <textarea
                id="rlObservation"
                value={observation}
                maxLength={1000}
                rows={3}
                onChange={event => setObservation(event.target.value)}
                placeholder="Indicaciones para la recogida o la entrega"
              />
            </label>
          </section>

          {error && <p className="rl-error" role="alert">{error}</p>}
          <div className="rl-form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/app/home')} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" id="rlSubmit" disabled={submitting}>
              {submitting ? 'Creando solicitud…' : 'Crear solicitud de logística inversa'}
            </button>
          </div>
        </form>

        <section className="glass-card rl-list">
          <div className="rl-list-head">
            <div>
              <span className="rl-kicker">Mis solicitudes</span>
              <h2>Logística Inversa</h2>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => void loadRequests()} disabled={requestsLoading}>
              {requestsLoading ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
          {requests.length === 0 ? (
            <p className="rl-empty-text">Aún no has creado solicitudes de logística inversa.</p>
          ) : (
            <ul className="rl-requests">
              {requests.map(request => (
                <li key={request.id} className="rl-request" data-reverse-request-id={request.id}>
                  <div className="rl-request-head">
                    <strong>#{request.code}</strong>
                    <span className={`rl-status rl-status-${String(request.status || '').toLowerCase()}`}>
                      {STATUS_LABELS[request.status] || request.status}
                    </span>
                  </div>
                  <p className="rl-request-route">{request.origin} → {request.destination}</p>
                  <div className="rl-request-meta">
                    <span>Destinatario: {request.recipient_name}</span>
                    <span>Transportador: {request.carrier_name || 'Sin asignar'}</span>
                    <span>Flete: {formatMoney(request.accepted_value)}</span>
                    <span>Creada: {formatDate(request.created_at)}</span>
                  </div>
                  <div className="rl-request-actions">
                    {request.status === 'EN_PUJA' && (
                      <button type="button" className="btn btn-primary" onClick={() => openBids(request)}>
                        Ver pujas
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost" onClick={() => openTimeline(request)}>Timeline</button>
                    <button type="button" className="btn btn-ghost" onClick={() => navigate(`/app/chat?shipment=${encodeURIComponent(request.id)}&locked=1`)}>Chat</button>
                    <button type="button" className="btn btn-ghost" onClick={() => navigate(`/app/confirmacionexitosa?shipmentId=${encodeURIComponent(request.id)}`)}>Recibo</button>
                    {request.status === 'ENTREGADO' && (
                      <button type="button" className="btn btn-ghost" onClick={() => void handleCloseRequest(request)}>Cerrar</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {addressTarget && (
        <AddressModal
          open
          targetLabel={addressTarget === 'pickup' ? 'recogida' : 'entrega'}
          initialValue={
            addressTarget === 'pickup'
              ? pickupAddressData ?? parseAddressValue(pickupAddress) ?? undefined
              : destinationAddressData ?? parseAddressValue(destinationAddress) ?? undefined
          }
          onClose={() => setAddressTarget(null)}
          onValidated={value => {
            const formatted = formatStoredAddressValue(value);
            if (addressTarget === 'pickup') {
              setPickupAddress(formatted);
              setPickupAddressData(value);
            } else {
              setDestinationAddress(formatted);
              setDestinationAddressData(value);
            }
            setAddressTarget(null);
          }}
        />
      )}

      {trustCircleOpen && (
        <div className="rl-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="rlTrustTitle">
          <div className="rl-modal">
            <h3 id="rlTrustTitle">Círculo de confianza</h3>
            <p>{RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE}</p>
            <p>{RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION}</p>
            <div className="rl-modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setTrustCircleOpen(false);
                  setPendingPayload(null);
                }}
              >
                No, cancelar
              </button>
              <button type="button" className="btn btn-primary" id="rlTrustConfirm" onClick={() => void confirmOutsideTrustCircle()}>
                Sí, crear solicitud
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
