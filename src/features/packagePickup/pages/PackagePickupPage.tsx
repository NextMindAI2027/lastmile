import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import AddressModal from '../../address/components/AddressModal';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import FloatingField from '../../../shared/components/FloatingField';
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
  createGeoGeofence,
  createShipment,
  getMyProfile,
  getSession,
  validateGeolocationZone,
  type AuthSession,
  type ShipmentAddressInput,
  type ShipmentCreatePayload,
  type UserProfile,
} from '../../../services/auth';
import { formatCopInput, parseCopInput } from '../../../utils/currency';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import './packagePickup.css';

type AddressTarget = 'pickup' | 'destination';
type PickupZoneStatus = 'idle' | 'checking' | 'inside' | 'outside' | 'confirmed';
type Step = 1 | 2 | 3 | 4;
type ToastType = 'success' | 'error' | 'info';
type ToastState = { message: string; type: ToastType } | null;

const TOTAL_STEPS = 4;
const STEP_LABELS: Record<Step, string> = {
  1: 'DATOS DEL PAQUETE',
  2: 'LUGAR DE RECOGIDA',
  3: 'LUGAR DE ENTREGA',
  4: 'ENTREGA',
};
const STEP_NUMBERS: Step[] = [1, 2, 3, 4];

function toApiAddress(value: AddressValue): ShipmentAddressInput {
  return {
    country_code: 'CO',
    department: value.departamento,
    city: value.ciudad,
    address_line: value.direccion,
  };
}

function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

