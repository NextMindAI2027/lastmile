import { useEffect, useRef, useState, type DragEvent, type FocusEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import UploadFiles, { type UploadFilesHandle } from '../../uploadfiles/components/UploadFiles';
import AddressStandardWarning from '../../address/components/AddressStandardWarning';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import '../../address/components/address-field.css';
import { COLOMBIA_DEPARTMENTS } from '../../address/data/colombia';
import {
  ADDRESS_STANDARD_MESSAGE,
  findDepartmentForCity,
  validateAddress,
} from '../../address/models/address.model';
import Location from '../../location/components/Location';
import type { LocationValue } from '../../location/models/location.model';
import RecipientDetails, { EMPTY_RECIPIENT, type RecipientDraft } from '../components/RecipientDetails';
import {
  appendShippingRouteRecipient,
  createShippingRoute,
  getMyProfile,
  getSession,
  lookupRecipient,
  publishShippingRoute,
  uploadShipmentAttachment,
  type ShipmentAttachmentUpload,
  type ShippingRoutePackageInput,
  type ShippingRouteRecipientInput,
  type VisibleShipment,
} from '../../../services/auth';
import { PHONE_VALIDATION_MESSAGE, isValidPhone, sanitizePhoneInput } from '../../../utils/phone';
import { formatCop, formatCopInput, parseCopInput, splitCopAmount } from '../../../utils/currency';
import FloatingField from '../../../shared/components/FloatingField';
import { playLienzoSound } from '../../../shared/audio/lienzoSound';
import { getCreationStepContext } from '../../chatbot/context';
import { useRegisterChatbotContext } from '../../chatbot/useChatbotContext';
import '../../shippingroute/pages/shippingroute.css';

const STEPS = [
  'DATOS DEL REMITENTE',
  'INFORMACIÓN DE VIAJES',
  'ADJUNTOS ENVÍO',
  'DATOS DEL DESTINATARIO',
  'PAGO DEL FLETE',
];

type PackageDraft = {
  description: string;
  weight: string;
  declaredValue: string;
  viajesIguales: string;
};

const EMPTY_PACKAGE: PackageDraft = {
  description: '',
  weight: '',
  declaredValue: '',
  viajesIguales: '0',
};

type TripRecipient = {
  name: string;
  email: string;
  phone: string;
  department: string;
  city: string;
  address: string;
  distance: string;
};

type RoutePackageDraft = ShippingRoutePackageInput & {
  localId: string;
  attachments: ShipmentAttachmentUpload[];
  scheduledAt: string | null;
  scheduledEndAt: string | null;
  recipient?: TripRecipient;
};

function toNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function formatPreviousDate(value?: string | null) {
  if (!value) return '---';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '---';
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function formatTimeOnly(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
}

function formatScheduledDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

type ScheduleDraft = {
  date: string;
  hour: string;
  minute: string;
  meridiem: '' | 'am' | 'pm';
  recipientName: string;
  recipientEmail: string;
  recipientPhone: string;
  recipientDepartment: string;
  recipientCity: string;
  recipientAddress: string;
  recipientDistance: string;
};

type DeliveryTimeDraft = {
  hour: string;
  minute: string;
  meridiem: '' | 'am' | 'pm';
};

type StandardScheduleDraft = {
  startDate: string;
  endDate: string;
  startTime: DeliveryTimeDraft;
  endTime: DeliveryTimeDraft;
  assignments: Record<string, string>;
};

const EMPTY_SCHEDULE: ScheduleDraft = {
  date: '',
  hour: '',
  minute: '',
  meridiem: '',
  recipientName: '',
  recipientEmail: '',
  recipientPhone: '',
  recipientDepartment: '',
  recipientCity: '',
  recipientAddress: '',
  recipientDistance: '',
};

const EMPTY_STANDARD_SCHEDULE: StandardScheduleDraft = {
  startDate: '',
  endDate: '',
  startTime: { hour: '8', minute: '00', meridiem: 'am' },
  endTime: { hour: '6', minute: '00', meridiem: 'pm' },
  assignments: {},
};

const CALENDAR_WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const CALENDAR_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function todayDateValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function scheduleDraftFromIso(value?: string | null): ScheduleDraft {
  if (!value) return { ...EMPTY_SCHEDULE };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { ...EMPTY_SCHEDULE };
  const hours24 = date.getHours();
  return {
    ...EMPTY_SCHEDULE,
    date: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    hour: String(hours24 % 12 || 12),
    minute: pad2(date.getMinutes()),
    meridiem: hours24 >= 12 ? 'pm' : 'am',
  };
}

function scheduleDateFromDraft(draft: ScheduleDraft): Date | null {
  if (!draft.date || !draft.hour || !draft.minute || !draft.meridiem) return null;
  const [year, month, day] = draft.date.split('-').map(Number);
  const hour12 = Number(draft.hour);
  const minutes = Number(draft.minute);
  if (![year, month, day, hour12, minutes].every(Number.isFinite)) return null;
  if (hour12 < 1 || hour12 > 12 || minutes < 0 || minutes > 59) return null;
  const hours24 = (hour12 % 12) + (draft.meridiem === 'pm' ? 12 : 0);
  const selected = new Date(year, month - 1, day, hours24, minutes, 0, 0);
  if (
    selected.getFullYear() !== year
    || selected.getMonth() !== month - 1
    || selected.getDate() !== day
  ) {
    return null;
  }
  return Number.isNaN(selected.getTime()) ? null : selected;
}

function timeDraftFromDate(value: Date): DeliveryTimeDraft {
  const hours24 = value.getHours();
  return {
    hour: String(hours24 % 12 || 12),
    minute: pad2(value.getMinutes()),
    meridiem: hours24 >= 12 ? 'pm' : 'am',
  };
}

function timeDraftToMinutes(value: DeliveryTimeDraft): number | null {
  if (!value.hour || !value.minute || !value.meridiem) return null;
  const hour12 = Number(value.hour);
  const minutes = Number(value.minute);
  if (!Number.isInteger(hour12) || hour12 < 1 || hour12 > 12) return null;
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null;
  return ((hour12 % 12) + (value.meridiem === 'pm' ? 12 : 0)) * 60 + minutes;
}

function addDaysToDateValue(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatDateOnly(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

type CalendarDay = {
  date: string;
  day: number;
  weekday: number;
  isMonthStart: boolean;
};

function buildCalendarDays(startDate: string, endDate: string): CalendarDay[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const days: CalendarDay[] = [];
  const cursor = new Date(start);
  let previousMonth = -1;
  while (cursor <= end && days.length < 120) {
    const currentMonth = cursor.getMonth();
    days.push({
      date: `${cursor.getFullYear()}-${pad2(currentMonth + 1)}-${pad2(cursor.getDate())}`,
      day: cursor.getDate(),
      weekday: (cursor.getDay() + 6) % 7,
      isMonthStart: currentMonth !== previousMonth,
    });
    previousMonth = currentMonth;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export default function MultipleCargoPage() {
  const navigate = useNavigate();
  const session = getSession();
  const role = String(session?.user?.role || '').trim().toLowerCase();
  const canCreateRoutes = Boolean(session?.user?.is_admin)
    || role === 'admin'
    || role === 'administrador'
    || (role === 'remitente' && session?.user?.usage_type === 'empresarial');
  const packageUploadRef = useRef<UploadFilesHandle>(null);
  const packageSequenceRef = useRef(0);
  const [step, setStep] = useState(1);
  useRegisterChatbotContext(
    canCreateRoutes ? getCreationStepContext('cargo_multiple', step) : null,
  );
  const [sender, setSender] = useState({
    contact: '',
    phone: '',
    department: 'Cundinamarca',
    city: 'Bogotá',
    address: '',
  });
  const [senderEmail, setSenderEmail] = useState('');
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [recipientAddressModalOpen, setRecipientAddressModalOpen] = useState(false);
  const [senderAddressStandardized, setSenderAddressStandardized] = useState(false);
  const [recipientAddressStandardized, setRecipientAddressStandardized] = useState(false);
  const [standardizeWarningOpen, setStandardizeWarningOpen] = useState(false);
  const [standardizeWarningTarget, setStandardizeWarningTarget] = useState<'sender' | 'recipient' | 'schedule' | null>(null);
  const [scheduleAddressModalOpen, setScheduleAddressModalOpen] = useState(false);
  const [originalSenderLocation, setOriginalSenderLocation] = useState({
    department: 'Cundinamarca',
    city: 'Bogotá',
    address: '',
  });
  const [locationConfirmOpen, setLocationConfirmOpen] = useState(false);
  const skipLocationPrompt = useRef(false);
  const [packageDraft, setPackageDraft] = useState<PackageDraft>(EMPTY_PACKAGE);
  const [packages, setPackages] = useState<RoutePackageDraft[]>([]);
  const [sameRecipient, setSameRecipient] = useState(true);
  const [recipient, setRecipient] = useState<RecipientDraft>(EMPTY_RECIPIENT);
  const [payment, setPayment] = useState({
    timing: 'contra_entrega' as 'contra_entrega' | 'pago_recogida',
    method: 'efectivo' as 'efectivo' | 'transferencia',
    provider: 'nequi' as 'nequi' | 'daviplata' | 'otros',
  });
  const [routeId, setRouteId] = useState<string | null>(null);
  const [routeCode, setRouteCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [attachmentPackageId, setAttachmentPackageId] = useState<string | null>(null);
  const [schedulePackageId, setSchedulePackageId] = useState<string | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft>(EMPTY_SCHEDULE);
  const [scheduleError, setScheduleError] = useState('');
  const [standardScheduleOpen, setStandardScheduleOpen] = useState(false);
  const [standardScheduleDraft, setStandardScheduleDraft] = useState<StandardScheduleDraft>(EMPTY_STANDARD_SCHEDULE);
  const [standardScheduleError, setStandardScheduleError] = useState('');
  const [clearStandardConfirmOpen, setClearStandardConfirmOpen] = useState(false);
  const [clearTripsConfirmOpen, setClearTripsConfirmOpen] = useState(false);
  const [standardWarning, setStandardWarning] = useState<{ date: string; localId: string } | null>(null);
  const [standardRecipientTarget, setStandardRecipientTarget] = useState<{ date: string; localId: string } | null>(null);
  const [standardRecipientError, setStandardRecipientError] = useState('');
  const [draggedStandardTripId, setDraggedStandardTripId] = useState<string | null>(null);
  const [dragOverStandardDate, setDragOverStandardDate] = useState<string | null>(null);
  const [packageToRemove, setPackageToRemove] = useState<RoutePackageDraft | null>(null);
  const [askAnotherRecipient, setAskAnotherRecipient] = useState(false);

  const markFieldErrors = (keys: string[]) => {
    if (keys.length === 0) return;
    setFieldErrors(Object.fromEntries(keys.map(key => [key, true])));
  };

  const clearFieldError = (key: string) => {
    setFieldErrors(current => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const fieldClass = (key: string, base = 'form-input') => `${base}${fieldErrors[key] ? ' error' : ''}`;

  useEffect(() => {
    const session = getSession();
    if (!session) return;
    setSenderEmail(session.user.email);
    setSender(current => ({
      ...current,
      contact: session.user.name || current.contact,
    }));
    let cancelled = false;
    getMyProfile(session)
      .then(profile => {
        if (cancelled) return;
        const city = profile.city || 'Bogotá';
        const location = {
          department: findDepartmentForCity(city) || 'Cundinamarca',
          city,
          address: profile.address || '',
        };
        setSender(current => ({
          ...current,
          contact: profile.name || current.contact,
          phone: sanitizePhoneInput(profile.phone || current.phone),
          department: location.department,
          city: location.city,
          address: location.address,
        }));
        setOriginalSenderLocation(location);
        setSenderEmail(profile.email || session.user.email);
      })
      .catch(() => {
        // Se conservan los datos de la sesión si el perfil no está disponible.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSender = (key: keyof typeof sender, value: string) => {
    const errorKeyBySender: Partial<Record<keyof typeof sender, string>> = {
      phone: 'senderPhone',
      address: 'senderAddress',
    };
    const errorKey = errorKeyBySender[key];
    if (errorKey) clearFieldError(errorKey);
    const nextValue = key === 'phone' ? sanitizePhoneInput(value) : value;
    setSender(current => ({ ...current, [key]: nextValue }));
  };
  const updateRecipient = (key: keyof RecipientDraft, value: string) => {
    const errorKeyByRecipient: Partial<Record<keyof RecipientDraft, string>> = {
      name: 'recipientName',
      email: 'recipientEmail',
      phone: 'recipientPhone',
      department: 'recipientDepartment',
      city: 'recipientCity',
      address: 'recipientAddress',
    };
    const errorKey = errorKeyByRecipient[key];
    if (errorKey) clearFieldError(errorKey);
    const nextValue = key === 'phone' ? sanitizePhoneInput(value) : value;
    setRecipient(current => ({ ...current, [key]: nextValue }));
  };
  const updatePackageDraft = (key: keyof PackageDraft, value: string) => {
    const errorKeyByPackage: Partial<Record<keyof PackageDraft, string>> = {
      description: 'packageDescription',
      declaredValue: 'packageDeclaredValue',
      weight: 'packageWeight',
      viajesIguales: 'packageQuantity',
    };
    const errorKey = errorKeyByPackage[key];
    if (errorKey) clearFieldError(errorKey);
    const nextValue = key === 'declaredValue' ? formatCopInput(value) : value;
    setPackageDraft(current => ({ ...current, [key]: nextValue }));
  };

  const addressNeedsStandard = (value: string) => (
    Boolean(value.trim()) && !validateAddress(value).isValid
  );

  const showStandardizeWarning = (target: 'sender' | 'recipient' | 'schedule') => {
    setStandardizeWarningTarget(target);
    setStandardizeWarningOpen(true);
  };

  const closeStandardizeWarning = () => {
    setStandardizeWarningOpen(false);
    setStandardizeWarningTarget(null);
  };

  const focusStandardizeField = (target: 'sender' | 'recipient' | 'schedule' | null) => {
    if (target === 'sender') {
      window.setTimeout(() => document.getElementById('multipleCargoSenderAddress')?.focus(), 0);
    }
    if (target === 'recipient') {
      window.setTimeout(() => {
        const field = document.getElementById('multipleCargoStandardRecipientAddress')
          ?? document.getElementById('multipleCargoRecipientAddress');
        field?.focus();
      }, 0);
    }
    if (target === 'schedule') {
      window.setTimeout(() => document.getElementById('multipleCargoScheduleAddress')?.focus(), 0);
    }
  };

  const closeStandardizeWarningAndFocus = () => {
    const target = standardizeWarningTarget;
    closeStandardizeWarning();
    focusStandardizeField(target);
  };

  const checkSenderAddressStandard = () => {
    if (!addressNeedsStandard(sender.address)) return false;
    markFieldErrors(['senderAddress']);
    showStandardizeWarning('sender');
    return true;
  };

  const checkRecipientAddressStandard = () => {
    if (!addressNeedsStandard(recipient.address)) return false;
    markFieldErrors(['recipientAddress']);
    showStandardizeWarning('recipient');
    return true;
  };

  const checkScheduleAddressStandard = () => {
    if (!addressNeedsStandard(scheduleDraft.recipientAddress)) return false;
    setScheduleError(ADDRESS_STANDARD_MESSAGE);
    showStandardizeWarning('schedule');
    return true;
  };

  const handleSenderAddressValidated = (value: LocationValue) => {
    const nextLocation = {
      department: value.departamento || sender.department,
      city: value.ciudad || sender.city,
      address: value.direccion,
    };
    setSender(current => ({ ...current, ...nextLocation }));
    setOriginalSenderLocation(nextLocation);
    setSenderAddressStandardized(true);
    clearFieldError('senderAddress');
    setAddressModalOpen(false);
  };

  const handleRecipientAddressValidated = (value: LocationValue) => {
    setRecipient(current => ({
      ...current,
      department: value.departamento || current.department,
      city: value.ciudad || current.city,
      address: value.direccion,
    }));
    setRecipientAddressStandardized(true);
    clearFieldError('recipientAddress');
    setRecipientAddressModalOpen(false);
  };

  const handleScheduleAddressValidated = (value: LocationValue) => {
    setScheduleDraft(current => ({
      ...current,
      recipientDepartment: value.departamento,
      recipientCity: value.ciudad,
      recipientAddress: value.direccion,
    }));
    setScheduleError('');
    setScheduleAddressModalOpen(false);
  };

  const locationChanged = () => (
    sender.department.trim() !== originalSenderLocation.department.trim()
    || sender.city.trim() !== originalSenderLocation.city.trim()
    || sender.address.trim() !== originalSenderLocation.address.trim()
  );

  const handleLocationBlur = (event: FocusEvent<HTMLInputElement>) => {
    if (skipLocationPrompt.current) {
      skipLocationPrompt.current = false;
      return;
    }
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.classList.contains('shipping-route-validate')) return;
    if (checkSenderAddressStandard()) return;
    if (locationChanged()) setLocationConfirmOpen(true);
  };

  const confirmLocationChange = () => {
    setOriginalSenderLocation({
      department: sender.department,
      city: sender.city,
      address: sender.address,
    });
    setLocationConfirmOpen(false);
  };

  const cancelLocationChange = () => {
    setSender(current => ({ ...current, ...originalSenderLocation }));
    setLocationConfirmOpen(false);
  };

  const savePackageAttachments = () => {
    const attachments = packageUploadRef.current?.getAttachments() ?? [];
    setPackages(current => current.map(item => (
      item.localId === attachmentPackageId ? { ...item, attachments } : item
    )));
    setAttachmentPackageId(null);
  };

  const attachmentPackage = packages.find(item => item.localId === attachmentPackageId) || null;
  const totalWeightForPreview = toNumber(packageDraft.weight);
  const equalTripsForPreview = Number(packageDraft.viajesIguales);
  const weightPerTripPreview = totalWeightForPreview
    && Number.isInteger(equalTripsForPreview)
    && equalTripsForPreview >= 2
    && equalTripsForPreview <= 10
    ? Number((totalWeightForPreview / equalTripsForPreview).toFixed(2))
    : null;
  const standardCalendarDays = buildCalendarDays(standardScheduleDraft.startDate, standardScheduleDraft.endDate);
  const standardLeadingBlanks = standardCalendarDays[0]?.weekday ?? 0;

  useEffect(() => {
    if (!attachmentPackageId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [attachmentPackageId]);

  const validatePackage = (): string | null => {
    if (!packageDraft.description.trim()) return 'Describe el contenido del viaje.';
    const weight = toNumber(packageDraft.weight);
    if (!weight || weight <= 0) return 'Ingresa un peso total válido para los viajes.';
    return null;
  };

  const addPackage = () => {
    const validation = validatePackage();
    if (validation) {
      const missingFields: string[] = [];
      if (!packageDraft.description.trim()) missingFields.push('packageDescription');
      const weight = toNumber(packageDraft.weight);
      if (!weight || weight <= 0) missingFields.push('packageWeight');
      markFieldErrors(missingFields);
      setError(validation);
      return;
    }
    const quantity = Number(packageDraft.viajesIguales);
    if (!Number.isInteger(quantity) || quantity < 2 || quantity > 10) {
      markFieldErrors(['packageQuantity']);
      setError('El campo Viajes Iguales debe tener un valor entre 2 y 10.');
      return;
    }
    const totalWeight = toNumber(packageDraft.weight) || 0;
    const weightPerTrip = Number((totalWeight / quantity).toFixed(2));
    if (weightPerTrip <= 0) {
      markFieldErrors(['packageWeight']);
      setError('El peso total debe permitir un peso mayor a 0 kg por viaje.');
      return;
    }
    const totalDeclaredValue = parseCopInput(packageDraft.declaredValue);
    const declaredValues = totalDeclaredValue != null
      ? splitCopAmount(totalDeclaredValue, quantity)
      : null;
    const baseDescription = packageDraft.description.trim();
    const basePackage: ShippingRoutePackageInput = {
      description: baseDescription,
      cargo_nature: 'Carga Pesada',
      weight_kg: weightPerTrip,
      declared_value_currency: 'COP',
    };
    const startSequence = packageSequenceRef.current + 1;
    const newPackages = Array.from({ length: quantity }, (_, index) => ({
      ...basePackage,
      declared_value: declaredValues?.[index],
      description: `Viaje Nro. ${startSequence + index} - ${baseDescription}`,
      localId: typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
      attachments: [],
      scheduledAt: null,
      scheduledEndAt: null,
    }));
    packageSequenceRef.current += quantity;
    setPackages(current => [...current, ...newPackages]);
    setFieldErrors({});
    setError('');
  };

  const confirmRemovePackage = () => {
    if (!packageToRemove) return;
    setPackages(current => current.filter(item => item.localId !== packageToRemove.localId));
    setPackageToRemove(null);
  };

  const clearTrips = () => {
    setPackages([]);
    packageSequenceRef.current = 0;
    setPackageDraft(EMPTY_PACKAGE);
    setFieldErrors({});
    setError('');
    setAttachmentPackageId(null);
    setPackageToRemove(null);
    setStandardWarning(null);
    setStandardScheduleError('');
    setClearTripsConfirmOpen(false);
  };

  const updateScheduleDraft = (key: keyof ScheduleDraft, value: string) => {
    const nextValue = key === 'hour' || key === 'minute'
      ? value.replace(/\D/g, '').slice(0, 2)
      : key === 'recipientPhone'
        ? sanitizePhoneInput(value)
        : value;
    setScheduleDraft(current => ({ ...current, [key]: nextValue }));
    setScheduleError('');
  };

  const openSchedule = (localId: string) => {
    const item = packages.find(candidate => candidate.localId === localId);
    const schedule = scheduleDraftFromIso(item?.scheduledAt);
    setScheduleDraft({
      ...schedule,
      recipientName: item?.recipient?.name ?? '',
      recipientEmail: item?.recipient?.email ?? '',
      recipientPhone: item?.recipient?.phone ?? '',
      recipientDepartment: item?.recipient?.department ?? '',
      recipientCity: item?.recipient?.city ?? '',
      recipientAddress: item?.recipient?.address ?? '',
      recipientDistance: item?.recipient?.distance ?? '',
    });
    setSchedulePackageId(localId);
    setScheduleError('');
  };

  const closeSchedule = () => {
    setSchedulePackageId(null);
    setScheduleError('');
  };

  const saveSchedule = async () => {
    if (!schedulePackageId) return;
    const selected = scheduleDateFromDraft(scheduleDraft);
    if (!selected) {
      setScheduleError('Completa la fecha, la hora y a.m./p.m.');
      return;
    }
    if (selected.getTime() < Date.now()) {
      setScheduleError('La fecha y hora de entrega debe ser igual o posterior a la actual.');
      return;
    }
    let tripRecipient: TripRecipient | undefined;
    if (!sameRecipient) {
      const name = scheduleDraft.recipientName.trim();
      const email = scheduleDraft.recipientEmail.trim();
      const phone = scheduleDraft.recipientPhone.trim();
      const department = scheduleDraft.recipientDepartment.trim();
      const city = scheduleDraft.recipientCity.trim();
      const address = scheduleDraft.recipientAddress.trim();
      if (!name) {
        setScheduleError('Ingresa el nombre del destinatario.');
        return;
      }
      if (!email) {
        setScheduleError('Ingresa el correo del destinatario.');
        return;
      }
      if (phone && !isValidPhone(phone)) {
        setScheduleError(PHONE_VALIDATION_MESSAGE);
        return;
      }
      if (!department || !city || !address) {
        setScheduleError('Completa la dirección del destinatario (departamento, ciudad y dirección).');
        return;
      }
      if (!COLOMBIA_DEPARTMENTS[department]?.includes(city)) {
        setScheduleError('Selecciona un departamento y una ciudad válidos.');
        return;
      }
      if (!validateAddress(address).isValid) {
        setScheduleError(ADDRESS_STANDARD_MESSAGE);
        showStandardizeWarning('schedule');
        return;
      }
      tripRecipient = {
        name,
        email,
        phone,
        department,
        city,
        address,
        distance: scheduleDraft.recipientDistance.trim(),
      };
    }
    if (tripRecipient) {
      const lookupError = await lookupRegisteredRecipient(tripRecipient.email);
      if (lookupError) {
        setScheduleError(lookupError);
        return;
      }
    }
    setPackages(current => current.map(item => {
      if (item.localId !== schedulePackageId) return item;
      const existingEnd = item.scheduledEndAt ? new Date(item.scheduledEndAt) : null;
      const keepEnd = existingEnd
        && !Number.isNaN(existingEnd.getTime())
        && existingEnd.getTime() > selected.getTime()
        ? existingEnd.toISOString()
        : null;
      return {
        ...item,
        scheduledAt: selected.toISOString(),
        scheduledEndAt: keepEnd,
        recipient: tripRecipient,
      };
    }));
    setSchedulePackageId(null);
    setScheduleError('');
    setError('');
  };

  const openStandardSchedule = () => {
    if (packages.length === 0) return;
    const scheduledDates = packages
      .map(item => (item.scheduledAt ? scheduleDraftFromIso(item.scheduledAt).date : ''))
      .filter(Boolean)
      .sort();
    const today = todayDateValue();
    const startDate = scheduledDates[0] || today;
    const endDate = scheduledDates[scheduledDates.length - 1]
      || addDaysToDateValue(startDate, Math.max(packages.length - 1, 0));
    const assignments: Record<string, string> = {};
    packages.forEach(item => {
      if (!item.scheduledAt) return;
      const date = scheduleDraftFromIso(item.scheduledAt).date;
      if (date >= startDate && date <= endDate) assignments[item.localId] = date;
    });
    const firstScheduled = packages.find(item => item.scheduledAt);
    let startTime = { ...EMPTY_STANDARD_SCHEDULE.startTime };
    let endTime = { ...EMPTY_STANDARD_SCHEDULE.endTime };
    if (firstScheduled?.scheduledAt) {
      const scheduled = new Date(firstScheduled.scheduledAt);
      if (!Number.isNaN(scheduled.getTime())) startTime = timeDraftFromDate(scheduled);
    }
    if (firstScheduled?.scheduledEndAt) {
      const scheduledEnd = new Date(firstScheduled.scheduledEndAt);
      if (!Number.isNaN(scheduledEnd.getTime())) endTime = timeDraftFromDate(scheduledEnd);
    }
    setStandardScheduleDraft({
      startDate,
      endDate,
      startTime,
      endTime,
      assignments,
    });
    setStandardScheduleError('');
    setStandardWarning(null);
    setStandardScheduleOpen(true);
  };

  const closeStandardSchedule = () => {
    setStandardScheduleOpen(false);
    setStandardScheduleError('');
    setStandardWarning(null);
  };

  const updateStandardRange = (key: 'startDate' | 'endDate', value: string) => {
    setStandardScheduleDraft(current => {
      const next = { ...current, [key]: value };
      if (next.startDate && next.endDate && next.endDate >= next.startDate) {
        const assignments = Object.fromEntries(
          Object.entries(next.assignments).filter(([, date]) => date >= next.startDate && date <= next.endDate),
        );
        return { ...next, assignments };
      }
      return next;
    });
    setStandardScheduleError('');
  };

  const updateStandardTimeDraft = (
    key: 'startTime' | 'endTime',
    field: keyof DeliveryTimeDraft,
    value: string,
  ) => {
    const nextValue = field === 'hour' || field === 'minute'
      ? value.replace(/\D/g, '').slice(0, 2)
      : value;
    setStandardScheduleDraft(current => ({
      ...current,
      [key]: { ...current[key], [field]: nextValue },
    }));
    setStandardScheduleError('');
  };

  const assignStandardTripToDate = (date: string, localId: string) => {
    setStandardScheduleDraft(current => ({
      ...current,
      assignments: { ...current.assignments, [localId]: date },
    }));
    setStandardScheduleError('');
  };

  const openStandardRecipient = (date: string, localId: string) => {
    const item = packages.find(candidate => candidate.localId === localId);
    setRecipient(item?.recipient ? { ...item.recipient } : EMPTY_RECIPIENT);
    setRecipientAddressStandardized(Boolean(item?.recipient));
    setFieldErrors({});
    setStandardRecipientError('');
    setStandardRecipientTarget({ date, localId });
  };

  const closeStandardRecipient = () => {
    setStandardRecipientTarget(null);
    setStandardRecipientError('');
    setRecipient(EMPTY_RECIPIENT);
    setRecipientAddressStandardized(false);
    setFieldErrors({});
  };

  const saveStandardRecipient = () => {
    const target = standardRecipientTarget;
    if (!target) return;
    if (!recipient.name.trim()) {
      setStandardRecipientError('Ingresa el nombre del destinatario.');
      return;
    }
    if (!recipient.email.trim()) {
      setStandardRecipientError('Ingresa el correo del destinatario.');
      return;
    }
    if (recipient.phone.trim() && !isValidPhone(recipient.phone)) {
      setStandardRecipientError(PHONE_VALIDATION_MESSAGE);
      return;
    }
    if (!recipient.department.trim() || !recipient.city.trim() || !recipient.address.trim()) {
      setStandardRecipientError('Completa la dirección del destinatario.');
      return;
    }
    if (!validateAddress(recipient.address).isValid || !recipientAddressStandardized) {
      setStandardRecipientError(ADDRESS_STANDARD_MESSAGE);
      showStandardizeWarning('recipient');
      return;
    }
    const tripRecipient: TripRecipient = {
      name: recipient.name.trim(),
      email: recipient.email.trim().toLowerCase(),
      phone: recipient.phone.trim(),
      department: recipient.department.trim(),
      city: recipient.city.trim(),
      address: recipient.address.trim(),
      distance: recipient.distance.trim(),
    };
    setPackages(current => current.map(item => (
      item.localId === target.localId
        ? { ...item, recipient: tripRecipient }
        : item
    )));
    assignStandardTripToDate(target.date, target.localId);
    setStandardRecipientTarget(null);
    setStandardRecipientError('');
    setRecipient(EMPTY_RECIPIENT);
    setRecipientAddressStandardized(false);
    setFieldErrors({});
    setStandardScheduleError('');
    setError('');
  };

  const proceedStandardAssignment = (date: string, localId: string) => {
    if (!sameRecipient) {
      openStandardRecipient(date, localId);
      return;
    }
    assignStandardTripToDate(date, localId);
  };

  const requestStandardTripForDate = (date: string, localId: string) => {
    if (!localId) return;
    const item = packages.find(candidate => candidate.localId === localId);
    if (standardScheduleDraft.assignments[localId] === date && (sameRecipient || item?.recipient)) return;
    const dateHasTrips = Object.entries(standardScheduleDraft.assignments)
      .some(([tripId, assignedDate]) => assignedDate === date && tripId !== localId);
    if (dateHasTrips) {
      setStandardWarning({ date, localId });
      return;
    }
    proceedStandardAssignment(date, localId);
  };

  const confirmStandardWarning = () => {
    if (!standardWarning) return;
    const warning = standardWarning;
    setStandardWarning(null);
    proceedStandardAssignment(warning.date, warning.localId);
  };

  const handleStandardDragStart = (event: DragEvent<HTMLDivElement>, localId: string) => {
    event.dataTransfer.setData('text/plain', localId);
    event.dataTransfer.effectAllowed = 'move';
    setDraggedStandardTripId(localId);
  };

  const handleStandardDragEnd = () => {
    setDraggedStandardTripId(null);
    setDragOverStandardDate(null);
  };

  const handleStandardDragOver = (event: DragEvent<HTMLDivElement>, date: string) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverStandardDate(current => (current === date ? current : date));
  };

  const handleStandardDragLeave = (event: DragEvent<HTMLDivElement>, date: string) => {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;
    setDragOverStandardDate(current => (current === date ? null : current));
  };

  const handleStandardDrop = (event: DragEvent<HTMLDivElement>, date: string) => {
    event.preventDefault();
    const localId = event.dataTransfer.getData('text/plain') || draggedStandardTripId;
    setDragOverStandardDate(null);
    setDraggedStandardTripId(null);
    if (!localId) return;
    requestStandardTripForDate(date, localId);
  };

  const clearStandardDate = (date: string) => {
    const tripIds = Object.entries(standardScheduleDraft.assignments)
      .filter(([, assignedDate]) => assignedDate === date)
      .map(([localId]) => localId);
    if (tripIds.length === 0) return;
    setStandardScheduleDraft(current => {
      const assignments = { ...current.assignments };
      tripIds.forEach(localId => delete assignments[localId]);
      return { ...current, assignments };
    });
    setPackages(current => current.map(item => (
      tripIds.includes(item.localId)
        ? { ...item, scheduledAt: null, scheduledEndAt: null }
        : item
    )));
    setStandardScheduleError('');
    setError('');
  };

  const clearStandardSchedule = () => {
    setPackages(current => current.map(item => ({ ...item, scheduledAt: null, scheduledEndAt: null })));
    setStandardScheduleDraft(current => ({ ...current, assignments: {} }));
    setClearStandardConfirmOpen(false);
    setStandardWarning(null);
    setStandardScheduleError('');
    setError('');
  };

  const applyStandardSchedule = () => {
    const { startDate, endDate, startTime, endTime, assignments } = standardScheduleDraft;
    if (!startDate || !endDate) {
      setStandardScheduleError('Selecciona la fecha de inicio y la fecha de terminación.');
      return;
    }
    if (endDate < startDate) {
      setStandardScheduleError('La fecha de terminación debe ser igual o posterior a la fecha de inicio.');
      return;
    }
    const startMinutes = timeDraftToMinutes(startTime);
    const endMinutes = timeDraftToMinutes(endTime);
    if (startMinutes === null || endMinutes === null) {
      setStandardScheduleError('Completa la hora de inicio y la hora final.');
      return;
    }
    if (endMinutes <= startMinutes) {
      setStandardScheduleError('La hora final debe ser posterior a la hora de inicio.');
      return;
    }
    if (packages.some(item => !assignments[item.localId])) {
      setStandardScheduleError('Asigna una fecha a todos los viajes.');
      return;
    }
    setPackages(current => current.map(item => {
      const date = assignments[item.localId];
      if (!date) return item;
      const [year, month, day] = date.split('-').map(Number);
      const startHours = Math.floor(startMinutes / 60);
      const startMins = startMinutes % 60;
      const endHours = Math.floor(endMinutes / 60);
      const endMins = endMinutes % 60;
      const scheduledStart = new Date(year, month - 1, day, startHours, startMins, 0, 0);
      const scheduledEnd = new Date(year, month - 1, day, endHours, endMins, 0, 0);
      return {
        ...item,
        scheduledAt: scheduledStart.toISOString(),
        scheduledEndAt: scheduledEnd.toISOString(),
      };
    }));
    setStandardScheduleOpen(false);
    setStandardWarning(null);
    setStandardScheduleError('');
    setError('');
  };

  const applyPreviousShipment = (shipment: VisibleShipment) => {
    const parts = shipment.destination.split(',').map(part => part.trim()).filter(Boolean);
    let addressLine = shipment.destination;
    let city = '';
    let department = '';
    if (parts.length >= 3) {
      addressLine = parts.slice(0, -2).join(', ');
      city = parts[parts.length - 2];
      department = parts[parts.length - 1];
    } else if (parts.length === 2) {
      addressLine = parts[0];
      city = parts[1];
    } else if (parts.length === 1) {
      addressLine = parts[0];
    }
    setRecipient(current => ({
      ...current,
      name: shipment.recipient_name || current.name,
      email: shipment.recipient_email || current.email,
      phone: sanitizePhoneInput(shipment.third_party_recipient_phone || current.phone),
      address: addressLine || current.address,
      city: city || current.city,
      department: department || current.department,
    }));
    setRecipientAddressStandardized(false);
    setFieldErrors({});
  };

  const validateStep = (currentStep: number): boolean => {
    setFieldErrors({});

    if (currentStep === 1) {
      const missingFields: string[] = [];
      const phoneValue = sender.phone.trim();
      const phoneValid = isValidPhone(phoneValue);
      if (!phoneValue || !phoneValid) missingFields.push('senderPhone');
      if (!sender.department.trim() || !sender.city.trim() || !sender.address.trim()) {
        missingFields.push('senderAddress');
      }
      if (missingFields.length > 0) {
        markFieldErrors(missingFields);
        const missingPhone = missingFields.includes('senderPhone');
        const missingAddress = missingFields.includes('senderAddress');
        const phoneInvalid = Boolean(phoneValue) && !phoneValid;
        setError(
          phoneInvalid
            ? PHONE_VALIDATION_MESSAGE
            : missingPhone && missingAddress
              ? 'Completa el teléfono y la dirección de recogida del remitente.'
              : missingPhone
                ? 'Ingresa el teléfono del remitente.'
                : 'Completa la dirección de recogida del remitente.',
        );
        return false;
      }
      if (!validateAddress(sender.address).isValid) {
        markFieldErrors(['senderAddress']);
        showStandardizeWarning('sender');
        return false;
      }
      if (!senderAddressStandardized) {
        markFieldErrors(['senderAddress']);
        showStandardizeWarning('sender');
        return false;
      }
    }
    if (currentStep === 2 && packages.length === 0) {
      const missingFields: string[] = [];
      if (!packageDraft.description.trim()) missingFields.push('packageDescription');
      const weight = toNumber(packageDraft.weight);
      if (!weight || weight <= 0) missingFields.push('packageWeight');
      markFieldErrors(missingFields);
      setError(sameRecipient ? 'Adiciona al menos un viaje para el destinatario.' : 'Adiciona al menos un viaje.');
      return false;
    }
    if (currentStep === 2 && packages.some(item => !item.scheduledAt)) {
      setError('Programa la entrega de todos los viajes.');
      return false;
    }
    if (currentStep === 2 && !sameRecipient && packages.some(item => !item.recipient)) {
      setError('Completa los datos del destinatario de todos los viajes.');
      return false;
    }
    if (currentStep === 2 && !sameRecipient && packages.some(item => (
      item.recipient && !validateAddress(item.recipient.address).isValid
    ))) {
      setError(ADDRESS_STANDARD_MESSAGE);
      return false;
    }
    if (currentStep === 4) {
      const missingFields: string[] = [];
      const recipientPhoneValue = recipient.phone.trim();
      if (!recipient.name.trim()) missingFields.push('recipientName');
      if (!recipient.email.trim()) missingFields.push('recipientEmail');
      if (recipientPhoneValue && !isValidPhone(recipientPhoneValue)) missingFields.push('recipientPhone');
      if (!recipient.department.trim() || !recipient.city.trim() || !recipient.address.trim()) {
        missingFields.push('recipientAddress');
      }
      if (missingFields.length > 0) {
        markFieldErrors(missingFields);
        setError(
          missingFields.includes('recipientName')
            ? 'Ingresa el nombre del destinatario.'
            : missingFields.includes('recipientEmail')
              ? 'Ingresa el correo del destinatario.'
              : missingFields.includes('recipientPhone')
                ? PHONE_VALIDATION_MESSAGE
                : 'Completa la dirección de entrega del destinatario.',
        );
        return false;
      }
      if (!validateAddress(recipient.address).isValid) {
        markFieldErrors(['recipientAddress']);
        showStandardizeWarning('recipient');
        return false;
      }
      if (!recipientAddressStandardized) {
        markFieldErrors(['recipientAddress']);
        showStandardizeWarning('recipient');
        return false;
      }
    }
    if (currentStep === 5 && payment.method === 'transferencia' && !payment.provider) {
      markFieldErrors(['paymentProvider']);
      setError('Selecciona la plataforma de transferencia.');
      return false;
    }
    setError('');
    return true;
  };

  const lookupRegisteredRecipient = async (email: string): Promise<string | null> => {
    const session = getSession();
    if (!session) return 'Tu sesión expiró. Inicia sesión nuevamente.';
    try {
      const result = await lookupRecipient(session, email);
      return result.registered
        ? null
        : `El destinatario ${email} no tiene una cuenta registrada. Todos los destinatarios de una ruta deben estar registrados.`;
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'No fue posible verificar el destinatario.';
    }
  };

  const goNext = async () => {
    if (locationConfirmOpen) return;
    if (!validateStep(step)) return;
    if (step === 1 && locationChanged()) {
      setLocationConfirmOpen(true);
      return;
    }
    if (step === 4) {
      const lookupError = await lookupRegisteredRecipient(recipient.email.trim());
      if (lookupError) {
        setError(lookupError);
        return;
      }
    }
    setFieldErrors({});
    if (step === 3 && !sameRecipient) {
      setStep(5);
      return;
    }
    if (step < STEPS.length) setStep(step + 1);
  };

  const goBack = () => {
    setFieldErrors({});
    setError('');
    if (step > 1) setStep(step === 5 && !sameRecipient ? 3 : step - 1);
  };

  const resetForAnotherRecipient = () => {
    setStep(2);
    setPackages([]);
    packageSequenceRef.current = 0;
    setPackageDraft(EMPTY_PACKAGE);
    setRecipient(EMPTY_RECIPIENT);
    setError('');
  };

  const finishRoute = async () => {
    if (saving) return;
    if (!routeId) {
      setAskAnotherRecipient(false);
      navigate('/app/rutas');
      return;
    }
    const session = getSession();
    if (!session) {
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await publishShippingRoute(session, routeId);
      setAskAnotherRecipient(false);
      navigate('/app/rutas');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible publicar la ruta.');
    } finally {
      setSaving(false);
    }
  };

  const addAnotherRecipient = () => {
    setAskAnotherRecipient(false);
    resetForAnotherRecipient();
  };

  const toPackageInput = (item: RoutePackageDraft, distance?: string): ShippingRoutePackageInput => {
    const { localId, attachments, scheduledAt, scheduledEndAt, recipient: tripRecipient, ...rest } = item;
    return {
      ...rest,
      delivery_datetime: scheduledAt ?? undefined,
      delivery_datetime_end: scheduledEndAt ?? undefined,
      distancia_km: toNumber(distance ?? ''),
    };
  };

  const submitRecipient = async () => {
    if (sameRecipient && !validateStep(4)) {
      setStep(4);
      return;
    }
    if (!validateStep(5)) return;
    const session = getSession();
    if (!session) {
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }

    let recipientsPayload: ShippingRouteRecipientInput[];
    if (sameRecipient) {
      recipientsPayload = [{
        recipient_name: recipient.name.trim(),
        recipient_email: recipient.email.trim().toLowerCase(),
        recipient_phone: recipient.phone.trim(),
        address: {
          country_code: 'CO',
          department: recipient.department.trim(),
          city: recipient.city.trim(),
          address_line: recipient.address.trim(),
        },
        packages: packages.map(item => toPackageInput(item, recipient.distance)),
      }];
    } else {
      const groups = new Map<string, ShippingRouteRecipientInput>();
      for (const item of packages) {
        const tripRecipient = item.recipient;
        if (!tripRecipient) continue;
        const key = [
          tripRecipient.name,
          tripRecipient.email,
          tripRecipient.phone,
          tripRecipient.department,
          tripRecipient.city,
          tripRecipient.address,
        ].join('|').toLowerCase();
        let group = groups.get(key);
        if (!group) {
          group = {
            recipient_name: tripRecipient.name.trim(),
            recipient_email: tripRecipient.email.trim().toLowerCase(),
            recipient_phone: tripRecipient.phone.trim(),
            address: {
              country_code: 'CO',
              department: tripRecipient.department.trim(),
              city: tripRecipient.city.trim(),
              address_line: tripRecipient.address.trim(),
            },
            packages: [],
          };
          groups.set(key, group);
        }
        group.packages.push(toPackageInput(item, tripRecipient.distance));
      }
      recipientsPayload = [...groups.values()];
    }

    setSaving(true);
    setError('');
    try {
      const result = routeId && sameRecipient
        ? await appendShippingRouteRecipient(session, routeId, recipientsPayload[0])
        : await createShippingRoute(session, {
            origin_contact: sender.contact.trim(),
            origin_phone: sender.phone.trim(),
            origin_address: {
              country_code: 'CO',
              department: sender.department.trim(),
              city: sender.city.trim(),
              address_line: sender.address.trim(),
            },
            payment_timing: payment.timing,
            payment_method: payment.method,
            payment_provider: payment.method === 'transferencia' ? payment.provider : null,
            recipients: recipientsPayload,
            publish: !sameRecipient,
          });
      playLienzoSound();
      setRouteId(result.id);
      setRouteCode(result.code);

      const shipmentByDescription = new Map<string, string>();
      result.recipients.forEach(routeRecipient => {
        routeRecipient.packages.forEach(routePackage => {
          shipmentByDescription.set(routePackage.description, routePackage.shipment_id);
        });
      });
      for (const item of packages) {
        const targetShipment = shipmentByDescription.get(item.description);
        if (!targetShipment) continue;
        for (const attachment of item.attachments) {
          try {
            await uploadShipmentAttachment(session, targetShipment, attachment);
          } catch {
            // La ruta ya quedó creada; los adjuntos pueden reintentarse después.
          }
        }
      }

      if (sameRecipient) {
        setAskAnotherRecipient(true);
      } else {
        navigate('/app/rutas');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible guardar la ruta.');
    } finally {
      setSaving(false);
    }
  };

  if (!canCreateRoutes) {
    return (
      <div className="shipping-route-page">
        <header className="shipping-route-header">
          <div>
            <span className="shipping-route-kicker">Creación de rutas</span>
            <h1 className="shipping-route-step-title">Ruta de carga con varios viajes</h1>
          </div>
        </header>
        <div className="shipping-route-empty-card">
          <p>La creación de rutas está disponible solo para usuarios con tipo de uso Empresarial.</p>
          <button type="button" className="shipping-route-primary" onClick={() => navigate('/app/rutas')}>
            Volver a rutas
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="shipping-route-page">
      <header className="shipping-route-header">
        <div>
          <span className="shipping-route-kicker">Ruta de carga con varios viajes</span>
          <h1 className="shipping-route-step-title">{STEPS[step - 1]}</h1>
        </div>
        <div className="shipping-route-header-actions">
          {routeCode && <span className="shipping-route-code">Ruta {routeCode}</span>}
          {step !== 4 && (
            <button type="button" className="shipping-route-link" onClick={() => navigate('/app/rutas')}>
              Ver rutas
            </button>
          )}
        </div>
      </header>

      {error && <p className="shipping-route-error" role="alert">{error}</p>}

      <section className="shipping-route-card">
        {step === 1 && (
          <div className="shipping-route-grid">
            <div className="shipping-route-row shipping-route-row-three">
              <div className="shipping-route-field">
                <span>Contacto del remitente</span>
                <span className="shipping-route-static-value shipping-route-static-value-bordered">{sender.contact || '—'}</span>
              </div>
              <div className="shipping-route-field">
                <span>Correo del remitente</span>
                <span className="shipping-route-static-value shipping-route-static-value-bordered">{senderEmail || '—'}</span>
              </div>
              <FloatingField htmlFor="multipleCargoSenderPhone" label="Teléfono" hasValue={Boolean(sender.phone)} className="shipping-route-field">
                <input id="multipleCargoSenderPhone" className={fieldClass('senderPhone')} type="tel" inputMode="numeric" maxLength={10} value={sender.phone} onChange={event => updateSender('phone', event.target.value)} placeholder="3001234567" />
              </FloatingField>
            </div>
            <div className="shipping-route-section-separator" role="separator" aria-label="Dirección para recogida">
              Dirección para recogida
            </div>
            <div className="shipping-route-sender-address-row">
              <div className="shipping-route-field">
                <span>Departamento</span>
                <span className="shipping-route-static-value shipping-route-static-value-bordered">{sender.department || '—'}</span>
              </div>
              <div className="shipping-route-field">
                <span>Ciudad</span>
                <span className="shipping-route-static-value shipping-route-static-value-bordered">{sender.city || '—'}</span>
              </div>
              <FloatingField htmlFor="multipleCargoSenderAddress" label="Dirección de recogida" hasValue={Boolean(sender.address)} className="shipping-route-field">
                <AddressAbbreviationInput id="multipleCargoSenderAddress" className={fieldClass('senderAddress')} value={sender.address} onChange={event => { updateSender('address', event.target.value); setSenderAddressStandardized(false); }} onBlur={handleLocationBlur} placeholder="Calle 10 # 20-30" />
              </FloatingField>
              <button
                type="button"
                className="shipping-route-validate"
                onMouseDown={() => { skipLocationPrompt.current = true; }}
                onClick={() => { skipLocationPrompt.current = false; setAddressModalOpen(true); }}
              >
                Validar Estándar
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="shipping-route-packages">
            <div className="shipping-route-grid">
              <div className="shipping-route-row shipping-route-row-two">
                <FloatingField htmlFor="multipleCargoPackageDescription" label="Contenido del viaje" hasValue={Boolean(packageDraft.description)} className="shipping-route-field">
                  <input id="multipleCargoPackageDescription" className={fieldClass('packageDescription')} value={packageDraft.description} onChange={event => updatePackageDraft('description', event.target.value)} placeholder="Documentos, repuestos, caja..." />
                </FloatingField>
                <FloatingField htmlFor="multipleCargoPackageDeclaredValue" label="Valor declarado (COP)" hasValue={Boolean(packageDraft.declaredValue)} className="shipping-route-field">
                  <input
                    id="multipleCargoPackageDeclaredValue"
                    className={fieldClass('packageDeclaredValue')}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="$ 2.500.000"
                    value={packageDraft.declaredValue}
                    onChange={event => updatePackageDraft('declaredValue', event.target.value)}
                  />
                </FloatingField>
              </div>
              <div className="shipping-route-package-add-row">
                <div className="shipping-route-field" title="Se fraccionará el peso total en el número de viajes">
                  <FloatingField htmlFor="multipleCargoPackageWeight" label="Peso Total Viajes (Kg)" hasValue={Boolean(packageDraft.weight)}>
                    <input id="multipleCargoPackageWeight" className={fieldClass('packageWeight')} type="number" min="0" step="0.1" value={packageDraft.weight} onChange={event => updatePackageDraft('weight', event.target.value)} />
                  </FloatingField>
                  <span
                    className={`shipping-route-hint${weightPerTripPreview === null ? ' shipping-route-hint-placeholder' : ''}`}
                    aria-hidden={weightPerTripPreview === null}
                  >
                    Peso por viaje: {weightPerTripPreview ?? 0} kg
                  </span>
                </div>
                <FloatingField
                  htmlFor="multipleCargoPackageQuantity"
                  label="Fraccionamiento, N° de viajes"
                  hasValue={Boolean(packageDraft.viajesIguales)}
                  className="shipping-route-field"
                >
                  <input
                    id="multipleCargoPackageQuantity"
                    title="Se fraccionará el peso total en el número de viajes"
                    className={fieldClass('packageQuantity')}
                    type="number"
                    min="0"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    value={packageDraft.viajesIguales}
                    onChange={event => updatePackageDraft('viajesIguales', event.target.value)}
                    placeholder="2 a 10"
                  />
                </FloatingField>
                <button type="button" className="shipping-route-add" onClick={addPackage}>
                  + Adicionar Viaje
                </button>
                <button
                  type="button"
                  className="shipping-route-clear"
                  onClick={() => setClearTripsConfirmOpen(true)}
                  disabled={packages.length === 0}
                >
                  Limpiar Viajes
                </button>
              </div>
              <div className="shipping-route-checkbox-line">
                <label className="shipping-route-checkbox">
                  <input
                    type="checkbox"
                    checked={sameRecipient}
                    onChange={event => setSameRecipient(event.target.checked)}
                  />
                  <span>Los viajes son para un mismo destinatario</span>
                </label>
                <button
                  type="button"
                  className="shipping-route-standard-schedule"
                  onClick={openStandardSchedule}
                  disabled={packages.length === 0}
                  title={packages.length === 0 ? 'Agrega viajes para programarlos' : 'Programación Estándar'}
                >
                  Programación Estándar
                </button>
              </div>
            </div>
            <div className="shipping-route-package-list">
              <h2>{sameRecipient ? 'Viajes de este destinatario' : 'Viajes agregados'}</h2>
              {packages.length === 0 ? (
                <p className="shipping-route-empty">Todavía no has adicionado viajes.</p>
              ) : (
                <ul>
                  {packages.map((item, index) => (
                    <li key={item.localId}>
                      <div>
                        <strong>{item.description}</strong>
                        <span>
                          {[
                            `Fracción de peso: ${item.weight_kg} kg`,
                            item.declared_value != null ? formatCop(item.declared_value) : '',
                            item.attachments.length > 0
                              ? `${item.attachments.length} adjunto${item.attachments.length === 1 ? '' : 's'}`
                              : '',
                          ].filter(Boolean).join(' · ')}
                        </span>
                        <span className="shipping-route-trip-schedule">
                          {item.scheduledAt
                            ? `Fecha programada: ${formatScheduledDate(item.scheduledAt)}`
                            : 'Sin programación'}
                        </span>
                        {item.scheduledAt && (
                          <span className="shipping-route-trip-window">
                            Horario: {formatTimeOnly(item.scheduledAt)}
                            {item.scheduledEndAt ? ` - ${formatTimeOnly(item.scheduledEndAt)}` : ''}
                          </span>
                        )}
                        {!sameRecipient && (
                          <span className="shipping-route-trip-recipient">
                            {item.recipient
                              ? `Destinatario: ${item.recipient.name} · ${item.recipient.city}`
                              : 'Sin destinatario'}
                          </span>
                        )}
                      </div>
                      <div className="shipping-route-package-actions">
                        <button
                          type="button"
                          className="shipping-route-schedule-button"
                          onClick={() => openSchedule(item.localId)}
                          aria-label={`Programar entrega del viaje ${item.description}`}
                          title="Programación"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                            <line x1="16" y1="2" x2="16" y2="6" />
                            <line x1="8" y1="2" x2="8" y2="6" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                          </svg>
                          <span>Programación</span>
                        </button>
                        <button
                          type="button"
                          className="shipping-route-package-attach shipping-route-icon-button"
                          onClick={() => setAttachmentPackageId(item.localId)}
                          aria-label={`Adjuntos del viaje ${item.description}`}
                          title="Adjuntos"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                          </svg>
                          <span className="shipping-route-attach-badge">{item.attachments.length}</span>
                        </button>
                        <button
                          type="button"
                          className="shipping-route-package-remove shipping-route-icon-button"
                          onClick={() => setPackageToRemove(item)}
                          aria-label={`Quitar viaje ${item.description}`}
                          title="Quitar viaje"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="shipping-route-attachments">
            <p>Cada viaje tiene sus propios adjuntos. Puedes gestionarlos aquí o desde la lista de viajes.</p>
            {packages.length === 0 ? (
              <p className="shipping-route-empty">{sameRecipient ? 'No hay viajes en este destinatario.' : 'No hay viajes.'}</p>
            ) : (
              <ul className="shipping-route-attachment-summary">
                {packages.map((item, index) => (
                  <li key={item.localId}>
                    <div className="shipping-route-attachment-info">
                      <strong>Viaje {index + 1} · {item.description}</strong>
                      <dl>
                        <div>
                          <dt>Fracción de peso</dt>
                          <dd>{item.weight_kg} kg</dd>
                        </div>
                        {!sameRecipient && (
                          <div>
                            <dt>Destinatario</dt>
                            <dd>{item.recipient?.name || '—'}</dd>
                          </div>
                        )}
                        <div>
                          <dt>Valor declarado</dt>
                          <dd>{item.declared_value != null ? formatCop(item.declared_value) : '—'}</dd>
                        </div>
                        <div>
                          <dt>Adjuntos</dt>
                          <dd>{item.attachments.length}</dd>
                        </div>
                        <div>
                          <dt>Programación</dt>
                          <dd>
                            {item.scheduledAt
                              ? `${formatPreviousDate(item.scheduledAt)}${item.scheduledEndAt ? ` - ${formatTimeOnly(item.scheduledEndAt)}` : ''}`
                              : 'Sin programación'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <button
                      type="button"
                      className="shipping-route-package-attach shipping-route-icon-button"
                      onClick={() => setAttachmentPackageId(item.localId)}
                      aria-label={`Adjuntos del viaje ${item.description}`}
                      title="Adjuntos"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                      </svg>
                      <span className="shipping-route-attach-badge">{item.attachments.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {step === 4 && (
          <RecipientDetails
            recipient={recipient}
            onRecipientChange={updateRecipient}
            fieldClass={fieldClass}
            onValidateAddress={() => setRecipientAddressModalOpen(true)}
            onAddressEdited={() => setRecipientAddressStandardized(false)}
            onApplyPreviousShipment={applyPreviousShipment}
            onAddressBlur={checkRecipientAddressStandard}
            addressInputId="multipleCargoRecipientAddress"
          />
        )}

        {step === 5 && (
          <div className="shipping-route-payment">
            <fieldset>
              <legend>Momento del pago</legend>
              <label>
                <input type="radio" checked={payment.timing === 'contra_entrega'} onChange={() => setPayment(current => ({ ...current, timing: 'contra_entrega' }))} />
                Pago contra entrega
              </label>
              <label>
                <input type="radio" checked={payment.timing === 'pago_recogida'} onChange={() => setPayment(current => ({ ...current, timing: 'pago_recogida' }))} />
                Pago en la recogida
              </label>
            </fieldset>
            <fieldset>
              <legend>Método de pago</legend>
              <label>
                <input type="radio" checked={payment.method === 'efectivo'} onChange={() => setPayment(current => ({ ...current, method: 'efectivo' }))} />
                Efectivo
              </label>
              <label>
                <input type="radio" checked={payment.method === 'transferencia'} onChange={() => setPayment(current => ({ ...current, method: 'transferencia' }))} />
                Transferencia
              </label>
            </fieldset>
            {payment.method === 'transferencia' && (
              <FloatingField htmlFor="multipleCargoPaymentProvider" label="Plataforma" alwaysFloat className="shipping-route-field">
                <select id="multipleCargoPaymentProvider" className={fieldClass('paymentProvider')} value={payment.provider} onChange={event => { clearFieldError('paymentProvider'); setPayment(current => ({ ...current, provider: event.target.value as typeof payment.provider })); }}>
                  <option value="nequi">Nequi</option>
                  <option value="daviplata">Daviplata</option>
                  <option value="otros">Otros</option>
                </select>
              </FloatingField>
            )}
          </div>
        )}
      </section>

      <footer className="shipping-route-actions">
        <button type="button" className="shipping-route-secondary" onClick={goBack} disabled={step === 1 || saving}>
          Atrás
        </button>
        {step < 5 ? (
          <button type="button" className="shipping-route-primary" onClick={() => void goNext()} disabled={saving}>
            Siguiente
          </button>
        ) : (
          <button type="button" className="shipping-route-primary" onClick={() => void submitRecipient()} disabled={saving}>
            {saving ? 'Guardando…' : sameRecipient ? 'Guardar destinatario' : 'Guardar viajes'}
          </button>
        )}
      </footer>

      <AddressStandardWarning
        open={standardizeWarningOpen}
        onClose={closeStandardizeWarningAndFocus}
        onCorrect={closeStandardizeWarningAndFocus}
        onValidate={() => {
          const target = standardizeWarningTarget;
          closeStandardizeWarning();
          if (target === 'sender') setAddressModalOpen(true);
          if (target === 'recipient') setRecipientAddressModalOpen(true);
          if (target === 'schedule') setScheduleAddressModalOpen(true);
        }}
      />

      {askAnotherRecipient && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) void finishRoute();
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="askAnotherRecipientTitle"
          >
            <h2 id="askAnotherRecipientTitle">Nuevo destinatario</h2>
            <p>¿Desea adicionar destinatario?</p>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={() => void finishRoute()} disabled={saving}>
                No, publicar y finalizar
              </button>
              <button type="button" className="shipping-route-primary" onClick={addAnotherRecipient}>
                Sí, adicionar
              </button>
            </div>
          </section>
        </div>
      )}

      {packageToRemove && (
        <div
          className="uf-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setPackageToRemove(null);
          }}
        >
          <div className="uf-modal" role="dialog" aria-modal="true" aria-labelledby="package-remove-title">
            <div className="uf-modal-header">
              <div className="uf-modal-title danger">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                Confirmar Eliminación
              </div>
              <button type="button" className="uf-modal-close" onClick={() => setPackageToRemove(null)} aria-label="Cerrar">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="uf-modal-body">
              <div className="uf-delete-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                </svg>
              </div>
              <h3 id="package-remove-title">¿Borrar este viaje?</h3>
              <p className="uf-modal-subtitle">
                {sameRecipient
                  ? 'Esta acción quitará el viaje de la lista del destinatario. No podrá deshacerse.'
                  : 'Esta acción quitará el viaje de la lista. No podrá deshacerse.'}
              </p>
              <div className="uf-delete-info">
                <div className="uf-delete-name">
                  <div>
                    <span>Viaje</span>
                    <strong>{packageToRemove.description}</strong>
                  </div>
                </div>
                <div className="uf-delete-meta">
                  <div><span>Fracción de peso</span><strong>{packageToRemove.weight_kg} kg</strong></div>
                  {!sameRecipient && (
                    <div><span>Destinatario</span><strong>{packageToRemove.recipient?.name || '—'}</strong></div>
                  )}
                  <div><span>Valor declarado</span><strong>{packageToRemove.declared_value != null ? formatCop(packageToRemove.declared_value) : '—'}</strong></div>
                  <div><span>Adjuntos</span><strong>{packageToRemove.attachments.length}</strong></div>
                </div>
              </div>
              <div className="uf-delete-warning">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span>El viaje y sus adjuntos se quitarán de esta ruta.</span>
              </div>
            </div>
            <div className="uf-modal-footer">
              <button type="button" className="uf-modal-btn cancel" onClick={() => setPackageToRemove(null)}>Cancelar</button>
              <button type="button" className="uf-modal-btn danger" onClick={confirmRemovePackage}>Sí, borrar viaje</button>
            </div>
          </div>
        </div>
      )}

      {standardScheduleOpen && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeStandardSchedule();
          }}
        >
          <section
            className="shipping-route-modal shipping-route-standard-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="standardScheduleTitle"
          >
            <h2 id="standardScheduleTitle">Programación Estándar</h2>
            <p>Define el rango de fechas y asigna cada viaje a un día del calendario.</p>

            <div className="standard-schedule-range" style={{ marginTop: 16 }}>
              <div className="standard-schedule-start">
                <FloatingField htmlFor="standardScheduleStartDate" label="Fecha de inicio" alwaysFloat className="shipping-route-field">
                  <input
                    id="standardScheduleStartDate"
                    className="form-input"
                    type="date"
                    min={todayDateValue()}
                    value={standardScheduleDraft.startDate}
                    onChange={event => updateStandardRange('startDate', event.target.value)}
                  />
                </FloatingField>
                <div className="standard-schedule-times">
                  <span className="standard-schedule-times-title">Horario de entrega</span>
                  <div className="standard-schedule-time-row">
                    <div className="shipping-route-field">
                      <span className="shipping-route-field-label">Hora de inicio</span>
                      <div className="standard-time-row">
                        <FloatingField htmlFor="standardScheduleStartHour" label="Hora" hasValue={Boolean(standardScheduleDraft.startTime.hour)}>
                          <input
                            id="standardScheduleStartHour"
                            className="form-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            placeholder="HH"
                            value={standardScheduleDraft.startTime.hour}
                            onChange={event => updateStandardTimeDraft('startTime', 'hour', event.target.value)}
                          />
                        </FloatingField>
                        <FloatingField htmlFor="standardScheduleStartMinute" label="Min" hasValue={Boolean(standardScheduleDraft.startTime.minute)}>
                          <input
                            id="standardScheduleStartMinute"
                            className="form-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            placeholder="MM"
                            value={standardScheduleDraft.startTime.minute}
                            onChange={event => updateStandardTimeDraft('startTime', 'minute', event.target.value)}
                          />
                        </FloatingField>
                        <FloatingField htmlFor="standardScheduleStartMeridiem" label="a.m./p.m." alwaysFloat>
                          <select
                            id="standardScheduleStartMeridiem"
                            className="form-input"
                            value={standardScheduleDraft.startTime.meridiem}
                            onChange={event => updateStandardTimeDraft('startTime', 'meridiem', event.target.value)}
                          >
                            <option value="" disabled>--</option>
                            <option value="am">a.m.</option>
                            <option value="pm">p.m.</option>
                          </select>
                        </FloatingField>
                      </div>
                    </div>
                    <div className="shipping-route-field">
                      <span className="shipping-route-field-label">Hora final</span>
                      <div className="standard-time-row">
                        <FloatingField htmlFor="standardScheduleEndHour" label="Hora" hasValue={Boolean(standardScheduleDraft.endTime.hour)}>
                          <input
                            id="standardScheduleEndHour"
                            className="form-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            placeholder="HH"
                            value={standardScheduleDraft.endTime.hour}
                            onChange={event => updateStandardTimeDraft('endTime', 'hour', event.target.value)}
                          />
                        </FloatingField>
                        <FloatingField htmlFor="standardScheduleEndMinute" label="Min" hasValue={Boolean(standardScheduleDraft.endTime.minute)}>
                          <input
                            id="standardScheduleEndMinute"
                            className="form-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            placeholder="MM"
                            value={standardScheduleDraft.endTime.minute}
                            onChange={event => updateStandardTimeDraft('endTime', 'minute', event.target.value)}
                          />
                        </FloatingField>
                        <FloatingField htmlFor="standardScheduleEndMeridiem" label="a.m./p.m." alwaysFloat>
                          <select
                            id="standardScheduleEndMeridiem"
                            className="form-input"
                            value={standardScheduleDraft.endTime.meridiem}
                            onChange={event => updateStandardTimeDraft('endTime', 'meridiem', event.target.value)}
                          >
                            <option value="" disabled>--</option>
                            <option value="am">a.m.</option>
                            <option value="pm">p.m.</option>
                          </select>
                        </FloatingField>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <FloatingField htmlFor="standardScheduleEndDate" label="Fecha de terminación" alwaysFloat className="shipping-route-field">
                <input
                  id="standardScheduleEndDate"
                  className="form-input"
                  type="date"
                  min={standardScheduleDraft.startDate || todayDateValue()}
                  value={standardScheduleDraft.endDate}
                  onChange={event => updateStandardRange('endDate', event.target.value)}
                />
              </FloatingField>
            </div>

            {standardScheduleError && <p className="shipping-route-error" role="alert">{standardScheduleError}</p>}

            <div className="standard-schedule-layout">
              <div className="standard-calendar">
                <div className="standard-calendar-weekdays">
                  {CALENDAR_WEEKDAYS.map(label => <span key={label}>{label}</span>)}
                </div>
                {standardCalendarDays.length === 0 ? (
                  <p className="standard-calendar-empty">Selecciona un rango de fechas válido.</p>
                ) : (
                  <div className="standard-calendar-grid">
                    {Array.from({ length: standardLeadingBlanks }, (_, index) => (
                      <span key={`blank-${index}`} className="standard-calendar-blank" />
                    ))}
                    {standardCalendarDays.map(day => {
                      const assignedTrips = packages.filter(
                        item => standardScheduleDraft.assignments[item.localId] === day.date,
                      );
                      return (
                        <div
                          key={day.date}
                          className={`standard-calendar-day${assignedTrips.length > 0 ? ' has-trips' : ''}${dragOverStandardDate === day.date ? ' drag-over' : ''}`}
                          onDragOver={event => handleStandardDragOver(event, day.date)}
                          onDragLeave={event => handleStandardDragLeave(event, day.date)}
                          onDrop={event => handleStandardDrop(event, day.date)}
                        >
                          <span className="standard-calendar-day-number">{day.day}</span>
                          {day.isMonthStart && (
                            <span className="standard-calendar-month">
                              {CALENDAR_MONTHS[Number(day.date.slice(5, 7)) - 1]}
                            </span>
                          )}
                          {assignedTrips.length > 0 && (
                            <button
                              type="button"
                              className="standard-calendar-remove-date"
                              onClick={() => clearStandardDate(day.date)}
                              aria-label={`Liberar programación del ${formatDateOnly(day.date)}`}
                              title="Borrar programación de esta fecha"
                            >
                              ×
                            </button>
                          )}
                          {assignedTrips.length > 0 && (
                            <span className="standard-calendar-day-chips">
                              {assignedTrips.map(item => {
                                const tripNumber = packages.findIndex(
                                  candidate => candidate.localId === item.localId,
                                ) + 1;
                                return (
                                  <span key={item.localId} className="standard-calendar-chip">
                                    V{tripNumber}
                                  </span>
                                );
                              })}
                            </span>
                          )}
                          {assignedTrips.length === 0 && (
                            <span className="standard-calendar-drop-hint">Arrastra viaje</span>
                          )}
                          {assignedTrips.length > 0 && dragOverStandardDate === day.date && (
                            <span className="standard-calendar-drop-hint">Suelta para agregar</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="standard-schedule-trips">
                <h3>Viajes por programar</h3>
                <p className="standard-schedule-hint">Arrastra cada viaje a una fecha del calendario.</p>
                <ul>
                  {packages.map((item, index) => {
                    const assignedDate = standardScheduleDraft.assignments[item.localId];
                    return (
                      <li key={item.localId}>
                        <div
                          className={`standard-schedule-trip${assignedDate ? ' assigned' : ''}${draggedStandardTripId === item.localId ? ' dragging' : ''}`}
                          draggable
                          onDragStart={event => handleStandardDragStart(event, item.localId)}
                          onDragEnd={handleStandardDragEnd}
                          title="Arrastra este viaje a una fecha"
                        >
                          <span className="standard-schedule-drag-handle" aria-hidden="true">⋮⋮</span>
                          <span className="standard-schedule-trip-name">Viaje {index + 1} · {item.description}</span>
                          <span className="standard-schedule-trip-date">
                            {assignedDate ? formatDateOnly(assignedDate) : 'Sin fecha'}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-clear"
                onClick={() => setClearStandardConfirmOpen(true)}
              >
                Limpiar
              </button>
              <button type="button" className="shipping-route-secondary" onClick={closeStandardSchedule}>Cancelar</button>
              <button type="button" className="shipping-route-primary" onClick={applyStandardSchedule}>
                Aplicar programación
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {clearTripsConfirmOpen && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setClearTripsConfirmOpen(false);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-clear-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clearTripsTitle"
          >
            <h2 id="clearTripsTitle">¿Desea eliminar la lista actual de viajes?</h2>
            <p>Se eliminarán todos los viajes agregados.</p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setClearTripsConfirmOpen(false)}
              >
                Cancelar
              </button>
              <button type="button" className="shipping-route-danger" onClick={clearTrips}>
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {standardWarning && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setStandardWarning(null);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-clear-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="standardWarningTitle"
          >
            <h2 id="standardWarningTitle">Ya existe un viaje para la fecha</h2>
            <p>¿Desea adicionar otro viaje a la misma fecha?</p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setStandardWarning(null)}
              >
                Cancelar
              </button>
              <button type="button" className="shipping-route-primary" onClick={confirmStandardWarning}>
                Sí, adicionar
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {standardRecipientTarget && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeStandardRecipient();
          }}
        >
          <section
            className="shipping-route-modal shipping-route-standard-recipient-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="standardRecipientTitle"
          >
            <h2 id="standardRecipientTitle">Destinatario del viaje</h2>
            <p>Ingresa los datos del destinatario para asignar la fecha.</p>
            <RecipientDetails
              recipient={recipient}
              onRecipientChange={updateRecipient}
              fieldClass={fieldClass}
              onValidateAddress={() => setRecipientAddressModalOpen(true)}
              onAddressEdited={() => setRecipientAddressStandardized(false)}
              onApplyPreviousShipment={applyPreviousShipment}
              onAddressBlur={checkRecipientAddressStandard}
              addressInputId="multipleCargoStandardRecipientAddress"
            />
            {standardRecipientError && (
              <p className="shipping-route-error" role="alert">{standardRecipientError}</p>
            )}
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={closeStandardRecipient}>
                Cancelar
              </button>
              <button type="button" className="shipping-route-primary" onClick={saveStandardRecipient}>
                Guardar y asignar fecha
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {clearStandardConfirmOpen && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setClearStandardConfirmOpen(false);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-clear-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clearStandardTitle"
          >
            <h2 id="clearStandardTitle">¿Desea eliminar la programación?</h2>
            <p>Se borrará la programación de todos los viajes.</p>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={() => setClearStandardConfirmOpen(false)}
              >
                Cancelar
              </button>
              <button type="button" className="shipping-route-danger" onClick={clearStandardSchedule}>
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {schedulePackageId && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeSchedule();
          }}
        >
          <section
            className="shipping-route-modal shipping-route-schedule-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tripScheduleTitle"
          >
            <h2 id="tripScheduleTitle">
              {sameRecipient ? 'Programación del viaje' : 'Programación y destinatario del viaje'}
            </h2>
            <p>
              {sameRecipient
                ? 'Selecciona la fecha y hora de entrega para este viaje.'
                : 'Selecciona la fecha y hora de entrega e ingresa los datos del destinatario.'}
            </p>
            <div className="shipping-route-grid" style={{ marginTop: 16 }}>
              <div className="shipping-route-row shipping-route-row-two">
                <FloatingField htmlFor="tripScheduleDate" label="Fecha" alwaysFloat className="shipping-route-field">
                  <input
                    id="tripScheduleDate"
                    className="form-input"
                    type="date"
                    min={todayDateValue()}
                    value={scheduleDraft.date}
                    onChange={event => updateScheduleDraft('date', event.target.value)}
                  />
                </FloatingField>
                <FloatingField htmlFor="tripScheduleHour" label="Hora (1-12)" hasValue={Boolean(scheduleDraft.hour)} className="shipping-route-field">
                  <input
                    id="tripScheduleHour"
                    className="form-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="HH"
                    value={scheduleDraft.hour}
                    onChange={event => updateScheduleDraft('hour', event.target.value)}
                  />
                </FloatingField>
              </div>
              <div className="shipping-route-row shipping-route-row-two">
                <FloatingField htmlFor="tripScheduleMinute" label="Minutos" hasValue={Boolean(scheduleDraft.minute)} className="shipping-route-field">
                  <input
                    id="tripScheduleMinute"
                    className="form-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="MM"
                    value={scheduleDraft.minute}
                    onChange={event => updateScheduleDraft('minute', event.target.value)}
                  />
                </FloatingField>
                <FloatingField htmlFor="tripScheduleMeridiem" label="a.m./p.m." alwaysFloat className="shipping-route-field">
                  <select
                    id="tripScheduleMeridiem"
                    className="form-input"
                    value={scheduleDraft.meridiem}
                    onChange={event => updateScheduleDraft('meridiem', event.target.value)}
                  >
                    <option value="" disabled>Selecciona</option>
                    <option value="am">a.m.</option>
                    <option value="pm">p.m.</option>
                  </select>
                </FloatingField>
              </div>
            </div>

            {!sameRecipient && (
              <>
                <div className="shipping-route-section-separator" role="separator">
                  Datos del destinatario
                </div>
                <div className="shipping-route-grid">
                  <div className="shipping-route-row shipping-route-row-two">
                    <FloatingField htmlFor="tripScheduleRecipientName" label="Nombre del destinatario" hasValue={Boolean(scheduleDraft.recipientName)} className="shipping-route-field">
                      <input
                        id="tripScheduleRecipientName"
                        className="form-input"
                        value={scheduleDraft.recipientName}
                        onChange={event => updateScheduleDraft('recipientName', event.target.value)}
                        placeholder="Nombre completo"
                      />
                    </FloatingField>
                    <FloatingField htmlFor="tripScheduleRecipientEmail" label="Correo" hasValue={Boolean(scheduleDraft.recipientEmail)} className="shipping-route-field">
                      <input
                        id="tripScheduleRecipientEmail"
                        className="form-input"
                        type="email"
                        value={scheduleDraft.recipientEmail}
                        onChange={event => updateScheduleDraft('recipientEmail', event.target.value)}
                        placeholder="destinatario@correo.com"
                      />
                    </FloatingField>
                  </div>
                  <div className="shipping-route-row shipping-route-row-two">
                    <FloatingField htmlFor="tripScheduleRecipientPhone" label="Teléfono" hasValue={Boolean(scheduleDraft.recipientPhone)} className="shipping-route-field">
                      <input
                        id="tripScheduleRecipientPhone"
                        className="form-input"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={scheduleDraft.recipientPhone}
                        onChange={event => updateScheduleDraft('recipientPhone', event.target.value)}
                        placeholder="3001234567"
                      />
                    </FloatingField>
                    <FloatingField htmlFor="tripScheduleRecipientDistance" label="Distancia (km)" hasValue={Boolean(scheduleDraft.recipientDistance)} className="shipping-route-field">
                      <input
                        id="tripScheduleRecipientDistance"
                        className="form-input"
                        type="number"
                        min="0"
                        step="0.1"
                        value={scheduleDraft.recipientDistance}
                        onChange={event => updateScheduleDraft('recipientDistance', event.target.value)}
                      />
                    </FloatingField>
                  </div>
                  <div className="shipping-route-row shipping-route-row-three">
                    <FloatingField htmlFor="tripScheduleRecipientDepartment" label="Departamento" alwaysFloat className="shipping-route-field">
                      <select
                        id="tripScheduleRecipientDepartment"
                        className="form-input"
                        value={scheduleDraft.recipientDepartment}
                        onChange={event => {
                          const department = event.target.value;
                          setScheduleDraft(current => ({
                            ...current,
                            recipientDepartment: department,
                            recipientCity: '',
                          }));
                          setScheduleError('');
                        }}
                      >
                        <option value="">Selecciona</option>
                        {Object.keys(COLOMBIA_DEPARTMENTS).sort((a, b) => a.localeCompare(b, 'es')).map(department => (
                          <option key={department} value={department}>{department}</option>
                        ))}
                      </select>
                    </FloatingField>
                    <FloatingField htmlFor="tripScheduleRecipientCity" label="Ciudad" alwaysFloat className="shipping-route-field">
                      <select
                        id="tripScheduleRecipientCity"
                        className="form-input"
                        value={scheduleDraft.recipientCity}
                        disabled={!scheduleDraft.recipientDepartment}
                        onChange={event => updateScheduleDraft('recipientCity', event.target.value)}
                      >
                        <option value="">Selecciona</option>
                        {(COLOMBIA_DEPARTMENTS[scheduleDraft.recipientDepartment] ?? [])
                          .slice()
                          .sort((a, b) => a.localeCompare(b, 'es'))
                          .map(city => (
                            <option key={city} value={city}>{city}</option>
                          ))}
                      </select>
                    </FloatingField>
                    <div className="shipping-route-field shipping-route-field-wide">
                      <div className="address-field-row">
                        <FloatingField htmlFor="multipleCargoScheduleAddress" label="Dirección" hasValue={Boolean(scheduleDraft.recipientAddress)}>
                          <AddressAbbreviationInput
                            id="multipleCargoScheduleAddress"
                            className="form-input"
                            value={scheduleDraft.recipientAddress}
                            onChange={event => updateScheduleDraft('recipientAddress', event.target.value)}
                            onBlur={event => {
                              const next = event.relatedTarget as HTMLElement | null;
                              if (next?.classList.contains('address-validate-btn')) return;
                              checkScheduleAddressStandard();
                            }}
                            placeholder="Carrera 45 # 10-20"
                          />
                        </FloatingField>
                        <button
                          type="button"
                          className="address-validate-btn"
                          onClick={() => setScheduleAddressModalOpen(true)}
                        >
                          Validar
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {scheduleError && <p className="shipping-route-error" role="alert">{scheduleError}</p>}
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={closeSchedule}>Cancelar</button>
              <button type="button" className="shipping-route-primary" onClick={() => void saveSchedule()}>Guardar programación</button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {attachmentPackageId && attachmentPackage && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setAttachmentPackageId(null);
          }}
        >
          <section
            className="shipping-route-modal shipping-route-attachment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="packageAttachmentsTitle"
          >
            <h2 id="packageAttachmentsTitle">Adjuntos del viaje</h2>
            <p>{attachmentPackage.description}</p>
            <div className="shipping-route-upload-host">
              <UploadFiles
                key={attachmentPackageId}
                ref={packageUploadRef}
                shipmentCode={routeCode || undefined}
                initialAttachments={attachmentPackage.attachments}
              />
            </div>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={() => setAttachmentPackageId(null)}>
                Cancelar
              </button>
              <button type="button" className="shipping-route-primary" onClick={savePackageAttachments}>
                Listo
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {locationConfirmOpen && (
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) cancelLocationChange();
          }}
        >
          <section
            className="shipping-route-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="locationConfirmTitle"
          >
            <h2 id="locationConfirmTitle">Cambio de dirección</h2>
            <p>La dirección de recogida se ha cambiada, ¿Esta seguro de cambiar la dirección?</p>
            <div className="shipping-route-modal-actions">
              <button type="button" className="shipping-route-secondary" onClick={cancelLocationChange}>
                No, restaurar
              </button>
              <button type="button" className="shipping-route-primary" onClick={confirmLocationChange}>
                Sí, cambiar
              </button>
            </div>
          </section>
        </div>
      )}

      {recipientAddressModalOpen && (
        <Location
          open
          targetLabel="entrega"
          initialValue={{ departamento: recipient.department, ciudad: recipient.city, direccion: recipient.address }}
          onClose={() => setRecipientAddressModalOpen(false)}
          onAccept={handleRecipientAddressValidated}
        />
      )}

      {scheduleAddressModalOpen && (
        <Location
          open
          targetLabel="entrega"
          initialValue={{
            departamento: scheduleDraft.recipientDepartment,
            ciudad: scheduleDraft.recipientCity,
            direccion: scheduleDraft.recipientAddress,
          }}
          onClose={() => setScheduleAddressModalOpen(false)}
          onAccept={handleScheduleAddressValidated}
        />
      )}

      {addressModalOpen && (
        <Location
          open
          targetLabel="recogida"
          initialValue={{ departamento: sender.department, ciudad: sender.city, direccion: sender.address }}
          onClose={() => setAddressModalOpen(false)}
          onAccept={handleSenderAddressValidated}
        />
      )}
    </div>
  );
}
