import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import BidConfirmationModal from '../components/BidConfirmationModal';
import ServicesModal from '../components/ServicesModal';
import { PujarFleteToast, usePujarFleteToast } from '../components/PujarFleteToast';
import type {
  PujarFletePageProps,
  PujarFleteServiceId,
  PujarFleteServices,
} from '../models/pujarflete.model';
import {
  digitsOnly,
  formatAverageBid,
  formatCurrencyInput,
  formatDeliveryAt,
  formatDistanceKm,
  getDeliveryCountdown,
  getEstimatedDelivery,
  selectedServiceLabels,
} from '../utils/pujarflete.utils';
import { getSession } from '../../../services/auth';
import { pujarfleteService } from '../services/pujarflete.service';
import './pujar-flete.css';

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

const DEFAULT_SERVICES: PujarFleteServices = {
  insurance: false,
  gpsTracking: false,
  expressDelivery: false,
};

type FloatingFieldProps = {
  htmlFor: string;
  label: ReactNode;
  children: ReactNode;
  alwaysFloat?: boolean;
  multiline?: boolean;
  hasValue?: boolean;
  className?: string;
};

function FloatingField({
  htmlFor,
  label,
  children,
  alwaysFloat = false,
  multiline = false,
  hasValue = false,
  className = '',
}: FloatingFieldProps) {
  const classes = [
    'floating-field',
    alwaysFloat ? 'is-always-floating' : '',
    multiline ? 'is-multiline' : '',
    hasValue ? 'has-value' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <label className="form-label floating-label" htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

export default function PujarFletePage({ embedded = false, shipment, onSubmit }: PujarFletePageProps) {
  // En modo embedded el contenedor siempre entrega un contexto (aunque venga vacío).
  const context = embedded ? shipment ?? {} : undefined;
  const deliveryAt = context?.deliveryAt ?? null;
  const desiredDeliveryText = context ? formatDeliveryAt(deliveryAt) : '---';
  const routeOrigin = context ? context.origin || 'Origen' : 'Bogotá';
  const routeDestination = context ? context.destination || 'Destino' : 'Bucaramanga';

  const [now, setNow] = useState(() => Date.now());
  const [priceDigits, setPriceDigits] = useState('');
  const [priceTouched, setPriceTouched] = useState(false);
  const [days, setDays] = useState('');
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [durationError, setDurationError] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [services, setServices] = useState<PujarFleteServices>(DEFAULT_SERVICES);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const [bidSummary, setBidSummary] = useState({ count: 0, average: 0 });
  const { toast, showToast } = usePujarFleteToast();
  const redirectTimerRef = useRef<number | undefined>(undefined);

  const premium = getSession()?.user?.account_type === 'Premium';
  const premiumHint = premium
    ? 'Tu cuenta empresarial Premium incluye estos servicios adicionales.'
    : 'Estos servicios adicionales están disponibles para cuentas empresariales Premium.';

  useEffect(() => {
    const shipmentId = context?.shipmentId;
    if (!shipmentId) {
      setBidSummary({ count: 0, average: 0 });
      return undefined;
    }
    const session = getSession();
    if (!session) {
      setBidSummary({ count: 0, average: 0 });
      return undefined;
    }

    let cancelled = false;
    void pujarfleteService
      .getBidSummary(session, shipmentId)
      .then(summary => {
        if (cancelled) return;
        setBidSummary({
          count: Number(summary.count) || 0,
          average: Number(summary.average) || 0,
        });
      })
      .catch(() => {
        if (!cancelled) setBidSummary({ count: 0, average: 0 });
      });

    return () => {
      cancelled = true;
    };
  }, [context?.shipmentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      showToast(`Completa tu puja para el paquete ${context?.code || '#004'}`, 'info');
    }, 500);
    return () => window.clearTimeout(timer);
  }, [context?.code, showToast]);

  useEffect(() => {
    setNow(Date.now());
    if (!deliveryAt) return undefined;
    if (Number.isNaN(new Date(deliveryAt).getTime())) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [deliveryAt]);

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('pujar-flete-page-standalone');
    return () => document.body.classList.remove('pujar-flete-page-standalone');
  }, [embedded]);

  useEffect(() => {
    if (!servicesOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [servicesOpen]);

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && servicesOpen) setServicesOpen(false);
    };
    document.addEventListener('keydown', onKeydown);
    return () => document.removeEventListener('keydown', onKeydown);
  }, [servicesOpen]);

  useEffect(
    () => () => {
      if (redirectTimerRef.current !== undefined) window.clearTimeout(redirectTimerRef.current);
    },
    [],
  );

  const priceInvalid = priceTouched && priceDigits.length === 0;
  const countdown = getDeliveryCountdown(deliveryAt, now);

  const handlePriceChange = (value: string) => {
    const digits = digitsOnly(value);
    setPriceDigits(digits);
    setPriceTouched(true);
  };

  const updateDurationField = (
    value: string,
    setter: (next: string) => void,
    maxLength: number,
  ) => {
    setter(digitsOnly(value).slice(0, maxLength));
  };

  const validateDuration = () => {
    const valid = Boolean(getEstimatedDelivery(days, hours, minutes));
    setDurationError(!valid);
    return valid;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const priceValid = priceDigits.length > 0;
    setPriceTouched(true);
    const durationValue = getEstimatedDelivery(days, hours, minutes);
    setDurationError(!durationValue);
    if (!priceValid || !durationValue) {
      showToast('Por favor, completa todos los campos obligatorios', 'error');
      return;
    }
    if (!context?.shipmentId) {
      showToast('No se puede enviar la puja: falta el envío', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const monto = Number(priceDigits);
      await onSubmit?.({
        shipmentId: context.shipmentId,
        monto,
        moneda: 'COP',
        tiempoEntrega: durationValue,
        nota: message.trim(),
        servicios: selectedServiceLabels(services),
      });
      const session = getSession();
      if (session) {
        void pujarfleteService
          .getBidSummary(session, context.shipmentId)
          .then(summary => {
            setBidSummary({
              count: Number(summary.count) || 0,
              average: Number(summary.average) || 0,
            });
          })
          .catch(() => undefined);
      }
      setConfirmationMessage(
        `Tu puja de $${monto.toLocaleString('es-CO')} COP ha sido enviada.`,
      );
      setConfirmationOpen(true);
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo enviar la puja'), 'error');
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (!window.confirm('¿Deseas cancelar la puja? Se perderán los datos ingresados.')) return;
    showToast('Puja cancelada', 'info');
    if (redirectTimerRef.current !== undefined) window.clearTimeout(redirectTimerRef.current);
    redirectTimerRef.current = window.setTimeout(() => {
      if (embedded) window.dispatchEvent(new CustomEvent('close-shipment-bids'));
      else window.history.back();
    }, 1000);
  };

  const handleServiceToggle = (service: PujarFleteServiceId, checked: boolean) => {
    setServices(current => ({ ...current, [service]: checked }));
  };

  const closeConfirmation = () => {
    setConfirmationOpen(false);
    window.dispatchEvent(new CustomEvent('refresh-available-shipments', { bubbles: true }));
    window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
  };

  return (
    <div className={`legacy-page pujar-flete-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <PujarFleteToast toast={toast} />

      <ServicesModal
        open={servicesOpen}
        services={services}
        premiumHint={premiumHint}
        onToggle={handleServiceToggle}
        onClose={() => setServicesOpen(false)}
      />

      <BidConfirmationModal open={confirmationOpen} message={confirmationMessage} onClose={closeConfirmation} />

      <main className="main-container">
        <div className="glass-card package-card">
          <div className="package-header">
            <span className="icon">📦</span>
            <h3>
              ID Envío:{' '}
              <span className="package-id" id="shipmentCode">
                {context ? context.code || '#000' : '---'}
              </span>
            </h3>
          </div>

          <div className="package-details">
            <div className="detail-row detail-row-full">
              <span className="detail-label">Descripción del paquete</span>
              <span className="detail-value">{context?.description || 'Sin descripción'}</span>
            </div>
            <div className="detail-row detail-row-full">
              <span className="detail-label">Fecha Entrega Deseada</span>
              <span className="detail-value">
                <span className="detail-value" id="desiredDeliveryAt">
                  {desiredDeliveryText}
                </span>
                <span
                  className={`delivery-countdown${countdown.tone === 'urgent' ? ' is-urgent' : ''}${
                    countdown.tone === 'expired' ? ' is-expired' : ''
                  }`}
                  id="deliveryCountdown"
                  hidden={!countdown.visible}
                >
                  {countdown.text}
                </span>
              </span>
            </div>
            <div className="detail-row detail-row-full">
              <span className="detail-label">Ruta</span>
              <span className="route-badge route-badge-stack">
                <span className="route-leg">
                  <span className="route-leg-label">Remitente</span>
                  <span className="route-city">{routeOrigin}</span>
                </span>
                <span className="route-leg">
                  <span className="route-leg-label">Destinatario</span>
                  <span className="route-city">{routeDestination}</span>
                </span>
              </span>
            </div>
            <div className="detail-triple">
              <div className="detail-row">
                <span className="detail-label">Distancia</span>
                <span className="detail-value" id="shipmentDistance">
                  {formatDistanceKm(context?.distanceKm)}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Peso</span>
                <span className="detail-value">{context?.weight ? `${context.weight} kg` : '---'}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Valor</span>
                <span className="detail-value success">{context?.declaredValue || '---'}</span>
              </div>
            </div>
          </div>

          <div className="current-bid">
            <span className="current-bid-icon">💰</span>
            <span className="current-bid-text">Puja actual:</span>
            <span
              className="current-bid-value"
              id="currentBidValue"
              title={
                bidSummary.count > 0
                  ? `Promedio de ${bidSummary.count} puja(s) realizada(s)`
                  : 'Sin pujas registradas'
              }
            >
              {formatAverageBid(bidSummary.average)}
            </span>
          </div>
        </div>

        <form id="bidForm" noValidate onSubmit={event => void handleSubmit(event)}>
          <div className="glass-card bid-card">
            <div className="bid-header">
              <span className="icon">💰</span>
              <h3>TU PUJA</h3>
              <span className="bid-header-date" hidden={desiredDeliveryText === '---'}>
                <span className="bid-date-label">Fecha Entrega Deseada</span>
                <span className="bid-date-value" id="bidDesiredDeliveryAt">
                  {desiredDeliveryText}
                </span>
              </span>
            </div>

            <div className="form-pair">
              <div className="form-group">
                <FloatingField
                  htmlFor="freightValue"
                  label={<>Valor del flete <span className="required">*</span></>}
                  hasValue={priceDigits.length > 0}
                  className="has-icon"
                >
                  <div className="input-wrapper">
                    <svg
                      className="input-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="12" y1="1" x2="12" y2="23" />
                      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                    <input
                      type="text"
                      id="freightValue"
                      className={`form-input input-with-icon${priceInvalid ? ' error' : ''}`}
                      required
                      value={formatCurrencyInput(priceDigits)}
                      onChange={event => handlePriceChange(event.target.value)}
                    />
                  </div>
                </FloatingField>
                <div className={`error-message${priceInvalid ? ' visible' : ''}`} id="freightValueError">
                  Ingresa un valor válido
                </div>
              </div>

              <div className="form-group">
                <span className="form-label form-group-label">
                  Tiempo estimado de entrega <span className="required">*</span>
                </span>
                <div className="duration-grid" role="group" aria-label="Tiempo estimado de entrega">
                  <div className="duration-field">
                    <FloatingField htmlFor="deliveryDays" label="Días" hasValue={days.length > 0}>
                      <input
                        type="text"
                        id="deliveryDays"
                        className={`form-input duration-input${durationError ? ' error' : ''}`}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={3}
                        placeholder="0"
                        value={days}
                        onChange={event => updateDurationField(event.target.value, setDays, 3)}
                        onBlur={validateDuration}
                      />
                    </FloatingField>
                  </div>
                  <div className="duration-field">
                    <FloatingField htmlFor="deliveryHours" label="Horas" hasValue={hours.length > 0}>
                      <input
                        type="text"
                        id="deliveryHours"
                        className={`form-input duration-input${durationError ? ' error' : ''}`}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={2}
                        placeholder="0"
                        value={hours}
                        onChange={event => updateDurationField(event.target.value, setHours, 2)}
                        onBlur={validateDuration}
                      />
                    </FloatingField>
                  </div>
                  <div className="duration-field">
                    <FloatingField htmlFor="deliveryMinutes" label="Minutos" hasValue={minutes.length > 0}>
                      <input
                        type="text"
                        id="deliveryMinutes"
                        className={`form-input duration-input${durationError ? ' error' : ''}`}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={2}
                        placeholder="00"
                        required
                        value={minutes}
                        onChange={event => updateDurationField(event.target.value, setMinutes, 2)}
                        onBlur={validateDuration}
                      />
                    </FloatingField>
                  </div>
                </div>
                <div className={`error-message${durationError ? ' visible' : ''}`} id="deliveryTimeError">
                  Completa días, horas y minutos; los minutos son obligatorios
                </div>
              </div>
            </div>

            <div className="suggestion suggestion-full">
              <span className="suggestion-icon">💡</span>
              <span>Sugerencia: $30.000 - $40.000 según distancia</span>
            </div>

            <div className="form-group">
              <FloatingField htmlFor="message" label="Mensaje al remitente (opcional)" multiline hasValue={message.length > 0}>
                <textarea
                  id="message"
                  className="form-textarea"
                  placeholder="Disponible para recoger hoy mismo"
                  value={message}
                  onChange={event => setMessage(event.target.value)}
                />
              </FloatingField>
            </div>

            <div className="form-actions">
              <button type="button" className="btn btn-secondary" id="cancelBtn" onClick={handleCancel}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
                <span>Cancelar</span>
              </button>
              <button type="submit" className="btn btn-primary" id="submitBtn" disabled={submitting}>
                <span>{submitting ? 'Enviando...' : 'Enviar Puja'}</span>
                {!submitting && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