export default function PackagePickupPage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [session] = useState<AuthSession | null>(() => getSession());
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [toast, setToast] = useState<ToastState>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [trustCircleOpen, setTrustCircleOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<ShipmentCreatePayload | null>(null);
  const [pendingAddressCorrection, setPendingAddressCorrection] = useState(false);
  const [addressNeedsCorrection, setAddressNeedsCorrection] = useState(false);
  const [addressCorrectionWarning, setAddressCorrectionWarning] = useState('');
  const [addressCorrectionModalOpen, setAddressCorrectionModalOpen] = useState(false);
  const [gpsLocation, setGpsLocation] = useState<{ latitude: number; longitude: number; accuracyM: number | null } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'requesting' | 'error' | 'ready'>('idle');
  const [gpsError, setGpsError] = useState('');

  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupAddressData, setPickupAddressData] = useState<AddressValue | null>(null);
  const [pickupContact, setPickupContact] = useState('');
  const [pickupPhone, setPickupPhone] = useState('');
  const [addressTarget, setAddressTarget] = useState<AddressTarget | null>(null);
  const [pickupZoneStatus, setPickupZoneStatus] = useState<PickupZoneStatus>('idle');
  const [pickupZoneWarningOpen, setPickupZoneWarningOpen] = useState(false);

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
  const [paymentTiming, setPaymentTiming] = useState<'' | 'contra_entrega' | 'pago_recogida'>('');
  const [paymentMethod, setPaymentMethod] = useState<'' | 'efectivo' | 'transferencia'>('');
  const [paymentProvider, setPaymentProvider] = useState<'nequi' | 'daviplata' | 'otros'>('nequi');
  const [observation, setObservation] = useState('');

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(current => (current?.message === message ? null : current)), 4500);
  }, []);

  const captureGpsLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Este navegador no permite obtener la ubicación GPS.');
      return;
    }
    setGpsStatus('requesting');
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      position => {
        setGpsLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        });
        setGpsStatus('ready');
      },
      geoError => {
        const code = Number(geoError?.code);
        setGpsError(
          code === 1
            ? 'Permiso de ubicación denegado. Actívalo para capturar la ubicación GPS.'
            : code === 2
              ? 'La ubicación GPS no está disponible. Verifica el GPS.'
              : code === 3
                ? 'Se agotó el tiempo para capturar la ubicación GPS.'
                : 'No fue posible capturar la ubicación GPS.',
        );
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, []);

  useEffect(() => {
    captureGpsLocation();
  }, [captureGpsLocation]);

  const checkPickupZone = useCallback(async (value: AddressValue) => {
    if (!session) return;
    setPickupZoneStatus('checking');
    try {
      const result = await validateGeolocationZone(session, {
        address: formatStoredAddressValue(value),
        department: value.departamento,
        city: value.ciudad,
      });
      if (result.inside) {
        setPickupZoneStatus('inside');
        setPickupZoneWarningOpen(false);
      } else {
        setPickupZoneStatus('outside');
        setPickupZoneWarningOpen(true);
      }
    } catch {
      setPickupZoneStatus('outside');
      setPickupZoneWarningOpen(true);
    }
  }, [session]);

  useEffect(() => {
    if (currentStep !== 2) return;
    if (!pickupAddressData) return;
    if (pickupZoneStatus !== 'idle') return;
    void checkPickupZone(pickupAddressData);
  }, [checkPickupZone, currentStep, pickupAddressData, pickupZoneStatus]);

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

  const scrollToTop = () => {
    rootRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateStep = (step: Step): string => {
    if (step === 1) {
      if (!description.trim()) return 'Ingresa la descripción del paquete.';
      const weightValue = Number(weight);
      if (!Number.isFinite(weightValue) || weightValue <= 0) {
        return 'Ingresa un peso válido mayor a cero.';
      }
      for (const [label, raw] of [
        ['largo', length],
        ['ancho', width],
        ['alto', height],
      ] as const) {
        if (raw.trim() && (!Number.isFinite(Number(raw)) || Number(raw) < 0)) {
          return `Ingresa un ${label} válido.`;
        }
      }
      if (declaredValue.trim() && parseCopInput(declaredValue) === undefined) {
        return 'Ingresa un valor declarado válido.';
      }
      return '';
    }
    if (step === 2) {
      if (
        !hasCompleteAddress(pickupAddressData)
        || !pickupAddress.trim()
        || pickupAddress.trim() !== formatStoredAddressValue(pickupAddressData)
      ) {
        return 'Valida la dirección específica de recogida con ciudad y departamento.';
      }
      if (!pickupContact.trim()) return 'Ingresa el nombre de contacto para la recogida.';
      if (pickupZoneStatus === 'idle' || pickupZoneStatus === 'checking') {
        return 'Validando la dirección de recogida contra las zonas geográficas. Espera un momento.';
      }
      if (pickupZoneStatus === 'outside') {
        return 'Confirma si deseas continuar con la dirección de recogida fuera de la zona de operación.';
      }
      return '';
    }
    if (step === 3) {
      if (
        !hasCompleteAddress(destinationAddressData)
        || !destinationAddress.trim()
        || destinationAddress.trim() !== formatStoredAddressValue(destinationAddressData)
      ) {
        return 'Valida la dirección de entrega con ciudad y departamento.';
      }
      if (!destinationName.trim()) return 'Ingresa el nombre del destinatario.';
      return '';
    }
    if (!deliveryAt.trim()) return 'Selecciona la fecha y hora deseada de entrega.';
    const parsedDelivery = new Date(deliveryAt);
    if (Number.isNaN(parsedDelivery.getTime())) {
      return 'La fecha y hora de entrega no es válida.';
    }
    if (!paymentTiming) return 'Selecciona el momento de pago.';
    if (!paymentMethod) return 'Selecciona el método de pago.';
    if (paymentMethod === 'transferencia' && !paymentProvider) {
      return 'Selecciona la plataforma de transferencia.';
    }
    return '';
  };

  const handleNext = () => {
    const validationError = validateStep(currentStep);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep((currentStep + 1) as Step);
      scrollToTop();
    }
  };

  const handlePrevious = () => {
    setError('');
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as Step);
      scrollToTop();
    }
  };

  const submitRequest = async (payload: ShipmentCreatePayload, needsAddressCorrection = false) => {
    if (!session) {
      setError('La sesión no está disponible. Inicia sesión nuevamente.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await createShipment(session, payload);
      playLienzoSound();
      if (needsAddressCorrection) {
        setAddressCorrectionModalOpen(true);
        return;
      }
      navigate('/app/home', { replace: true });
    } catch (cause) {
      if (cause instanceof RecipientOutsideTrustCircleError) {
        setPendingPayload(payload);
        setPendingAddressCorrection(needsAddressCorrection);
        setTrustCircleOpen(true);
        return;
      }
      const message = cause instanceof Error ? cause.message : 'No fue posible crear la solicitud.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (currentStep < TOTAL_STEPS) {
      handleNext();
      return;
    }
    const validationError = validateStep(4);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!session) {
      setError('La sesión no está disponible. Inicia sesión nuevamente.');
      return;
    }
    if (!pickupAddressData || !destinationAddressData || !profile) {
      setError('Completa las direcciones de recogida y entrega.');
      return;
    }
    if (!deliveryAt || !paymentTiming || !paymentMethod) {
      setError('Completa los campos obligatorios del paso ENTREGA.');
      return;
    }
    const parsedDelivery = new Date(deliveryAt);
    let useGpsFallback = false;
    let addressNeedsFix = false;
    try {
      await createGeoGeofence(session, { address: destinationAddress.trim() });
    } catch {
      if (!gpsLocation) {
        const message = 'No se pudo crear la geocerca con la dirección de entrega y no hay ubicación GPS capturada. Captura la ubicación e intenta nuevamente.';
        setError(message);
        showToast(message, 'error');
        return;
      }
      try {
        await createGeoGeofence(session, {
          latitude: gpsLocation.latitude,
          longitude: gpsLocation.longitude,
        });
        useGpsFallback = true;
        addressNeedsFix = true;
      } catch {
        const message = 'No se pudo crear la geocerca de entrega con la dirección ni con la ubicación GPS. Corrige la dirección e intenta nuevamente.';
        setError(message);
        showToast(message, 'error');
        return;
      }
    }
    if (addressNeedsFix) {
      setAddressNeedsCorrection(true);
      setAddressCorrectionWarning('La dirección suministrada para la entrega debe corregirse');
      window.setTimeout(() => document.getElementById('ppDestinationAddressValidate')?.focus(), 0);
    } else {
      setAddressNeedsCorrection(false);
      setAddressCorrectionWarning('');
    }
    const payload: ShipmentCreatePayload = {
      service_type: 'LOGISTICA_INVERSA',
      description: description.trim(),
      cargo_nature: cargoNature,
      weight_kg: Number(weight),
      dimension_length_cm: length.trim() ? Number(length) : null,
      dimension_width_cm: width.trim() ? Number(width) : null,
      dimension_height_cm: height.trim() ? Number(height) : null,
      declared_value: parseCopInput(declaredValue) ?? null,
      declared_value_currency: 'COP',
      origin_address: pickupAddress.trim(),
      origin_address_data: toApiAddress(pickupAddressData),
      origin_contact: pickupContact.trim(),
      origin_phone: pickupPhone.trim(),
      destination_address: destinationAddress.trim(),
      destination_address_data: toApiAddress(destinationAddressData),
      destination_contact: destinationName.trim(),
      destination_phone: destinationPhone.trim(),
      destination_email: profile.email,
      destination_latitude: gpsLocation ? gpsLocation.latitude : null,
      destination_longitude: gpsLocation ? gpsLocation.longitude : null,
      destination_accuracy_m: gpsLocation ? gpsLocation.accuracyM : null,
      delivery_datetime: parsedDelivery.toISOString(),
      delivery_date: parsedDelivery.toISOString().slice(0, 10),
      payment_timing: paymentTiming,
      payment_method: paymentMethod,
      payment_provider: paymentMethod === 'transferencia' ? paymentProvider : null,
      payment_observation: observation.trim(),
    };
    await submitRequest(payload, useGpsFallback);
  };

  const confirmOutsideTrustCircle = async () => {
    const payload = pendingPayload;
    const needsCorrection = pendingAddressCorrection;
    setTrustCircleOpen(false);
    setPendingPayload(null);
    setPendingAddressCorrection(false);
    if (!payload) return;
    await submitRequest(
      { ...payload, confirm_outside_trust_circle: true },
      needsCorrection,
    );
  };

  if (!session) {
    return (
      <div className="package-pickup-page">
        <div className="pp-empty-card">
          <p>La sesión no está disponible. Inicia sesión como receptor para crear una solicitud de recogida de paquete.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/login')}>
            Iniciar sesión
          </button>
        </div>
      </div>
    );
  }

  if (String(session.user.role || '').trim().toLowerCase() !== 'receptor') {
    return (
      <div className="package-pickup-page">
        <div className="pp-empty-card">
          <p>La recogida de paquete solo está disponible para los actores receptores.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/app/home')}>
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="package-pickup-page" id="packagePickup" data-component="packagePickup">
      {toast && (
        <div className={`pp-toast pp-toast-${toast.type}`} role="status">
          <span>{toast.message}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setToast(null)}>×</button>
        </div>
      )}

      <div className="pp-container">
        <div className="pp-page-header">
          <button type="button" className="pp-back-btn" aria-label="Volver" onClick={() => navigate('/app/home')}>
            <ArrowLeftIcon />
          </button>
          <div className="pp-page-title">
            <h1>Recogida de paquete</h1>
            <p>Completa los pasos para solicitar la recogida y entrega de tu paquete.</p>
          </div>
        </div>

        <div className="pp-stepper" aria-label="Pasos de la solicitud de recogida">
          <div className="pp-step-line">
            <div
              className="pp-step-line-progress"
              style={{ width: `${((currentStep - 1) / (TOTAL_STEPS - 1)) * 100}%` }}
            />
          </div>
          <div className="pp-stepper-container">
            {STEP_NUMBERS.map(number => {
              const completed = currentStep > number;
              const active = currentStep === number;
              return (
                <div
                  key={number}
                  className={`pp-step${active ? ' active' : ''}${completed ? ' completed' : ''}`}
                  data-step={number}
                >
                  <div className="pp-step-circle">{completed ? <CheckIcon /> : number}</div>
                  <div className="pp-step-label">{number}. {STEP_LABELS[number]}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pp-form-card">
          <form id="packagePickupForm" className="pp-form" noValidate onSubmit={event => void handleSubmit(event)}>
            <div className={`pp-form-section${currentStep === 1 ? ' active' : ''}`} data-section="1">
              <div className="pp-section-header">
                <div className="pp-section-title">DATOS DEL PAQUETE</div>
              </div>
              <div className="pp-form-group">
                <FloatingField
                  htmlFor="ppDescription"
                  label={<>Descripción del paquete <span className="pp-required">*</span></>}
                  multiline
                  hasValue={Boolean(description)}
                >
                  <textarea
                    id="ppDescription"
                    className="pp-form-textarea"
                    rows={2}
                    maxLength={2000}
                    value={description}
                    onChange={event => { setDescription(event.target.value); setError(''); }}
                    placeholder="Ej: Caja de repuestos"
                  />
                </FloatingField>
              </div>
              <div className="pp-form-row pp-cols-2">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppCargoNature"
                    label="Naturaleza carga Envío"
                    alwaysFloat
                    hasValue={Boolean(cargoNature)}
                  >
                    <select
                      id="ppCargoNature"
                      className="pp-form-input"
                      value={cargoNature}
                      onChange={event => setCargoNature(event.target.value as 'Paquetería' | 'Carga Pesada')}
                    >
                      <option value="Paquetería">Paquetería</option>
                      <option value="Carga Pesada">Carga Pesada</option>
                    </select>
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppDeclaredValue" label="Valor declarado (COP)" hasValue={Boolean(declaredValue)}>
                    <input
                      id="ppDeclaredValue"
                      className="pp-form-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={declaredValue}
                      onChange={event => { setDeclaredValue(formatCopInput(event.target.value)); setError(''); }}
                      placeholder="$ 0"
                    />
                  </FloatingField>
                </div>
              </div>
              <div className="pp-form-row pp-package-metrics-row">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppWeight"
                    label={<>Peso (kg) <span className="pp-required">*</span></>}
                    hasValue={Boolean(weight)}
                  >
                    <input
                      id="ppWeight"
                      className="pp-form-input"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={weight}
                      onChange={event => { setWeight(event.target.value); setError(''); }}
                      placeholder="Ej: 2.5"
                    />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppLength" label="Largo (cm)" hasValue={Boolean(length)}>
                    <input id="ppLength" className="pp-form-input" type="number" inputMode="decimal" min="0" step="0.01" value={length} onChange={event => setLength(event.target.value)} />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppWidth" label="Ancho (cm)" hasValue={Boolean(width)}>
                    <input id="ppWidth" className="pp-form-input" type="number" inputMode="decimal" min="0" step="0.01" value={width} onChange={event => setWidth(event.target.value)} />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppHeight" label="Alto (cm)" hasValue={Boolean(height)}>
                    <input id="ppHeight" className="pp-form-input" type="number" inputMode="decimal" min="0" step="0.01" value={height} onChange={event => setHeight(event.target.value)} />
                  </FloatingField>
                </div>
              </div>
            </div>

            <div className={`pp-form-section${currentStep === 2 ? ' active' : ''}`} data-section="2">
              <div className="pp-section-header">
                <div className="pp-section-title">LUGAR DE RECOGIDA</div>
              </div>
              <div className="pp-gps-capture">
                <div className="pp-gps-copy">
                  <span className="pp-gps-title">Ubicación GPS</span>
                  <span className="pp-gps-value">
                    {gpsStatus === 'requesting'
                      ? 'Capturando ubicación…'
                      : gpsLocation
                        ? <>Latitud: <strong>{gpsLocation.latitude.toFixed(6)}</strong> · Longitud: <strong>{gpsLocation.longitude.toFixed(6)}</strong>{gpsLocation.accuracyM != null ? ` · precisión ${Math.round(gpsLocation.accuracyM)} m` : ''}</>
                        : gpsError || 'Sin ubicación capturada'}
                  </span>
                </div>
                <button
                  type="button"
                  className="pp-gps-btn"
                  id="ppCaptureGpsBtn"
                  onClick={captureGpsLocation}
                  disabled={gpsStatus === 'requesting' || submitting}
                >
                  {gpsStatus === 'requesting'
                    ? 'Capturando…'
                    : gpsLocation
                      ? 'Actualizar GPS'
                      : 'Capturar ubicación GPS'}
                </button>
              </div>
              <div className="pp-form-group">
                <div className="pp-address-field-row">
                  <FloatingField
                    htmlFor="ppPickupAddress"
                    label={<>Dirección específica de recogida <span className="pp-required">*</span></>}
                    hasValue={Boolean(pickupAddress)}
                  >
                    <AddressAbbreviationInput
                      id="ppPickupAddress"
                      className={`pp-form-input${error && currentStep === 2 ? ' error' : ''}`}
                      type="text"
                      value={pickupAddress}
                      onChange={event => {
                        setPickupAddress(event.target.value);
                        setPickupAddressData(null);
                        setPickupZoneStatus('idle');
                        setPickupZoneWarningOpen(false);
                        setError('');
                      }}
                      placeholder="Valida tu dirección con ciudad y departamento"
                    />
                  </FloatingField>
                  <button
                    type="button"
                    className={`pp-address-validate-btn${pickupZoneStatus === 'checking' ? ' is-active' : ''}`}
                    id="ppPickupAddressValidate"
                    onClick={() => setAddressTarget('pickup')}
                  >
                    <CheckIcon size={16} />
                    <span>Validar</span>
                  </button>
                </div>
                <div className="pp-form-hint">
                  {pickupZoneStatus === 'checking'
                    ? 'Validando la dirección de recogida contra las zonas geográficas…'
                    : 'Selecciona la dirección exacta donde el transportista recogerá el paquete.'}
                </div>
              </div>
              <div className="pp-form-row pp-cols-2">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppPickupContact"
                    label={<>Nombre de contacto en la recogida <span className="pp-required">*</span></>}
                    hasValue={Boolean(pickupContact)}
                  >
                    <input
                      id="ppPickupContact"
                      className="pp-form-input"
                      type="text"
                      maxLength={160}
                      value={pickupContact}
                      onChange={event => { setPickupContact(event.target.value); setError(''); }}
                      placeholder="Nombre de quien atiende la recogida"
                    />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppPickupPhone" label="Teléfono de contacto" hasValue={Boolean(pickupPhone)}>
                    <input
                      id="ppPickupPhone"
                      className="pp-form-input"
                      type="tel"
                      maxLength={40}
                      value={pickupPhone}
                      onChange={event => setPickupPhone(event.target.value)}
                      placeholder="Teléfono de contacto"
                    />
                  </FloatingField>
                </div>
              </div>
            </div>

            <div className={`pp-form-section${currentStep === 3 ? ' active' : ''}`} data-section="3">
              <div className="pp-section-header">
                <div className="pp-section-title">LUGAR DE ENTREGA</div>
              </div>
              <p className="pp-form-hint">La entrega se realizará al receptor que hace la solicitud: <strong>{profile?.name || session.user.name}</strong> ({profile?.email || session.user.email}).</p>

              <div className="pp-form-row pp-cols-2">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppDestinationName"
                    label={<>Nombre del destinatario <span className="pp-required">*</span></>}
                    hasValue={Boolean(destinationName)}
                  >
                    <input
                      id="ppDestinationName"
                      className="pp-form-input"
                      type="text"
                      maxLength={160}
                      value={destinationName}
                      readOnly
                      placeholder="Nombre de quien recibe el paquete"
                    />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField htmlFor="ppDestinationPhone" label="Teléfono del destinatario" hasValue={Boolean(destinationPhone)}>
                    <input
                      id="ppDestinationPhone"
                      className="pp-form-input"
                      type="tel"
                      maxLength={40}
                      value={destinationPhone}
                      readOnly
                      placeholder="Teléfono de contacto"
                    />
                  </FloatingField>
                </div>
              </div>

              <div className="pp-form-group">
                <div className="pp-address-field-row">
                  <FloatingField
                    htmlFor="ppDestinationAddress"
                    label={<>Dirección de entrega <span className="pp-required">*</span></>}
                    hasValue={Boolean(destinationAddress)}
                  >
                    <AddressAbbreviationInput
                      id="ppDestinationAddress"
                      className={`pp-form-input${(error && currentStep === 3) || addressNeedsCorrection ? ' error' : ''}`}
                      type="text"
                      value={destinationAddress}
                      onChange={event => {
                        setDestinationAddress(event.target.value);
                        setDestinationAddressData(null);
                        setAddressNeedsCorrection(false);
                        setAddressCorrectionWarning('');
                        setError('');
                      }}
                      placeholder="Valida tu dirección con ciudad y departamento"
                    />
                  </FloatingField>
                  <button
                    type="button"
                    className={`pp-address-validate-btn${addressNeedsCorrection ? ' is-active' : ''}`}
                    id="ppDestinationAddressValidate"
                    onClick={() => setAddressTarget('destination')}
                  >
                    <CheckIcon size={16} />
                    <span>Validar</span>
                  </button>
                </div>
                {addressCorrectionWarning && (
                  <p className="pp-error" role="alert">{addressCorrectionWarning}</p>
                )}
              </div>
            </div>

            <div className={`pp-form-section${currentStep === 4 ? ' active' : ''}`} data-section="4">
              <div className="pp-section-header">
                <div className="pp-section-title">ENTREGA</div>
              </div>
              <div className="pp-form-row pp-cols-2">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppDeliveryEmail"
                    label="Correo de entrega"
                    hasValue={Boolean(profile?.email || session.user.email)}
                  >
                    <input
                      id="ppDeliveryEmail"
                      className="pp-form-input"
                      type="email"
                      value={profile?.email || session.user.email}
                      readOnly
                      aria-readonly="true"
                      title="Correo registrado del receptor (no editable)"
                    />
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppDeliveryAt"
                    label={<>Fecha y hora deseada de entrega <span className="pp-required">*</span></>}
                    alwaysFloat
                  >
                    <input
                      id="ppDeliveryAt"
                      className="pp-form-input"
                      type="datetime-local"
                      value={deliveryAt}
                      required
                      aria-required="true"
                      onChange={event => { setDeliveryAt(event.target.value); setError(''); }}
                    />
                  </FloatingField>
                </div>
              </div>
              <div className="pp-form-row pp-cols-2">
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppPaymentTiming"
                    label={<>Momento de pago <span className="pp-required">*</span></>}
                    alwaysFloat
                    hasValue={Boolean(paymentTiming)}
                  >
                    <select
                      id="ppPaymentTiming"
                      className="pp-form-input"
                      value={paymentTiming}
                      required
                      aria-required="true"
                      onChange={event => {
                        setPaymentTiming(event.target.value as '' | 'contra_entrega' | 'pago_recogida');
                        setError('');
                      }}
                    >
                      <option value="">Selecciona una opción</option>
                      <option value="contra_entrega">Contra entrega</option>
                      <option value="pago_recogida">Pago en recogida</option>
                    </select>
                  </FloatingField>
                </div>
                <div className="pp-form-group">
                  <FloatingField
                    htmlFor="ppPaymentMethod"
                    label={<>Método de pago <span className="pp-required">*</span></>}
                    alwaysFloat
                    hasValue={Boolean(paymentMethod)}
                  >
                    <select
                      id="ppPaymentMethod"
                      className="pp-form-input"
                      value={paymentMethod}
                      required
                      aria-required="true"
                      onChange={event => {
                        setPaymentMethod(event.target.value as '' | 'efectivo' | 'transferencia');
                        setError('');
                      }}
                    >
                      <option value="">Selecciona una opción</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="transferencia">Transferencia</option>
                    </select>
                  </FloatingField>
                </div>
                {paymentMethod === 'transferencia' && (
                  <div className="pp-form-group">
                    <FloatingField htmlFor="ppPaymentProvider" label="Plataforma" alwaysFloat hasValue={Boolean(paymentProvider)}>
                      <select
                        id="ppPaymentProvider"
                        className="pp-form-input"
                        value={paymentProvider}
                        onChange={event => setPaymentProvider(event.target.value as 'nequi' | 'daviplata' | 'otros')}
                      >
                        <option value="nequi">Nequi</option>
                        <option value="daviplata">Daviplata</option>
                        <option value="otros">Otros</option>
                      </select>
                    </FloatingField>
                  </div>
                )}
              </div>
              <div className="pp-form-group">
                <FloatingField
                  htmlFor="ppObservation"
                  label="Observaciones"
                  multiline
                  hasValue={Boolean(observation)}
                >
                  <textarea
                    id="ppObservation"
                    className="pp-form-textarea"
                    rows={2}
                    maxLength={1000}
                    value={observation}
                    onChange={event => setObservation(event.target.value)}
                    placeholder="Indicaciones para la recogida o la entrega"
                  />
                </FloatingField>
              </div>
            </div>

            {error && <p className="pp-error" role="alert">{error}</p>}

            <div className="pp-form-actions">
              {currentStep > 1 && (
                <button type="button" className="btn btn-primary" id="prevBtn" onClick={handlePrevious} disabled={submitting}>
                  <ArrowLeftIcon />
                  <span>Anterior</span>
                </button>
              )}
              {currentStep < TOTAL_STEPS && (
                <button type="button" className="btn btn-primary" id="nextBtn" onClick={handleNext}>
                  <span>Continuar</span>
                  <ArrowRightIcon />
                </button>
              )}
              {currentStep === TOTAL_STEPS && (
                <button type="submit" className={`btn btn-primary${submitting ? ' loading' : ''}`} id="submitBtn" disabled={submitting}>
                  <span>{submitting ? 'Creando solicitud…' : 'Crear Solicitud'}</span>
                  <CheckIcon />
                </button>
              )}
            </div>
          </form>
        </div>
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
              setPickupZoneStatus('idle');
              setPickupZoneWarningOpen(false);
            } else {
              setDestinationAddress(formatted);
              setDestinationAddressData(value);
              setAddressNeedsCorrection(false);
              setAddressCorrectionWarning('');
            }
            setAddressTarget(null);
            setError('');
          }}
        />
      )}

      {pickupZoneWarningOpen && (
        <div className="pp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ppPickupZoneTitle">
          <div className="pp-modal">
            <h3 id="ppPickupZoneTitle">Dirección de recogida fuera de zona</h3>
            <p>La dirección de recogida se encuentra en una dirección fuera de la zona de operación del círculo de confianza, ¿desea continuar?</p>
            <div className="pp-modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                id="ppPickupZoneCancel"
                onClick={() => {
                  setPickupZoneWarningOpen(false);
                  navigate('/app/home', { replace: true });
                }}
              >
                No
              </button>
              <button
                type="button"
                className="btn btn-primary"
                id="ppPickupZoneContinue"
                onClick={() => {
                  setPickupZoneStatus('confirmed');
                  setPickupZoneWarningOpen(false);
                }}
              >
                Sí
              </button>
            </div>
          </div>
        </div>
      )}

      {addressCorrectionModalOpen && (
        <div className="pp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ppAddressCorrectionTitle">
          <div className="pp-modal">
            <h3 id="ppAddressCorrectionTitle">Validación de dirección</h3>
            <p>La dirección suministrada para la entrega debe corregirse</p>
            <div className="pp-modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                id="ppAddressCorrectionAccept"
                onClick={() => {
                  setAddressCorrectionModalOpen(false);
                  navigate('/app/home', { replace: true });
                }}
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

      {trustCircleOpen && (
        <div className="pp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ppTrustTitle">
          <div className="pp-modal">
            <h3 id="ppTrustTitle">Círculo de confianza</h3>
            <p>{RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE}</p>
            <p>{RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION}</p>
            <div className="pp-modal-actions">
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
              <button type="button" className="btn btn-primary" id="ppTrustConfirm" onClick={() => void confirmOutsideTrustCircle()}>
                Sí, crear solicitud
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
