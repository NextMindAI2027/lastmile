import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import AddressModal from '../../address/components/AddressModal';
import AddressStandardWarning from '../../address/components/AddressStandardWarning';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import { COLOMBIA_DEPARTMENTS } from '../../address/data/colombia';
import {
  formatAddressValue,
  hasCompleteAddress,
  parseAddressValue,
  validateAddress,
  type AddressTarget,
  type AddressValue,
} from '../../address/models/address.model';
import UploadFiles, { type UploadFilesHandle } from '../../uploadfiles/components/UploadFiles';
import DeliveryDate, {
  EMPTY_DELIVERY_DATE,
  parseDeliveryDateValue,
  type DeliveryDateError,
  type DeliveryDateValue,
} from '../components/deliveryDate';
import FloatingField from '../components/FloatingField';
import { creacionsolicitudentregaService } from '../services/creacionsolicitudentrega.service';
import {
  clearSession,
  getSession,
  RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE,
  RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION,
  RecipientOutsideTrustCircleError,
  type CarrierOption,
  type ShipmentAddressInput,
  type ShipmentAttachmentUpload,
  type ShipmentCreatePayload,
  type VisibleShipment,
} from '../../../services/auth';
import { isValidPhone, sanitizePhoneInput } from '../../../utils/phone';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import { getCreationPublishContext, getCreationStepContext } from '../../chatbot/context';
import { useRegisterChatbotContext } from '../../chatbot/useChatbotContext';
import {
  clearFocusedChatbotControl,
  openChatbotControlHelp,
  setFocusedChatbotControl,
} from '../../chatbot/controlHelp';
import {
  getControlCatalogEntry,
  type ControlCatalogEntry,
} from '../catalog/controlCatalog';
import './creacion-solicitud-entrega.css';

export type ShipmentRequestVariant = 'paquete' | 'carga';

type Props = {
  embedded?: boolean;
  cargoNature?: 'Paquetería' | 'Carga Pesada';
  variant?: ShipmentRequestVariant;
};

type Step = 1 | 2 | 3 | 4 | 5;

type FieldKey =
  | 'description'
  | 'weight'
  | 'declaredValue'
  | 'originAddress'
  | 'senderName'
  | 'senderPhone'
  | 'destinationAddress'
  | 'recipientName'
  | 'recipientPhone'
  | 'recipientEmail'
  | 'deliveryDate'
  | 'deliveryHour'
  | 'deliveryMinute'
  | 'deliveryMeridiem'
  | 'paymentTiming'
  | 'paymentMethod'
  | 'paymentProvider';

type FieldErrors = Partial<Record<FieldKey, boolean>>;
type PaymentTiming = NonNullable<ShipmentCreatePayload['payment_timing']>;
type PaymentMethod = NonNullable<ShipmentCreatePayload['payment_method']>;
type PaymentProvider = NonNullable<ShipmentCreatePayload['payment_provider']>;

type ToastState = {
  message: string;
  type: 'success' | 'info' | 'error';
};

type RecipientHintState = 'idle' | 'checking' | 'registered' | 'unregistered' | 'error';

type ValidationResult = {
  valid: boolean;
  labels: string[];
  errors: FieldErrors;
  deliveryError: DeliveryDateError;
  focusSelector?: string;
};

type PreviousShipmentsState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  shipments: VisibleShipment[];
  error?: string;
};

const TOTAL_STEPS = 5;
const STEP_NUMBERS: Step[] = [1, 2, 3, 4, 5];

const STEP_FIELDS: Record<Step, FieldKey[]> = {
  1: ['originAddress', 'senderName', 'senderPhone'],
  2: ['description', 'weight', 'declaredValue'],
  3: [
    'destinationAddress',
    'recipientName',
    'recipientPhone',
    'recipientEmail',
    'deliveryDate',
    'deliveryHour',
    'deliveryMinute',
    'deliveryMeridiem',
  ],
  4: [],
  5: ['paymentTiming', 'paymentMethod', 'paymentProvider'],
};

const IDLE_RECIPIENT_HINT = 'Validaremos si el correo pertenece a un receptor registrado.';
const REGISTERED_RECIPIENT_HINT = (name: string) => `Receptor registrado: ${name}. Completamos sus datos de entrega.`;
const UNREGISTERED_RECIPIENT_HINT = 'Correo sin cuenta de receptor: el envío se marcará como “Receptor no registrado” y el transportista entregará a un tercero.';
const RECIPIENT_LOOKUP_ERROR_HINT = 'No pudimos validar el correo ahora. Puedes continuar; se verificará al crear el envío.';

function toNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number.parseFloat(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDeclaredValue(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 12);
  return digits ? `$ ${Number(digits).toLocaleString('es-CO')}` : '';
}

function parseDeclaredValue(value: string): number | null {
  const digits = value.replace(/\D/g, '');
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function toShipmentAddress(value: AddressValue): ShipmentAddressInput {
  return {
    country_code: 'CO',
    department: value.departamento,
    city: value.ciudad,
    address_line: value.direccion,
  };
}

function buildAddressInitialValue(
  formattedAddress: string,
  data: AddressValue | null,
): Partial<AddressValue> {
  if (data) {
    return {
      departamento: data.departamento,
      ciudad: data.ciudad,
      direccion: data.direccion,
      indicacion: data.indicacion,
    };
  }
  const parts = formattedAddress.split(',').map(part => part.trim()).filter(Boolean);
  if (parts.length === 3 && COLOMBIA_DEPARTMENTS[parts[2]]) {
    return {
      direccion: parts[0],
      ciudad: parts[1],
      departamento: parts[2],
    };
  }
  return { direccion: formattedAddress.trim() };
}

function structuredAddressMatches(text: string, data: AddressValue | null): boolean {
  if (!hasCompleteAddress(data)) return false;
  return formatAddressValue(data) === text.trim();
}

function focusSelectorForField(key: FieldKey): string {
  if (key === 'paymentTiming') return 'input[name="paymentTiming"]';
  if (key === 'paymentMethod') return 'input[name="paymentMethod"]';
  if (key === 'paymentProvider') return '#transferProviders';
  return `#${key}`;
}

function PackageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function MapPinIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  );
}

function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function FileTextIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function DollarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  );
}

function SectionHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="section-header">
      <div className="section-header-copy">
        <div className="section-title">{title}</div>
        {subtitle && <div className="section-subtitle">{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

export default function CreacionSolicitudEntregaPage({
  embedded = false,
  cargoNature = 'Paquetería',
  variant = cargoNature === 'Carga Pesada' ? 'carga' : 'paquete',
}: Props) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const uploadFilesRef = useRef<UploadFilesHandle>(null);
  const toastTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const recipientEmailTouchedRef = useRef(false);
  const skipRecipientAutofillRef = useRef(false);

  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [description, setDescription] = useState('');
  const [weight, setWeight] = useState('');
  const [declaredValue, setDeclaredValue] = useState('');
  const [length, setLength] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [distanceKm, setDistanceKm] = useState('');

  const [originAddress, setOriginAddress] = useState('');
  const [originAddressData, setOriginAddressData] = useState<AddressValue | null>(null);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState(() => getSession()?.user.email || '');
  const [senderPhone, setSenderPhone] = useState('');

  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationAddressData, setDestinationAddressData] = useState<AddressValue | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientHint, setRecipientHint] = useState<{ state: RecipientHintState; message: string }>({
    state: 'idle',
    message: IDLE_RECIPIENT_HINT,
  });

  const [delivery, setDelivery] = useState<DeliveryDateValue>(EMPTY_DELIVERY_DATE);
  const [deliveryError, setDeliveryError] = useState<DeliveryDateError>('');

  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>('contra_entrega');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider | ''>('');
  const [paymentObservation, setPaymentObservation] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningLabels, setWarningLabels] = useState<string[]>([]);
  const [weightLimitOpen, setWeightLimitOpen] = useState(false);
  const [addressTarget, setAddressTarget] = useState<AddressTarget | null>(null);
  const [addressStandardWarningTarget, setAddressStandardWarningTarget] = useState<AddressTarget | null>(null);

  const [previousOpen, setPreviousOpen] = useState(false);
  const [previous, setPrevious] = useState<PreviousShipmentsState>({ status: 'idle', shipments: [] });

  const [carriers, setCarriers] = useState<CarrierOption[]>([]);
  const [carrierStatus, setCarrierStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [preferredCarrierId, setPreferredCarrierId] = useState('');

  const [toast, setToast] = useState<ToastState | null>(null);
  const [geofenceError, setGeofenceError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdShipment, setCreatedShipment] = useState<VisibleShipment | null>(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [trustCircleOpen, setTrustCircleOpen] = useState(false);
  const pendingTrustCircleRef = useRef<{
    payload: ShipmentCreatePayload;
    attachments: ShipmentAttachmentUpload[];
  } | null>(null);

  const chatbotCreationType = variant === 'carga' ? 'cargo_single' : 'single_package';
  useRegisterChatbotContext(
    confirmationOpen
      ? getCreationPublishContext(chatbotCreationType)
      : getCreationStepContext(chatbotCreationType, currentStep),
  );

  useEffect(() => {
    clearFocusedChatbotControl();
    return () => clearFocusedChatbotControl();
  }, [currentStep, confirmationOpen]);

  const isCargo = variant === 'carga';
  const packageSingular = isCargo ? 'la carga' : 'el paquete';
  const packageInformationTitle = isCargo ? '[Información de la Carga]' : '[Información del Paquete]';
  const stepLabels: ReactNode[] = [
    <>Datos del<br />Remitente</>,
    isCargo ? <>Datos de la<br />Carga</> : <>Datos del<br />Paquete</>,
    <>Datos del<br />Destinatario</>,
    <>Adjuntos<br />Envío</>,
    <>Pago<br />Flete</>,
  ];

  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (embedded) return;
    document.body.classList.add('creation-request-page');
    return () => document.body.classList.remove('creation-request-page');
  }, [embedded]);

  useEffect(() => {
    const session = getSession();
    if (!session) return;
    let cancelled = false;

    setSenderName(previousName => previousName.trim() ? previousName : session.user.name || '');
    setSenderEmail(profileEmail => profileEmail || session.user.email || '');

    creacionsolicitudentregaService
      .getProfile(session)
      .then(profile => {
        if (cancelled) return;
        setSenderName(previousName => previousName.trim() ? previousName : profile.name || '');
        setSenderEmail(profile.email || session.user.email || '');
        setSenderPhone(previousPhone => previousPhone.trim() ? previousPhone : sanitizePhoneInput(profile.phone));
        const profileAddress = profile.address || '';
        const profileAddressData = parseAddressValue(profileAddress);
        setOriginAddress(previousAddress => previousAddress.trim() ? previousAddress : profileAddress);
        setOriginAddressData(previousData => (
          previousData ?? (profileAddressData && structuredAddressMatches(profileAddress, profileAddressData)
            ? profileAddressData
            : null)
        ));
      })
      .catch(() => {
        // Sin perfil disponible se conserva lo que haya en la sesión.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const session = getSession();
    if (!session) return;
    let cancelled = false;

    setCarrierStatus('loading');
    creacionsolicitudentregaService
      .listCarriers(session)
      .then(rows => {
        if (cancelled) return;
        setCarriers(rows);
        setCarrierStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setCarrierStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const email = recipientEmail.trim().toLowerCase();
    if (!email) {
      setRecipientHint({
        state: 'idle',
        message: recipientEmailTouchedRef.current
          ? 'Ingresa el correo del destinatario para validarlo.'
          : IDLE_RECIPIENT_HINT,
      });
      return;
    }
    if (!isValidEmail(email)) {
      setRecipientHint({ state: 'error', message: 'Ingresa un correo electrónico válido.' });
      return;
    }

    let cancelled = false;
    setRecipientHint({ state: 'checking', message: 'Verificando si el correo está registrado…' });
    const timer = window.setTimeout(async () => {
      const session = getSession();
      if (!session) {
        if (!cancelled) setRecipientHint({ state: 'error', message: RECIPIENT_LOOKUP_ERROR_HINT });
        return;
      }
      try {
        const result = await creacionsolicitudentregaService.lookupRecipient(session, email);
        if (cancelled) return;
        if (result.registered) {
          setRecipientHint({
            state: 'registered',
            message: REGISTERED_RECIPIENT_HINT(result.name || email),
          });
          const skipAutofill = skipRecipientAutofillRef.current;
          skipRecipientAutofillRef.current = false;
          if (!skipAutofill) {
            if (result.name) setRecipientName(result.name);
            if (result.phone) setRecipientPhone(sanitizePhoneInput(result.phone));
            if (result.address) {
              setDestinationAddress(result.address);
              setDestinationAddressData(parseAddressValue(result.address));
            }
            clearFieldErrors('destinationAddress', 'recipientName', 'recipientPhone');
          }
        } else {
          setRecipientHint({ state: 'unregistered', message: UNREGISTERED_RECIPIENT_HINT });
        }
      } catch {
        if (!cancelled) setRecipientHint({ state: 'error', message: RECIPIENT_LOOKUP_ERROR_HINT });
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [recipientEmail]);

  useEffect(() => {
    if (!warningOpen && !previousOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (warningOpen) {
        setWarningOpen(false);
        setWarningLabels([]);
        return;
      }
      setPreviousOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [warningOpen, previousOpen]);

  useLayoutEffect(() => {
    const field = descriptionRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 220)}px`;
    field.style.overflowY = field.scrollHeight > 220 ? 'auto' : 'hidden';
  }, [description]);

  const clearFieldErrors = (...keys: FieldKey[]) => {
    setFieldErrors(previousErrors => {
      if (!keys.some(key => previousErrors[key])) return previousErrors;
      const next = { ...previousErrors };
      for (const key of keys) delete next[key];
      return next;
    });
  };

  const updateDelivery = (value: DeliveryDateValue) => {
    setDelivery(value);
    setDeliveryError('');
    clearFieldErrors('deliveryDate', 'deliveryHour', 'deliveryMinute', 'deliveryMeridiem');
  };

  const openWarning = (labels: string[]) => {
    setWarningLabels([...new Set(labels)]);
    setWarningOpen(true);
  };

  const addressValueFor = (target: AddressTarget) => (
    target === 'originAddress' ? originAddress : destinationAddress
  );

  const invalidAddressForStep = (step: Step): AddressTarget | null => {
    if (
      step === 1
      && originAddress.trim()
      && (!structuredAddressMatches(originAddress, originAddressData) || !validateAddress(originAddress).isValid)
    ) {
      return 'originAddress';
    }
    if (
      step === 3
      && destinationAddress.trim()
      && (!structuredAddressMatches(destinationAddress, destinationAddressData) || !validateAddress(destinationAddress).isValid)
    ) {
      return 'destinationAddress';
    }
    return null;
  };

  const showAddressStandardWarning = (target: AddressTarget) => {
    setFieldErrors(previous => (previous[target] ? previous : { ...previous, [target]: true }));
    setAddressStandardWarningTarget(target);
  };

  const focusAddressField = (target: AddressTarget) => {
    window.setTimeout(() => {
      formRef.current?.querySelector<HTMLElement>(`#${target}`)?.focus();
    }, 0);
  };

  const closeAddressStandardWarning = () => {
    const target = addressStandardWarningTarget;
    setAddressStandardWarningTarget(null);
    if (target) focusAddressField(target);
  };

  const openAddressValidationFromWarning = () => {
    const target = addressStandardWarningTarget;
    setAddressStandardWarningTarget(null);
    if (target) setAddressTarget(target);
  };

  const checkAddressStandard = (target: AddressTarget): boolean => {
    const value = addressValueFor(target).trim();
    if (!value) return false;
    const data = target === 'originAddress' ? originAddressData : destinationAddressData;
    if (structuredAddressMatches(value, data) && validateAddress(value).isValid) return false;
    showAddressStandardWarning(target);
    return true;
  };

  const focusInvalidField = (selector?: string) => {
    if (!selector) return;
    window.setTimeout(() => {
      const element = formRef.current?.querySelector<HTMLElement>(selector);
      if (!element) return;
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.focus({ preventScroll: true });
    }, 40);
  };

  const scrollFormToTop = () => {
    rootRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateStep = (step: Step): ValidationResult => {
    const result: ValidationResult = {
      valid: true,
      labels: [],
      errors: {},
      deliveryError: '',
    };

    const fail = (key: FieldKey, label: string) => {
      result.valid = false;
      result.errors[key] = true;
      if (!result.labels.includes(label)) result.labels.push(label);
      if (!result.focusSelector) result.focusSelector = focusSelectorForField(key);
    };

    if (step === 2) {
      if (!description.trim()) fail('description', 'Descripción');
      if (!weight.trim() || !Number.isFinite(Number(weight))) fail('weight', 'Peso (kg)');
      if (!declaredValue.trim()) fail('declaredValue', 'Valor Declarado');
    }

    if (step === 1) {
      if (!originAddress.trim()) {
        fail('originAddress', 'Dirección de Origen');
      } else if (!structuredAddressMatches(originAddress, originAddressData) || !validateAddress(originAddress).isValid) {
        fail('originAddress', 'Dirección de Origen (valide ciudad y departamento)');
      }
      if (!senderName.trim()) fail('senderName', 'Contacto del remitente');
      if (!senderPhone.trim()) {
        fail('senderPhone', 'Teléfono del remitente');
      } else if (!isValidPhone(senderPhone)) {
        fail('senderPhone', 'Teléfono del remitente (10 números)');
      }
    }

    if (step === 3) {
      if (!destinationAddress.trim()) {
        fail('destinationAddress', 'Dirección de Destino');
      } else if (!structuredAddressMatches(destinationAddress, destinationAddressData) || !validateAddress(destinationAddress).isValid) {
        fail('destinationAddress', 'Dirección de Destino (valide ciudad y departamento)');
      }
      if (!recipientName.trim()) fail('recipientName', 'Contacto del destinatario');
      if (!recipientPhone.trim()) {
        fail('recipientPhone', 'Teléfono del destinatario');
      } else if (!isValidPhone(recipientPhone)) {
        fail('recipientPhone', 'Teléfono del destinatario (10 números)');
      }
      if (!recipientEmail.trim() || !isValidEmail(recipientEmail)) {
        fail('recipientEmail', 'Correo del destinatario');
      }

      const selectedDelivery = parseDeliveryDateValue(delivery);
      const deliveryInPast = selectedDelivery !== null && selectedDelivery.getTime() < Date.now();
      const deliveryDateTimeValid = selectedDelivery !== null && !deliveryInPast;
      if (!deliveryDateTimeValid) {
        for (const key of ['deliveryDate', 'deliveryHour', 'deliveryMinute', 'deliveryMeridiem'] as FieldKey[]) {
          result.errors[key] = true;
        }
        result.valid = false;
        result.deliveryError = deliveryInPast ? 'past' : 'incomplete';
        result.labels.push(
          deliveryInPast
            ? 'Fecha y Hora de Entrega Deseada (debe ser igual o posterior a la fecha y hora actual)'
            : 'Fecha y Hora de Entrega Deseada',
        );
        if (!result.focusSelector) {
          result.focusSelector = deliveryInPast ? '#deliveryDate' : '#deliveryHour';
        }
      }
    }

    if (step === 5) {
      if (!paymentTiming) fail('paymentTiming', 'Momento del pago');
      if (!paymentMethod) fail('paymentMethod', 'Forma de pago');
      if (paymentMethod === 'transferencia' && !paymentProvider) {
        fail('paymentProvider', 'Plataforma de transferencia');
      }
    }

    return result;
  };

  const applyStepValidation = (step: Step, result: ValidationResult) => {
    setFieldErrors(previousErrors => {
      const next = { ...previousErrors };
      for (const key of STEP_FIELDS[step]) delete next[key];
      for (const key of Object.keys(result.errors) as FieldKey[]) next[key] = true;
      return next;
    });
    if (step === 3) setDeliveryError(result.deliveryError);
  };

  const handleNext = () => {
    if (currentStep === 2 && !isCargo && Number(weight) > 32) {
      setWeightLimitOpen(true);
      return;
    }
    const result = validateStep(currentStep);
    applyStepValidation(currentStep, result);
    if (!result.valid) {
      const invalidAddress = invalidAddressForStep(currentStep);
      if (invalidAddress) {
        showAddressStandardWarning(invalidAddress);
        return;
      }
      openWarning(result.labels);
      focusInvalidField(result.focusSelector);
      return;
    }
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep((currentStep + 1) as Step);
      scrollFormToTop();
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as Step);
      scrollFormToTop();
    }
  };

  const handleAddressValidated = (value: AddressValue) => {
    const target = addressTarget;
    if (!target) return;
    const formatted = formatAddressValue(value);
    if (target === 'originAddress') {
      setOriginAddress(formatted);
      setOriginAddressData(value);
      clearFieldErrors('originAddress');
    } else {
      setDestinationAddress(formatted);
      setDestinationAddressData(value);
      clearFieldErrors('destinationAddress');
    }
    setAddressTarget(null);
    setAddressStandardWarningTarget(null);
    window.setTimeout(() => {
      formRef.current?.querySelector<HTMLElement>(`#${target}`)?.focus();
    }, 0);
  };

  const closeAddressModal = () => {
    const target = addressTarget;
    setAddressTarget(null);
    if (!target) return;
    window.setTimeout(() => {
      formRef.current?.querySelector<HTMLElement>(`#${target}Validate`)?.focus();
    }, 0);
  };

  const openPreviousShipments = async () => {
    setPreviousOpen(true);
    setPrevious({ status: 'loading', shipments: [] });
    const session = getSession();
    if (!session) {
      setPrevious({ status: 'error', shipments: [], error: 'Sesión no disponible' });
      return;
    }
    try {
      const shipments = await creacionsolicitudentregaService.listPreviousShipments(session);
      setPrevious({ status: 'ready', shipments });
    } catch (cause) {
      setPrevious({
        status: 'error',
        shipments: [],
        error: cause instanceof Error ? cause.message : 'No fue posible cargar los envíos.',
      });
    }
  };

  const selectPreviousShipment = (shipment: VisibleShipment) => {
    setDestinationAddress(shipment.destination);
    setDestinationAddressData(parseAddressValue(shipment.destination));
    setRecipientName(shipment.recipient_name);
    if (shipment.recipient_email) {
      recipientEmailTouchedRef.current = true;
      skipRecipientAutofillRef.current = true;
      setRecipientEmail(shipment.recipient_email);
    }
    clearFieldErrors('destinationAddress', 'recipientName', 'recipientEmail');
    setPreviousOpen(false);
    showToast(
      shipment.recipient_email
        ? 'Datos del destinatario completados, incluido el correo'
        : 'Datos del destinatario completados; ingresa el correo manualmente',
      shipment.recipient_email ? 'success' : 'info',
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!isCargo && Number(weight) > 32) {
      setCurrentStep(2);
      setWeightLimitOpen(true);
      return;
    }

    for (const step of STEP_NUMBERS) {
      const result = validateStep(step);
      applyStepValidation(step, result);
      if (!result.valid) {
        setCurrentStep(step);
        const invalidAddress = invalidAddressForStep(step);
        if (invalidAddress) {
          showAddressStandardWarning(invalidAddress);
          return;
        }
        openWarning(result.labels);
        focusInvalidField(result.focusSelector);
        return;
      }
    }

    const parsedDelivery = parseDeliveryDateValue(delivery);
    if (!parsedDelivery) {
      showToast('Selecciona una fecha y hora de entrega válidas', 'error');
      return;
    }
    const parsedWeight = toNumber(weight);
    if (parsedWeight === null) {
      showToast('Ingresa un peso válido', 'error');
      return;
    }

    const payload: ShipmentCreatePayload = {
      description: description.trim(),
      cargo_nature: cargoNature,
      weight_kg: parsedWeight,
      declared_value: parseDeclaredValue(declaredValue),
      declared_value_currency: 'COP',
      origin_address: originAddress.trim(),
      origin_address_data: originAddressData ? toShipmentAddress(originAddressData) : undefined,
      origin_contact: senderName.trim(),
      origin_phone: senderPhone.trim(),
      destination_address: destinationAddress.trim(),
      destination_address_data: destinationAddressData ? toShipmentAddress(destinationAddressData) : undefined,
      destination_contact: recipientName.trim(),
      destination_phone: recipientPhone.trim(),
      destination_email: recipientEmail.trim(),
      dimension_length_cm: toNumber(length),
      dimension_width_cm: toNumber(width),
      dimension_height_cm: toNumber(height),
      distancia_km: distanceKm.trim() ? toNumber(distanceKm) : null,
      delivery_date: delivery.date,
      delivery_datetime: parsedDelivery.toISOString(),
      payment_timing: paymentTiming,
      payment_method: paymentMethod,
      payment_provider: paymentMethod === 'transferencia' ? (paymentProvider || null) : null,
      payment_observation: paymentObservation.trim(),
      preferred_carrier_id: preferredCarrierId || null,
    };

    const attachments: ShipmentAttachmentUpload[] = uploadFilesRef.current?.getAttachments() ?? [];

    await submitShipmentPayload(payload, attachments, false);
  };

  const submitShipmentPayload = async (
    payload: ShipmentCreatePayload,
    attachments: ShipmentAttachmentUpload[],
    confirmOutsideTrustCircle: boolean,
  ) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const session = getSession();
      if (!session) {
        navigate('/login', { replace: true });
        throw new Error('Tu sesión ha expirado. Inicia sesión nuevamente.');
      }

      const requestPayload: ShipmentCreatePayload = confirmOutsideTrustCircle
        ? { ...payload, confirm_outside_trust_circle: true }
        : payload;
      const created = await creacionsolicitudentregaService.createWithAttachments(session, requestPayload, attachments);
      if (!created.idempotent_replay) playLienzoSound();
      setCreatedShipment(created);
      setConfirmationOpen(true);

      if (created.idempotent_replay) {
        showToast('Ya existía una solicitud con estos datos; se reutilizó el envío existente.', 'info');
      }
      if (created.recipient_not_registered) {
        showToast('El envío quedó marcado como “Receptor no registrado”; el transportista deberá entregarlo a un tercero.', 'info');
      }
    } catch (cause) {
      if (cause instanceof RecipientOutsideTrustCircleError) {
        pendingTrustCircleRef.current = { payload, attachments };
        setTrustCircleOpen(true);
        return;
      }
      const message = cause instanceof Error ? cause.message : 'No fue posible crear la solicitud';
      if (/sesión|token|autenticación|401/i.test(message)) {
        clearSession();
        navigate('/login', { replace: true });
      }
      showToast(message, 'error');
      if (/geocerca de entrega|geocodificaci[oó]n|no se encontró la dirección/i.test(message)) {
        setGeofenceError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancelTrustCircle = () => {
    pendingTrustCircleRef.current = null;
    setTrustCircleOpen(false);
  };

  const confirmTrustCircle = async () => {
    const pending = pendingTrustCircleRef.current;
    pendingTrustCircleRef.current = null;
    setTrustCircleOpen(false);
    if (!pending) return;
    await submitShipmentPayload(pending.payload, pending.attachments, true);
  };

  const copyShipmentNumber = async () => {
    const number = createdShipment?.code ?? '';
    try {
      await navigator.clipboard.writeText(number);
      showToast('Número de envío copiado al portapapeles', 'success');
    } catch {
      showToast('No se pudo copiar el número', 'error');
    }
  };

  const acceptConfirmation = () => {
    setConfirmationOpen(false);
    showToast('Solicitud creada correctamente', 'success');
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      if (embedded) {
        window.dispatchEvent(new CustomEvent('close-create-request'));
      } else {
        window.history.back();
      }
    }, 800);
  };

  const warningMessage = warningLabels.length === 1
    ? 'Por favor, completa el siguiente campo obligatorio:'
    : warningLabels.length > 1
      ? 'Por favor, completa los siguientes campos obligatorios:'
      : 'Por favor, completa todos los campos obligatorios antes de continuar.';

  const paymentTimingLabel = paymentTiming === 'pago_recogida' ? 'Pago en recogida' : 'Pago contra entrega';
  const paymentProviderLabel = paymentProvider === 'nequi'
    ? 'NEQUI'
    : paymentProvider === 'daviplata'
      ? 'Daviplata'
      : paymentProvider === 'otros'
        ? 'Otros'
        : '';
  const paymentMethodLabel = paymentMethod === 'transferencia'
    ? `Transferencia${paymentProviderLabel ? ` · ${paymentProviderLabel}` : ''}`
    : 'Efectivo';
  const summaryPayment = `${paymentTimingLabel} · ${paymentMethodLabel}`;
  const summaryValue = parseDeclaredValue(declaredValue);
  const preferredCarrier = carriers.find(carrier => carrier.id === preferredCarrierId) ?? null;

  const resolveCatalogControl = (
    target: EventTarget | null,
  ): { element: HTMLElement; entry: ControlCatalogEntry } | null => {
    if (!(target instanceof Element)) return null;
    const element = target.closest<HTMLElement>('[data-chatbot-control]');
    if (!element || !rootRef.current?.contains(element)) return null;
    const entry = getControlCatalogEntry(element.dataset.chatbotControl);
    return entry ? { element, entry } : null;
  };

  const handleFormFocus = (event: ReactFocusEvent<HTMLFormElement>) => {
    const resolved = resolveCatalogControl(event.target);
    if (resolved) setFocusedChatbotControl(resolved.element, resolved.entry);
  };

  const handleFormBlur = (event: ReactFocusEvent<HTMLFormElement>) => {
    const resolved = resolveCatalogControl(event.target);
    if (resolved) clearFocusedChatbotControl(resolved.element);
  };

  const handlePageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'F1') return;
    const resolved = resolveCatalogControl(event.target);
    if (!resolved) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    openChatbotControlHelp(resolved.entry);
  };

  return (
    <div
      ref={rootRef}
      className={`creation-request-page${embedded ? ' embedded' : ''}`}
      onKeyDown={handlePageKeyDown}
    >
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      {createPortal(
        <div
          className={`toast creation-request-toast ${toast?.type ?? 'info'}${toast ? ' show' : ''}`}
          id="toast"
          role="status"
          aria-live="polite"
        >
          <CheckIcon size={18} />
          <span id="toastMessage">{toast?.message ?? ''}</span>
        </div>,
        document.body,
      )}

      <div
        className={`modal-overlay${previousOpen ? ' active' : ''}`}
        id="modalOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="previousShipmentsTitle"
        aria-hidden={!previousOpen}
        onClick={event => {
          if (event.target === event.currentTarget) setPreviousOpen(false);
        }}
      >
        <div className="modal">
          <div className="modal-header">
            <div className="modal-title" id="previousShipmentsTitle">
              <PackageIcon />
              Envíos Anteriores
            </div>
            <button type="button" className="modal-close" id="modalClose" onClick={() => setPreviousOpen(false)} aria-label="Cerrar envíos anteriores">
              <CloseIcon />
            </button>
          </div>
          <div className="modal-body" id="modalBody">
            {previous.status === 'loading' && (
              <p className="modal-state-message">Cargando envíos anteriores…</p>
            )}
            {previous.status === 'error' && (
              <p className="modal-state-message error">{previous.error}</p>
            )}
            {previous.status === 'ready' && previous.shipments.length === 0 && (
              <p className="modal-state-message">No tienes envíos entregados anteriores.</p>
            )}
            {previous.status === 'ready' && previous.shipments.map(shipment => (
              <div
                key={shipment.id}
                className="shipment-item"
                role="button"
                tabIndex={0}
                onClick={() => selectPreviousShipment(shipment)}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectPreviousShipment(shipment);
                  }
                }}
              >
                <div className="shipment-header">
                  <div className="package-id shipment-id">{shipment.code}</div>
                  <div className="shipment-date">{new Date(shipment.created_at).toLocaleString('es-CO')}</div>
                </div>
                <div className="shipment-details">
                  <div className="shipment-detail">
                    <div>
                      <div className="shipment-detail-label">Origen</div>
                      <div className="shipment-detail-value">{shipment.origin}</div>
                    </div>
                  </div>
                  <div className="shipment-detail">
                    <div>
                      <div className="shipment-detail-label">Destino</div>
                      <div className="shipment-detail-value">{shipment.destination}</div>
                    </div>
                  </div>
                  <div className="shipment-detail">
                    <div>
                      <div className="shipment-detail-label">Remitente</div>
                      <div className="shipment-detail-value">{shipment.sender_name}</div>
                    </div>
                  </div>
                  <div className="shipment-detail">
                    <div>
                      <div className="shipment-detail-label">Destinatario</div>
                      <div className="shipment-detail-value">{shipment.recipient_name}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        className={`modal-overlay${warningOpen ? ' active' : ''}`}
        id="warningOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="warningTitle"
        aria-hidden={!warningOpen}
        onClick={event => {
          if (event.target === event.currentTarget) {
            setWarningOpen(false);
            setWarningLabels([]);
          }
        }}
      >
        <div className="modal warning-modal">
          <div className="modal-header">
            <h3 id="warningTitle">
              <WarningIcon />
              Campos Incompletos
            </h3>
            <button
              type="button"
              className="modal-close"
              id="warningClose"
              aria-label="Cerrar advertencia"
              onClick={() => {
                setWarningOpen(false);
                setWarningLabels([]);
              }}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="modal-body">
            <p id="warningMessage">{warningMessage}</p>
            <ul className="warning-field-list" id="warningMissingFields" hidden={warningLabels.length === 0}>
              {warningLabels.map(label => <li key={label}>{label}</li>)}
            </ul>
          </div>
        </div>
      </div>

      <div
        className={`modal-overlay${weightLimitOpen ? ' active' : ''}`}
        id="weightLimitOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="weightLimitTitle"
        aria-hidden={!weightLimitOpen}
        onClick={event => {
          if (event.target === event.currentTarget) setWeightLimitOpen(false);
        }}
      >
        <div className="modal warning-modal weight-limit-modal">
          <div className="modal-header">
            <h3 id="weightLimitTitle">
              <WarningIcon />
              Límite de peso
            </h3>
            <button
              type="button"
              className="modal-close"
              id="weightLimitClose"
              aria-label="Cerrar aviso de peso"
              onClick={() => setWeightLimitOpen(false)}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="modal-body">
            <p id="weightLimitMessage">
              Paquetes de más de 32 Kg, son considerados como carga, ya no se califican como paquetería, utilice la opción de carga para un viaje.
            </p>
          </div>
        </div>
      </div>

      <div
        className={`modal-overlay${trustCircleOpen ? ' active' : ''}`}
        id="trustCircleOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trustCircleTitle"
        aria-hidden={!trustCircleOpen}
        onClick={event => {
          if (event.target === event.currentTarget) cancelTrustCircle();
        }}
      >
        <div className="modal warning-modal trust-circle-modal">
          <div className="modal-header">
            <h3 id="trustCircleTitle">
              <WarningIcon />
              Círculo de confianza
            </h3>
            <button
              type="button"
              className="modal-close"
              id="trustCircleClose"
              aria-label="Cerrar aviso de círculo de confianza"
              onClick={cancelTrustCircle}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="modal-body">
            <p id="trustCircleMessage">{RECIPIENT_OUTSIDE_TRUST_CIRCLE_MESSAGE}</p>
            <p id="trustCircleQuestion">{RECIPIENT_OUTSIDE_TRUST_CIRCLE_QUESTION}</p>
            <div className="confirmation-actions trust-circle-actions">
              <button type="button" className="btn btn-secondary" id="trustCircleCancelBtn" onClick={cancelTrustCircle}>
                No, cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                id="trustCircleConfirmBtn"
                onClick={() => void confirmTrustCircle()}
                disabled={isSubmitting}
              >
                Sí, crear envío
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`modal-overlay${confirmationOpen ? ' active' : ''}`}
        id="confirmationOverlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmationTitle"
        aria-hidden={!confirmationOpen}
      >
        <div className="modal confirmation-modal">
          <div className="modal-body">
            <div className="confirmation-success-icon">
              <CheckIcon size={44} />
            </div>

            <h2 className="confirmation-title" id="confirmationTitle">¡Solicitud Creada!</h2>

            <div className="shipment-number-box">
              <div className="shipment-number-label">
                Número de Envío:
                <div className="shipment-number-value">
                  <span className="package-id" id="newShipmentNumber">{createdShipment?.code ?? ''}</span>
                  <button type="button" className="copy-btn" id="copyNumberBtn" title="Copiar número" onClick={copyShipmentNumber}>
                    <CopyIcon />
                  </button>
                </div>
              </div>
            </div>

            <div className="confirmation-inline-action">
              <button type="button" className="btn btn-secondary" id="acceptConfirmationInlineBtn" onClick={acceptConfirmation}>
                <HomeIcon />
                <span>Aceptar</span>
              </button>
            </div>

            <div className="confirmation-summary">
              <div className="summary-title">
                <FileTextIcon />
                Resumen del Envío
              </div>
              <div className="summary-grid">
                <div className="summary-item">
                  <div className="summary-item-icon"><MapPinIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Origen</div>
                    <div className="summary-item-value" id="summaryOrigin">{createdShipment?.origin ?? '-'}</div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><MapPinIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Destino</div>
                    <div className="summary-item-value" id="summaryDestination">{createdShipment?.destination ?? '-'}</div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><UserIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Remitente</div>
                    <div className="summary-item-value" id="summarySender">{createdShipment?.sender_name ?? '-'}</div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><UserIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Destinatario</div>
                    <div className="summary-item-value" id="summaryRecipient">{createdShipment?.recipient_name || '-'}</div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><PackageIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Peso</div>
                    <div className="summary-item-value" id="summaryWeight">
                      {createdShipment ? `${createdShipment.weight_kg} kg` : '-'}
                    </div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><DollarIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Valor Declarado</div>
                    <div className="summary-item-value" id="summaryValue">
                      {summaryValue != null ? `$${summaryValue.toLocaleString('es-CO')}` : '-'}
                    </div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><CardIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Pago Flete</div>
                    <div className="summary-item-value" id="summaryPayment">{summaryPayment}</div>
                  </div>
                </div>
                <div className="summary-item">
                  <div className="summary-item-icon"><UserIcon /></div>
                  <div className="summary-item-content">
                    <div className="summary-item-label">Transportador preferente</div>
                    <div className="summary-item-value" id="summaryPreferredCarrier">
                      {preferredCarrier ? preferredCarrier.name : 'Puja abierta'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="confirmation-actions">
              <button type="button" className="btn btn-secondary" id="viewDashboardBtn" onClick={acceptConfirmation}>
                <HomeIcon />
                <span>Aceptar</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container">
        <div className="stepper">
          <div className="step-line">
            <div
              className="step-line-progress"
              id="stepProgress"
              style={{ width: `${((currentStep - 1) / (TOTAL_STEPS - 1)) * 100}%` }}
            />
          </div>
          <div className="stepper-container">
            {stepLabels.map((label, index) => {
              const number = index + 1;
              const completed = currentStep > number;
              const active = currentStep === number;
              return (
                <div
                  key={number}
                  className={`step${active ? ' active' : ''}${completed ? ' completed' : ''}`}
                  data-step={number}
                >
                  <div className="step-circle">{completed ? <CheckIcon size={18} /> : number}</div>
                  <div className="step-label">{label}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="form-card">
          <form
            ref={formRef}
            id="shipmentForm"
            className="app-form"
            noValidate
            onSubmit={handleSubmit}
            onFocus={handleFormFocus}
            onBlur={handleFormBlur}
          >
            <div className={`form-section${currentStep === 2 ? ' active' : ''}`} data-section="2">
              <SectionHeader title={packageInformationTitle} />

              <div className="form-group">
                <FloatingField htmlFor="description" label={<>Descripción <span className="required">*</span></>} multiline>
                  <textarea
                    ref={descriptionRef}
                    className={`form-textarea${fieldErrors.description ? ' error' : ''}`}
                    id="description"
                    name="description"
                    data-chatbot-control="description"
                    rows={1}
                    placeholder="Ej: Caja con documentos y equipos electrónicos"
                    value={description}
                    onChange={event => {
                      setDescription(event.target.value);
                      clearFieldErrors('description');
                    }}
                    required
                  />
                </FloatingField>
              </div>

              <div className="form-row cols-4">
                <div className="form-group">
                  <FloatingField htmlFor="weight" label={<>Peso (kg) <span className="required">*</span></>}>
                    <input
                      type="number"
                      className={`form-input${fieldErrors.weight ? ' error' : ''}`}
                      id="weight"
                      name="weight"
                      data-chatbot-control="weight"
                      placeholder="15.5"
                      step="0.1"
                      value={weight}
                      onChange={event => {
                        const nextWeight = event.target.value;
                        setWeight(nextWeight);
                        clearFieldErrors('weight');
                        if (!isCargo && Number(nextWeight) > 32) {
                          setWeightLimitOpen(true);
                        }
                      }}
                      required
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="length" label="Largo (cm)">
                    <input
                      type="number"
                      className="form-input"
                      id="length"
                      data-chatbot-control="length"
                      step="0.1"
                      placeholder="Ej: 30"
                      value={length}
                      onChange={event => setLength(event.target.value)}
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="width" label="Ancho (cm)">
                    <input
                      type="number"
                      className="form-input"
                      id="width"
                      data-chatbot-control="width"
                      step="0.1"
                      placeholder="Ej: 20"
                      value={width}
                      onChange={event => setWidth(event.target.value)}
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="height" label="Alto (cm)">
                    <input
                      type="number"
                      className="form-input"
                      id="height"
                      data-chatbot-control="height"
                      step="0.1"
                      placeholder="Ej: 15"
                      value={height}
                      onChange={event => setHeight(event.target.value)}
                    />
                  </FloatingField>
                </div>
              </div>

              <div className="form-row cols-2">
                <div className="form-group">
                  <FloatingField htmlFor="declaredValue" label={<>Valor Declarado <span className="required">*</span></>}>
                    <input
                      type="text"
                      className={`form-input${fieldErrors.declaredValue ? ' error' : ''}`}
                      id="declaredValue"
                      name="declaredValue"
                      data-chatbot-control="declaredValue"
                      placeholder="$ 2.500.000"
                      value={declaredValue}
                      onChange={event => {
                        setDeclaredValue(formatDeclaredValue(event.target.value));
                        clearFieldErrors('declaredValue');
                      }}
                      onBlur={() => setDeclaredValue(formatDeclaredValue(declaredValue))}
                      required
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="distanceKm" label="Distancia estimada (km)">
                    <input
                      type="number"
                      className="form-input"
                      id="distanceKm"
                      name="distanceKm"
                      data-chatbot-control="distanceKm"
                      placeholder="Ej: 395"
                      step="0.1"
                      min="0"
                      value={distanceKm}
                      onChange={event => setDistanceKm(event.target.value)}
                    />
                  </FloatingField>
                </div>
              </div>

              <div className="form-group">
                <FloatingField htmlFor="preferredCarrier" label="Transportador preferente (opcional)" alwaysFloat>
                  <select
                    className="form-input"
                    id="preferredCarrier"
                    name="preferredCarrier"
                    data-chatbot-control="preferredCarrier"
                    value={preferredCarrierId}
                    onChange={event => setPreferredCarrierId(event.target.value)}
                    disabled={carrierStatus === 'loading'}
                  >
                    <option value="">Sin preferencia: todos los transportistas pueden pujar</option>
                    {carriers.map(carrier => (
                      <option value={carrier.id} key={carrier.id}>
                        {carrier.name}
                        {carrier.company ? ` · ${carrier.company}` : ''}
                        {carrier.rating_count > 0 ? ` · Calificación ${carrier.rating_avg.toFixed(1)}` : ''}
                      </option>
                    ))}
                  </select>
                </FloatingField>
                <div className="form-hint">
                  {carrierStatus === 'error'
                    ? 'No se pudo cargar la lista de transportadores; el envío quedará abierto a puja.'
                    : carrierStatus === 'loading'
                      ? 'Cargando transportadores…'
                      : carriers.length === 0
                        ? 'Aún no tienes transportadores referidos ni con envíos previos; el envío quedará abierto a puja.'
                        : 'Solo aparecen los transportadores que referiste y los que ya hicieron envíos para ti. Si eliges uno, el envío solo se mostrará a ese transportador para pujar.'}
                </div>
              </div>
            </div>

            <div className={`form-section${currentStep === 1 ? ' active' : ''}`} data-section="1">
              <SectionHeader
                title="Datos del Remitente"
                subtitle={senderEmail ? `Correo: ${senderEmail}` : undefined}
              />

              <div className="form-group">
                <div className="address-field-row">
                  <FloatingField htmlFor="originAddress" label={<>Dirección de Origen <span className="required">*</span></>}>
                    <AddressAbbreviationInput
                      type="text"
                      className={`form-input${fieldErrors.originAddress ? ' error' : ''}`}
                      id="originAddress"
                      name="originAddress"
                      data-chatbot-control="originAddress"
                      placeholder="KR 7 # 45-12, Bogotá D.C."
                      value={originAddress}
                      onChange={event => {
                        setOriginAddress(event.target.value);
                        setOriginAddressData(null);
                        clearFieldErrors('originAddress');
                      }}
                      onBlur={event => {
                        const next = event.relatedTarget as HTMLElement | null;
                        if (next?.id === 'originAddressValidate') return;
                        checkAddressStandard('originAddress');
                      }}
                      required
                    />
                  </FloatingField>
                  <button
                    type="button"
                    className="address-validate-btn"
                    id="originAddressValidate"
                    data-chatbot-control="originAddressValidate"
                    aria-label="Validar dirección de origen"
                    onClick={() => setAddressTarget('originAddress')}
                  >
                    <MapPinIcon />
                    Validar
                  </button>
                </div>
              </div>

              <div className="contact-row">
                <div className="form-group">
                  <FloatingField htmlFor="senderName" label={<>Contacto <span className="required">*</span></>}>
                    <input
                      type="text"
                      className={`form-input${fieldErrors.senderName ? ' error' : ''}`}
                      id="senderName"
                      name="senderName"
                      data-chatbot-control="senderName"
                      placeholder="Juan Pérez"
                      value={senderName}
                      onChange={event => {
                        setSenderName(event.target.value);
                        clearFieldErrors('senderName');
                      }}
                      required
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="senderPhone" label={<>Teléfono <span className="required">*</span></>}>
                    <input
                      type="tel"
                      className={`form-input${fieldErrors.senderPhone ? ' error' : ''}`}
                      id="senderPhone"
                      name="senderPhone"
                      data-chatbot-control="senderPhone"
                      placeholder="3001234567"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={senderPhone}
                      onChange={event => {
                        const value = sanitizePhoneInput(event.target.value);
                        setSenderPhone(value);
                        if (isValidPhone(value)) clearFieldErrors('senderPhone');
                      }}
                      required
                    />
                  </FloatingField>
                </div>
              </div>
            </div>

            <div className={`form-section${currentStep === 3 ? ' active' : ''}`} data-section="3">
              <SectionHeader
                title="Datos del Destinatario"
                action={(
                  <button
                    type="button"
                    className="prev-shipments-btn prev-shipments-icon-btn"
                    id="prevShipmentsBtn"
                    data-chatbot-control="prevShipmentsBtn"
                    onClick={openPreviousShipments}
                    aria-label="Envío Anterior"
                    title="Envío Anterior"
                  >
                    <CopyIcon />
                  </button>
                )}
              />

              <div className="form-group">
                <FloatingField htmlFor="recipientEmail" label={<>Correo del destinatario <span className="required">*</span></>}>
                  <input
                    type="email"
                    className={`form-input${fieldErrors.recipientEmail ? ' error' : ''}`}
                    id="recipientEmail"
                    name="recipientEmail"
                    data-chatbot-control="recipientEmail"
                    placeholder="destinatario@correo.com"
                    value={recipientEmail}
                    onChange={event => {
                      recipientEmailTouchedRef.current = true;
                      skipRecipientAutofillRef.current = false;
                      setRecipientEmail(event.target.value);
                      clearFieldErrors('recipientEmail');
                    }}
                    required
                  />
                </FloatingField>
              </div>
              <div
                className="recipient-lookup-hint"
                id="recipientLookupHint"
                data-state={recipientHint.state}
                role="status"
                aria-live="polite"
              >
                {recipientHint.message}
              </div>

              <div className="form-group">
                <div className="address-field-row">
                  <FloatingField htmlFor="destinationAddress" label={<>Dirección de Destino <span className="required">*</span></>}>
                    <AddressAbbreviationInput
                      type="text"
                      className={`form-input${fieldErrors.destinationAddress ? ' error' : ''}`}
                      id="destinationAddress"
                      name="destinationAddress"
                      data-chatbot-control="destinationAddress"
                      placeholder="Cra 45 # 10-20, Medellín"
                      value={destinationAddress}
                      onChange={event => {
                        setDestinationAddress(event.target.value);
                        setDestinationAddressData(null);
                        clearFieldErrors('destinationAddress');
                      }}
                      onBlur={event => {
                        const next = event.relatedTarget as HTMLElement | null;
                        if (next?.id === 'destinationAddressValidate') return;
                        checkAddressStandard('destinationAddress');
                      }}
                      required
                    />
                  </FloatingField>
                  <button
                    type="button"
                    className="address-validate-btn"
                    id="destinationAddressValidate"
                    data-chatbot-control="destinationAddressValidate"
                    aria-label="Validar dirección de destino"
                    onClick={() => setAddressTarget('destinationAddress')}
                  >
                    <MapPinIcon />
                    <span className="address-validate-text">Validar</span>
                  </button>
                </div>
              </div>

              <div className="contact-row">
                <div className="form-group">
                  <FloatingField htmlFor="recipientName" label={<>Contacto <span className="required">*</span></>}>
                    <input
                      type="text"
                      className={`form-input${fieldErrors.recipientName ? ' error' : ''}`}
                      id="recipientName"
                      name="recipientName"
                      data-chatbot-control="recipientName"
                      placeholder="María Gómez"
                      value={recipientName}
                      onChange={event => {
                        setRecipientName(event.target.value);
                        clearFieldErrors('recipientName');
                      }}
                      required
                    />
                  </FloatingField>
                </div>
                <div className="form-group">
                  <FloatingField htmlFor="recipientPhone" label={<>Teléfono <span className="required">*</span></>}>
                    <input
                      type="tel"
                      className={`form-input${fieldErrors.recipientPhone ? ' error' : ''}`}
                      id="recipientPhone"
                      name="recipientPhone"
                      data-chatbot-control="recipientPhone"
                      placeholder="3109876543"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={recipientPhone}
                      onChange={event => {
                        const value = sanitizePhoneInput(event.target.value);
                        setRecipientPhone(value);
                        if (isValidPhone(value)) clearFieldErrors('recipientPhone');
                      }}
                      required
                    />
                  </FloatingField>
                </div>
              </div>

              <div id="deliveryDateHost">
                <DeliveryDate value={delivery} error={deliveryError} onChange={updateDelivery} />
              </div>
            </div>

            <div className={`form-section${currentStep === 4 ? ' active' : ''}`} data-section="4">
              <div id="uploadFilesHost">
                <UploadFiles ref={uploadFilesRef} floatingLabels />
              </div>
            </div>

            <div className={`form-section${currentStep === 5 ? ' active' : ''}`} data-section="5">
              <SectionHeader title="Pago del Flete" />

              <div className="form-group">
                <label className="form-label">Momento del pago <span className="required">*</span></label>
                <div className="payment-options cols-2">
                  <label className="payment-option">
                    <input
                      type="radio"
                      name="paymentTiming"
                      value="contra_entrega"
                      data-chatbot-control="paymentTiming:contra_entrega"
                      checked={paymentTiming === 'contra_entrega'}
                      onChange={() => {
                        setPaymentTiming('contra_entrega');
                        clearFieldErrors('paymentTiming');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Pago Contra Entrega</span>
                      <span className="payment-option-desc">El pago al transportador lo realiza el receptor al recibir {packageSingular}.</span>
                    </span>
                  </label>
                  <label className="payment-option">
                    <input
                      type="radio"
                      name="paymentTiming"
                      value="pago_recogida"
                      data-chatbot-control="paymentTiming:pago_recogida"
                      checked={paymentTiming === 'pago_recogida'}
                      onChange={() => {
                        setPaymentTiming('pago_recogida');
                        clearFieldErrors('paymentTiming');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Pago Recogida</span>
                      <span className="payment-option-desc">El pago lo realiza el remitente al entregar {packageSingular} al transportador.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Forma de pago <span className="required">*</span></label>
                <div className="payment-options cols-2">
                  <label className="payment-option">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="efectivo"
                      data-chatbot-control="paymentMethod:efectivo"
                      checked={paymentMethod === 'efectivo'}
                      onChange={() => {
                        setPaymentMethod('efectivo');
                        clearFieldErrors('paymentMethod', 'paymentProvider');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Efectivo</span>
                      <span className="payment-option-desc">El pago se entrega en mano al transportador.</span>
                    </span>
                  </label>
                  <label className="payment-option">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="transferencia"
                      data-chatbot-control="paymentMethod:transferencia"
                      checked={paymentMethod === 'transferencia'}
                      onChange={() => {
                        setPaymentMethod('transferencia');
                        clearFieldErrors('paymentMethod');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Transferencia</span>
                      <span className="payment-option-desc">El pago se realiza por medios digitales.</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="form-group" id="transferProviders" hidden={paymentMethod !== 'transferencia'} tabIndex={-1}>
                <label className="form-label">Plataforma de transferencia <span className="required">*</span></label>
                <div className="payment-options cols-3">
                  <label className="payment-option payment-provider-option">
                    <input
                      type="radio"
                      name="paymentProvider"
                      value="nequi"
                      data-chatbot-control="paymentProvider:nequi"
                      checked={paymentProvider === 'nequi'}
                      onChange={() => {
                        setPaymentProvider('nequi');
                        clearFieldErrors('paymentProvider');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">NEQUI</span>
                    </span>
                  </label>
                  <label className="payment-option payment-provider-option">
                    <input
                      type="radio"
                      name="paymentProvider"
                      value="daviplata"
                      data-chatbot-control="paymentProvider:daviplata"
                      checked={paymentProvider === 'daviplata'}
                      onChange={() => {
                        setPaymentProvider('daviplata');
                        clearFieldErrors('paymentProvider');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Daviplata</span>
                    </span>
                  </label>
                  <label className="payment-option payment-provider-option">
                    <input
                      type="radio"
                      name="paymentProvider"
                      value="otros"
                      data-chatbot-control="paymentProvider:otros"
                      checked={paymentProvider === 'otros'}
                      onChange={() => {
                        setPaymentProvider('otros');
                        clearFieldErrors('paymentProvider');
                      }}
                    />
                    <span className="payment-option-body">
                      <span className="payment-option-title">Otros</span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="form-hint">Esta información se comparte con el transportista para coordinar el pago del flete.</div>

              <div className="form-group">
                <FloatingField htmlFor="paymentObservation" label="Observación del pago" multiline>
                  <textarea
                    className="form-textarea"
                    id="paymentObservation"
                    name="paymentObservation"
                    data-chatbot-control="paymentObservation"
                    rows={3}
                    maxLength={1000}
                    placeholder="Ej: Acordar el pago con el transportista al momento de la recogida"
                    value={paymentObservation}
                    onChange={event => setPaymentObservation(event.target.value)}
                  />
                </FloatingField>
                <div className="form-hint">Opcional. Se guardará en la transición de estado del envío.</div>
              </div>
            </div>

            <div className="form-actions">
              {currentStep > 1 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  id="prevBtn"
                  data-chatbot-control="prevBtn"
                  onClick={handlePrevious}
                >
                  <ArrowLeftIcon />
                  <span>Anterior</span>
                </button>
              )}
              {currentStep < TOTAL_STEPS && (
                <button
                  type="button"
                  className="btn btn-primary"
                  id="nextBtn"
                  data-chatbot-control="nextBtn"
                  onClick={handleNext}
                >
                  <span>Continuar</span>
                  <ArrowRightIcon />
                </button>
              )}
              {currentStep === TOTAL_STEPS && (
                <button
                  type="submit"
                  className={`btn btn-primary${isSubmitting ? ' loading' : ''}`}
                  id="submitBtn"
                  data-chatbot-control="submitBtn"
                  disabled={isSubmitting}
                >
                  <span>{isSubmitting ? 'Creando solicitud…' : 'Crear Solicitud'}</span>
                  <CheckIcon size={18} />
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <AddressStandardWarning
        open={addressStandardWarningTarget !== null}
        onClose={closeAddressStandardWarning}
        onCorrect={closeAddressStandardWarning}
        onValidate={openAddressValidationFromWarning}
      />

      <AddressStandardWarning
        open={geofenceError !== null}
        title="Validación de ubicación"
        subtitle="No se pudo validar la dirección de entrega en la geolocalización."
        message={geofenceError ?? ''}
        validateLabel="Entendido"
        onClose={() => setGeofenceError(null)}
        onValidate={() => setGeofenceError(null)}
      />

      {addressTarget !== null && (
        <AddressModal
          open
          targetLabel={addressTarget === 'originAddress' ? 'origen' : 'destino'}
          initialValue={
            addressTarget === 'originAddress'
              ? buildAddressInitialValue(originAddress, originAddressData)
              : buildAddressInitialValue(destinationAddress, destinationAddressData)
          }
          onClose={closeAddressModal}
          onValidated={handleAddressValidated}
        />
      )}
    </div>
  );
}
