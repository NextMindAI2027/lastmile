import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import UploadFiles, { type UploadFilesHandle } from '../../uploadfiles/components/UploadFiles';
import AddressStandardWarning from '../../address/components/AddressStandardWarning';
import AddressAbbreviationInput from '../../../shared/components/AddressAbbreviationInput';
import '../../address/components/address-field.css';
import {
  ADDRESS_STANDARD_MESSAGE,
  findDepartmentForCity,
  validateAddress,
} from '../../address/models/address.model';
import Location from '../../location/components/Location';
import type { LocationValue } from '../../location/models/location.model';
import {
  createShippingRoute,
  getMyProfile,
  getSession,
  getVisibleShipments,
  lookupRecipient,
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
import './shippingroute.css';

const STEPS = [
  'DATOS DEL REMITENTE',
  'INFORMACIÓN DE PAQUETES',
  'ADJUNTOS ENVÍO',
  'DATOS DEL DESTINATARIO',
  'PAGO DEL FLETE',
];

type PackageDraft = {
  description: string;
  weight: string;
  length: string;
  width: string;
  height: string;
  declaredValue: string;
  paquetesIguales: string;
};

const EMPTY_PACKAGE: PackageDraft = {
  description: '',
  weight: '',
  length: '',
  width: '',
  height: '',
  declaredValue: '',
  paquetesIguales: '',
};

type RecipientDraft = {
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
  recipient?: RecipientDraft;
};

type RecipientModalTarget = 'shared' | string;

function recipientIdentity(recipient: RecipientDraft): string {
  return [
    recipient.name.trim(),
    recipient.email.trim().toLowerCase(),
    recipient.phone.trim(),
    recipient.department.trim(),
    recipient.city.trim(),
    recipient.address.trim(),
  ].join('|').toLowerCase();
}

const EMPTY_RECIPIENT: RecipientDraft = {
  name: '',
  email: '',
  phone: '',
  department: 'Cundinamarca',
  city: 'Bogotá',
  address: '',
  distance: '',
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

export default function ShippingRoutePage() {
  const navigate = useNavigate();
  const session = getSession();
  const role = String(session?.user?.role || '').trim().toLowerCase();
  const usageType = String(session?.user?.usage_type || '').trim().toLowerCase();
  const isPremium = String(session?.user?.account_type || '').trim().toLowerCase() === 'premium'
    || session?.user?.account_type_id === 2;
  const canCreateRoutes = Boolean(session?.user?.is_admin)
    || role === 'admin'
    || role === 'administrador'
    || (role === 'remitente' && (usageType === 'empresarial' || isPremium));
  const packageUploadRef = useRef<UploadFilesHandle>(null);
  const packageSequenceRef = useRef(0);
  const [step, setStep] = useState(1);
  useRegisterChatbotContext(
    canCreateRoutes ? getCreationStepContext('multi_package', step) : null,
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
  const [standardizeWarningTarget, setStandardizeWarningTarget] = useState<'sender' | 'recipient' | null>(null);
  const [originalSenderLocation, setOriginalSenderLocation] = useState({
    department: 'Cundinamarca',
    city: 'Bogotá',
    address: '',
  });
  const [locationConfirmOpen, setLocationConfirmOpen] = useState(false);
  const skipLocationPrompt = useRef(false);
  const [packageDraft, setPackageDraft] = useState<PackageDraft>(EMPTY_PACKAGE);
  const [packages, setPackages] = useState<RoutePackageDraft[]>([]);
  const [sameRecipient, setSameRecipient] = useState(false);
  const [sharedRecipient, setSharedRecipient] = useState<RecipientDraft | null>(null);
  const [recipient, setRecipient] = useState<RecipientDraft>(EMPTY_RECIPIENT);
  const [recipientModalTarget, setRecipientModalTarget] = useState<RecipientModalTarget | null>(null);
  const [recipientModalError, setRecipientModalError] = useState('');
  const [recipientModalSaving, setRecipientModalSaving] = useState(false);
  const [payment, setPayment] = useState({
    timing: 'contra_entrega' as 'contra_entrega' | 'pago_recogida',
    method: 'efectivo' as 'efectivo' | 'transferencia',
    provider: 'nequi' as 'nequi' | 'daviplata' | 'otros',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [attachmentPackageId, setAttachmentPackageId] = useState<string | null>(null);
  const [packageToRemove, setPackageToRemove] = useState<RoutePackageDraft | null>(null);
  const [previousOpen, setPreviousOpen] = useState(false);
  const [previousShipments, setPreviousShipments] = useState<VisibleShipment[]>([]);
  const [previousLoading, setPreviousLoading] = useState(false);
  const [previousError, setPreviousError] = useState('');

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
      paquetesIguales: 'packageQuantity',
    };
    const errorKey = errorKeyByPackage[key];
    if (errorKey) clearFieldError(errorKey);
    const nextValue = key === 'declaredValue' ? formatCopInput(value) : value;
    setPackageDraft(current => ({ ...current, [key]: nextValue }));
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

  const locationChanged = () => (
    sender.department.trim() !== originalSenderLocation.department.trim()
    || sender.city.trim() !== originalSenderLocation.city.trim()
    || sender.address.trim() !== originalSenderLocation.address.trim()
  );

  const addressNeedsStandard = (value: string) => (
    Boolean(value.trim()) && !validateAddress(value).isValid
  );

  const showStandardizeWarning = (target: 'sender' | 'recipient') => {
    setStandardizeWarningTarget(target);
    setStandardizeWarningOpen(true);
  };

  const closeStandardizeWarning = () => {
    setStandardizeWarningOpen(false);
    setStandardizeWarningTarget(null);
  };

  const focusStandardizeField = (target: 'sender' | 'recipient' | null) => {
    if (target === 'sender') {
      window.setTimeout(() => document.getElementById('shippingRouteSenderAddress')?.focus(), 0);
    }
    if (target === 'recipient') {
      window.setTimeout(() => document.getElementById('shippingRouteRecipientAddress')?.focus(), 0);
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

  const handleRecipientAddressBlur = (event: FocusEvent<HTMLInputElement>) => {
    const next = event.relatedTarget as HTMLElement | null;
    if (next?.classList.contains('shipping-route-validate')) return;
    checkRecipientAddressStandard();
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
  const declaredValueTotalPreview = parseCopInput(packageDraft.declaredValue);
  const equalPackagesPreview = Number(packageDraft.paquetesIguales);
  const declaredValuePerPackagePreview = declaredValueTotalPreview != null
    && Number.isInteger(equalPackagesPreview)
    && equalPackagesPreview >= 1
    && equalPackagesPreview <= 10
    ? splitCopAmount(declaredValueTotalPreview, equalPackagesPreview)[0] ?? null
    : null;

  useEffect(() => {
    if (!attachmentPackageId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [attachmentPackageId]);

  const openRecipientModal = (target: RecipientModalTarget) => {
    const existing = target === 'shared'
      ? sharedRecipient ?? packages.find(item => item.recipient)?.recipient ?? null
      : packages.find(item => item.localId === target)?.recipient ?? null;
    setRecipient(existing ? { ...existing } : { ...EMPTY_RECIPIENT });
    setRecipientAddressStandardized(Boolean(existing));
    setFieldErrors({});
    setRecipientModalError('');
    setRecipientModalTarget(target);
  };

  const closeRecipientModal = () => {
    if (recipientModalSaving) return;
    setRecipientModalTarget(null);
    setRecipientModalError('');
    setFieldErrors({});
  };

  const handleSameRecipientChange = (checked: boolean) => {
    setSameRecipient(checked);
    setError('');
    if (checked) {
      if (packages.length > 0) openRecipientModal('shared');
      return;
    }
    setSharedRecipient(null);
  };

  const validatePackage = (): string | null => {
    if (!packageDraft.description.trim()) return 'Describe el contenido del paquete.';
    const weight = toNumber(packageDraft.weight);
    if (!weight || weight <= 0) return 'Ingresa un peso válido para el paquete.';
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
    const quantity = Number(packageDraft.paquetesIguales);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      markFieldErrors(['packageQuantity']);
      setError('El campo Paquetes Iguales debe tener un valor entre 1 y 10.');
      return;
    }
    const weight = toNumber(packageDraft.weight) || 0;
    const totalDeclaredValue = parseCopInput(packageDraft.declaredValue);
    const declaredValues = totalDeclaredValue != null
      ? splitCopAmount(totalDeclaredValue, quantity)
      : null;
    const baseDescription = packageDraft.description.trim();
    const basePackage: ShippingRoutePackageInput = {
      description: baseDescription,
      weight_kg: weight,
      declared_value_currency: 'COP',
      dimension_length_cm: toNumber(packageDraft.length),
      dimension_width_cm: toNumber(packageDraft.width),
      dimension_height_cm: toNumber(packageDraft.height),
    };
    const startSequence = packageSequenceRef.current + 1;
    const inheritedRecipient = sameRecipient ? sharedRecipient : null;
    const newPackages = Array.from({ length: quantity }, (_, index) => ({
      ...basePackage,
      declared_value: declaredValues?.[index],
      description: `Paquete Nro. ${startSequence + index} - ${baseDescription}`,
      localId: typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
      attachments: [],
      recipient: inheritedRecipient ? { ...inheritedRecipient } : undefined,
    }));
    packageSequenceRef.current += quantity;
    setPackages(current => [...current, ...newPackages]);
    setPackageDraft(EMPTY_PACKAGE);
    setFieldErrors({});
    setError('');
    if (sameRecipient && !inheritedRecipient) {
      setRecipient({ ...EMPTY_RECIPIENT });
      setRecipientAddressStandardized(false);
      setRecipientModalError('');
      setRecipientModalTarget('shared');
    }
  };

  const confirmRemovePackage = () => {
    if (!packageToRemove) return;
    setPackages(current => current.filter(item => item.localId !== packageToRemove.localId));
    setPackageToRemove(null);
  };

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
      setPreviousShipments(rows.filter(row => row.status === 'ENTREGADO' && row.sender_id === session.user.id));
    } catch (cause) {
      setPreviousError(cause instanceof Error ? cause.message : 'No fue posible cargar los envíos anteriores.');
    } finally {
      setPreviousLoading(false);
    }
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
    setRecipientModalError('');
    setPreviousOpen(false);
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
    if (currentStep === 2) {
      if (packages.length === 0) {
        const missingFields: string[] = [];
        if (!packageDraft.description.trim()) missingFields.push('packageDescription');
        const weight = toNumber(packageDraft.weight);
        if (!weight || weight <= 0) missingFields.push('packageWeight');
        markFieldErrors(missingFields);
        setError('Adiciona al menos un paquete.');
        return false;
      }
      if (packages.some(item => !item.recipient)) {
        setError('Adiciona el destinatario a todos los paquetes.');
        return false;
      }
      if (sameRecipient) {
        const firstIdentity = packages[0]?.recipient ? recipientIdentity(packages[0].recipient) : '';
        const allSame = Boolean(firstIdentity) && packages.every(item => (
          item.recipient && recipientIdentity(item.recipient) === firstIdentity
        ));
        if (!allSame) {
          setError('Guarda el destinatario común para todos los paquetes.');
          return false;
        }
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
    setFieldErrors({});
    if (step === 3) {
      setStep(5);
      return;
    }
    if (step < STEPS.length) setStep(step + 1);
  };

  const goBack = () => {
    setFieldErrors({});
    setError('');
    if (step === 5) {
      setStep(3);
      return;
    }
    if (step > 1) setStep(step - 1);
  };

  const saveRecipientModal = async () => {
    if (!recipientModalTarget || recipientModalSaving) return;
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
      setRecipientModalError(
        missingFields.includes('recipientName')
          ? 'Ingresa el nombre del destinatario.'
          : missingFields.includes('recipientEmail')
            ? 'Ingresa el correo del destinatario.'
            : missingFields.includes('recipientPhone')
              ? PHONE_VALIDATION_MESSAGE
              : 'Completa la dirección de entrega del destinatario.',
      );
      return;
    }
    if (!validateAddress(recipient.address).isValid || !recipientAddressStandardized) {
      markFieldErrors(['recipientAddress']);
      setRecipientModalError(ADDRESS_STANDARD_MESSAGE);
      return;
    }
    setRecipientModalSaving(true);
    setRecipientModalError('');
    const lookupError = await lookupRegisteredRecipient(recipient.email.trim());
    if (lookupError) {
      setRecipientModalSaving(false);
      setRecipientModalError(lookupError);
      return;
    }
    const saved: RecipientDraft = {
      name: recipient.name.trim(),
      email: recipient.email.trim().toLowerCase(),
      phone: recipient.phone.trim(),
      department: recipient.department.trim(),
      city: recipient.city.trim(),
      address: recipient.address.trim(),
      distance: recipient.distance.trim(),
    };
    if (recipientModalTarget === 'shared') {
      setSharedRecipient(saved);
      setPackages(current => current.map(item => ({ ...item, recipient: { ...saved } })));
    } else {
      setPackages(current => current.map(item => (
        item.localId === recipientModalTarget ? { ...item, recipient: { ...saved } } : item
      )));
    }
    setRecipientModalTarget(null);
    setRecipientModalSaving(false);
    setFieldErrors({});
    setError('');
  };

  const submitRecipient = async () => {
    if (!validateStep(5)) return;
    if (packages.length === 0 || packages.some(item => !item.recipient)) {
      setError('Adiciona el destinatario a todos los paquetes.');
      return;
    }
    const session = getSession();
    if (!session) {
      setError('Tu sesión expiró. Inicia sesión nuevamente.');
      return;
    }
    const groups = new Map<string, ShippingRouteRecipientInput>();
    for (const item of packages) {
      const tripRecipient = item.recipient;
      if (!tripRecipient) continue;
      const key = recipientIdentity(tripRecipient);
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
      const { localId: _localId, attachments: _attachments, recipient: _recipient, ...packageInput } = item;
      group.packages.push({
        ...packageInput,
        distancia_km: toNumber(tripRecipient.distance),
      });
    }
    setSaving(true);
    setError('');
    try {
      const checkedEmails = new Set<string>();
      for (const group of groups.values()) {
        const email = group.recipient_email.toLowerCase();
        if (checkedEmails.has(email)) continue;
        checkedEmails.add(email);
        const lookupError = await lookupRegisteredRecipient(email);
        if (lookupError) {
          setError(lookupError);
          setSaving(false);
          return;
        }
      }
      const result = await createShippingRoute(session, {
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
        recipients: [...groups.values()],
        publish: true,
      });

      playLienzoSound();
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

      navigate('/app/rutas');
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
            <h1 className="shipping-route-step-title">Ruta con varios destinatarios</h1>
          </div>
        </header>
        <div className="shipping-route-empty-card">
          <p>La creación de rutas está disponible solo para cuentas Empresarial o Premium.</p>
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
          <span className="shipping-route-kicker">Ruta con varios destinatarios</span>
          <h1 className="shipping-route-step-title">{STEPS[step - 1]}</h1>
        </div>
        <div className="shipping-route-header-actions">
          <button type="button" className="shipping-route-link" onClick={() => navigate('/app/rutas')}>
            Ver rutas
          </button>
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
              <FloatingField htmlFor="shippingRouteSenderPhone" label="Teléfono" hasValue={Boolean(sender.phone)} className="shipping-route-field">
                <input id="shippingRouteSenderPhone" className={fieldClass('senderPhone')} type="tel" inputMode="numeric" maxLength={10} value={sender.phone} onChange={event => updateSender('phone', event.target.value)} placeholder="3001234567" />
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
              <FloatingField htmlFor="shippingRouteSenderAddress" label="Dirección de recogida" hasValue={Boolean(sender.address)} className="shipping-route-field">
                <AddressAbbreviationInput id="shippingRouteSenderAddress" className={fieldClass('senderAddress')} value={sender.address} onChange={event => { updateSender('address', event.target.value); setSenderAddressStandardized(false); }} onBlur={handleLocationBlur} placeholder="Calle 10 # 20-30" />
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
              <FloatingField htmlFor="shippingRoutePackageDescription" label="Contenido del paquete" hasValue={Boolean(packageDraft.description)} className="shipping-route-field shipping-route-field-wide">
                <input id="shippingRoutePackageDescription" className={fieldClass('packageDescription')} value={packageDraft.description} onChange={event => updatePackageDraft('description', event.target.value)} placeholder="Documentos, repuestos, caja..." />
              </FloatingField>
              <div className="shipping-route-row shipping-route-row-four shipping-route-package-dims">
                <FloatingField htmlFor="shippingRoutePackageWeight" label="Peso (kg)" hasValue={Boolean(packageDraft.weight)} className="shipping-route-field">
                  <input id="shippingRoutePackageWeight" className={fieldClass('packageWeight')} type="number" min="0" step="0.1" placeholder="0" value={packageDraft.weight} onChange={event => updatePackageDraft('weight', event.target.value)} />
                </FloatingField>
                <FloatingField htmlFor="shippingRoutePackageLength" label="Largo (cm)" hasValue={Boolean(packageDraft.length)} className="shipping-route-field">
                  <input id="shippingRoutePackageLength" className={fieldClass('packageLength')} type="number" min="0" step="0.1" placeholder="0" value={packageDraft.length} onChange={event => updatePackageDraft('length', event.target.value)} />
                </FloatingField>
                <FloatingField htmlFor="shippingRoutePackageWidth" label="Ancho (cm)" hasValue={Boolean(packageDraft.width)} className="shipping-route-field">
                  <input id="shippingRoutePackageWidth" className={fieldClass('packageWidth')} type="number" min="0" step="0.1" placeholder="0" value={packageDraft.width} onChange={event => updatePackageDraft('width', event.target.value)} />
                </FloatingField>
                <FloatingField htmlFor="shippingRoutePackageHeight" label="Alto (cm)" hasValue={Boolean(packageDraft.height)} className="shipping-route-field">
                  <input id="shippingRoutePackageHeight" className={fieldClass('packageHeight')} type="number" min="0" step="0.1" placeholder="0" value={packageDraft.height} onChange={event => updatePackageDraft('height', event.target.value)} />
                </FloatingField>
              </div>
              <div className="shipping-route-package-add-row shipping-route-package-add-row-route">
                <div className="shipping-route-field" title="El valor declarado total se dividirá entre el número de paquetes iguales">
                  <FloatingField htmlFor="shippingRoutePackageDeclaredValue" label="Valor declarado (COP)" hasValue={Boolean(packageDraft.declaredValue)}>
                    <input
                      id="shippingRoutePackageDeclaredValue"
                      className={fieldClass('packageDeclaredValue')}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="$ 2.500.000"
                      value={packageDraft.declaredValue}
                      onChange={event => updatePackageDraft('declaredValue', event.target.value)}
                    />
                  </FloatingField>
                  <span
                    className={`shipping-route-hint shipping-route-declared-hint${declaredValuePerPackagePreview === null ? ' shipping-route-hint-placeholder' : ''}`}
                    aria-hidden={declaredValuePerPackagePreview === null}
                  >
                    Valor por paquete: {declaredValuePerPackagePreview != null ? formatCop(declaredValuePerPackagePreview) : '$ 0'}
                  </span>
                </div>
                <FloatingField htmlFor="shippingRoutePackageQuantity" label="Paquetes iguales" hasValue={Boolean(packageDraft.paquetesIguales)} className="shipping-route-field">
                  <input
                    id="shippingRoutePackageQuantity"
                    className={fieldClass('packageQuantity')}
                    type="number"
                    min="1"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    value={packageDraft.paquetesIguales}
                    onChange={event => updatePackageDraft('paquetesIguales', event.target.value)}
                    placeholder="1 a 10"
                  />
                </FloatingField>
                <button type="button" className="shipping-route-add" onClick={addPackage}>
                  + Adicionar Paquete
                </button>
              </div>
              <div className="shipping-route-checkbox-line">
                <label className="shipping-route-checkbox">
                  <input
                    id="shippingRouteSameRecipient"
                    type="checkbox"
                    checked={sameRecipient}
                    onChange={event => handleSameRecipientChange(event.target.checked)}
                  />
                  <span>Mismo Destinatario</span>
                </label>
                <span className="shipping-route-checkbox-hint">
                  Si lo marcas, pediremos los datos del destinatario al adicionar los paquetes.
                </span>
              </div>
            </div>
            <div className="shipping-route-package-list">
              <h2>Paquetes adicionados</h2>
              {packages.length === 0 ? (
                <p className="shipping-route-empty">Todavía no has adicionado paquetes.</p>
              ) : (
                <ul>
                  {packages.map((item, index) => (
                    <li key={item.localId}>
                      <div>
                        <strong>{item.description}</strong>
                        <span>
                          {item.weight_kg} kg
                          {item.declared_value != null ? ` · ${formatCop(item.declared_value)}` : ''}
                          {item.attachments.length > 0 ? ` · ${item.attachments.length} adjunto${item.attachments.length === 1 ? '' : 's'}` : ''}
                        </span>
                        {item.recipient && (
                          <span className="shipping-route-trip-recipient">
                            Destinatario: {item.recipient.name} · {item.recipient.city}
                          </span>
                        )}
                        {!item.recipient && (
                          <span className="shipping-route-trip-recipient shipping-route-trip-recipient-pending">
                            Sin destinatario asignado
                          </span>
                        )}
                      </div>
                      <div className="shipping-route-package-actions">
                        <button
                          type="button"
                          className="shipping-route-package-recipient shipping-route-icon-button"
                          onClick={() => openRecipientModal(sameRecipient ? 'shared' : item.localId)}
                          aria-label={`${item.recipient ? 'Cambiar' : 'Adicionar'} destinatario del paquete ${item.description}`}
                          title={item.recipient ? 'Cambiar destinatario' : 'Adicionar destinatario'}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          <span>{item.recipient ? 'Cambiar destinatario' : 'Adicionar destinatario'}</span>
                        </button>
                        <button
                          type="button"
                          className="shipping-route-package-attach shipping-route-icon-button"
                          onClick={() => setAttachmentPackageId(item.localId)}
                          aria-label={`Adjuntos del paquete ${item.description}`}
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
                          aria-label={`Quitar paquete ${item.description}`}
                          title="Quitar paquete"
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
            <p>Cada paquete tiene sus propios adjuntos. Puedes gestionarlos aquí o desde la lista de paquetes.</p>
            {packages.length === 0 ? (
              <p className="shipping-route-empty">No hay paquetes en este destinatario.</p>
            ) : (
              <ul className="shipping-route-attachment-summary">
                {packages.map((item, index) => (
                  <li key={item.localId}>
                    <div className="shipping-route-attachment-info">
                      <strong>Paquete {index + 1} · {item.description}</strong>
                      <dl>
                        <div>
                          <dt>Peso</dt>
                          <dd>{item.weight_kg} kg</dd>
                        </div>
                        <div>
                          <dt>Largo</dt>
                          <dd>{item.dimension_length_cm != null ? `${item.dimension_length_cm} cm` : '—'}</dd>
                        </div>
                        <div>
                          <dt>Ancho</dt>
                          <dd>{item.dimension_width_cm != null ? `${item.dimension_width_cm} cm` : '—'}</dd>
                        </div>
                        <div>
                          <dt>Alto</dt>
                          <dd>{item.dimension_height_cm != null ? `${item.dimension_height_cm} cm` : '—'}</dd>
                        </div>
                        <div>
                          <dt>Valor declarado</dt>
                          <dd>{item.declared_value != null ? formatCop(item.declared_value) : '—'}</dd>
                        </div>
                        <div>
                          <dt>Adjuntos</dt>
                          <dd>{item.attachments.length}</dd>
                        </div>
                      </dl>
                    </div>
                    <button
                      type="button"
                      className="shipping-route-package-attach shipping-route-icon-button"
                      onClick={() => setAttachmentPackageId(item.localId)}
                      aria-label={`Adjuntos del paquete ${item.description}`}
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
              <FloatingField htmlFor="shippingRoutePaymentProvider" label="Plataforma" alwaysFloat className="shipping-route-field">
                <select id="shippingRoutePaymentProvider" className={fieldClass('paymentProvider')} value={payment.provider} onChange={event => { clearFieldError('paymentProvider'); setPayment(current => ({ ...current, provider: event.target.value as typeof payment.provider })); }}>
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
            {saving ? 'Guardando…' : 'Guardar ruta'}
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
        }}
      />

      {recipientModalTarget && createPortal(
        <div
          className="shipping-route-modal-overlay"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeRecipientModal();
          }}
        >
          <section
            className="shipping-route-modal shipping-route-recipient-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shippingRouteRecipientModalTitle"
          >
            <div className="shipping-route-recipient-modal-header">
              <div>
                <h2 id="shippingRouteRecipientModalTitle">
                  {recipientModalTarget === 'shared' ? 'Datos del destinatario' : 'Destinatario del paquete'}
                </h2>
                <p>
                  {recipientModalTarget === 'shared'
                    ? 'Se aplicará a todos los paquetes de la ruta.'
                    : packages.find(item => item.localId === recipientModalTarget)?.description || 'Completa los datos del destinatario.'}
                </p>
              </div>
              <button
                type="button"
                className="shipping-route-modal-close"
                onClick={closeRecipientModal}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="shipping-route-recipient-modal-body">
              <div className="shipping-route-step-actions">
                <button type="button" className="shipping-route-secondary" onClick={() => void openPreviousShipments()}>
                  ENVÍOS ANTERIORES
                </button>
              </div>
              <div className="shipping-route-grid">
                <div className="shipping-route-row shipping-route-row-two">
                  <FloatingField htmlFor="shippingRouteRecipientName" label="Nombre del destinatario" hasValue={Boolean(recipient.name)} className="shipping-route-field">
                    <input id="shippingRouteRecipientName" className={fieldClass('recipientName')} value={recipient.name} onChange={event => updateRecipient('name', event.target.value)} placeholder="Nombre completo" />
                  </FloatingField>
                  <FloatingField htmlFor="shippingRouteRecipientEmail" label="Correo" hasValue={Boolean(recipient.email)} className="shipping-route-field">
                    <input id="shippingRouteRecipientEmail" className={fieldClass('recipientEmail')} type="email" value={recipient.email} onChange={event => updateRecipient('email', event.target.value)} placeholder="destinatario@correo.com" />
                  </FloatingField>
                </div>
                <div className="shipping-route-row shipping-route-row-two">
                  <FloatingField htmlFor="shippingRouteRecipientPhone" label="Teléfono" hasValue={Boolean(recipient.phone)} className="shipping-route-field">
                    <input id="shippingRouteRecipientPhone" className={fieldClass('recipientPhone')} type="tel" inputMode="numeric" maxLength={10} value={recipient.phone} onChange={event => updateRecipient('phone', event.target.value)} placeholder="3001234567" />
                  </FloatingField>
                  <FloatingField htmlFor="shippingRouteRecipientDistance" label="Distancia (km)" hasValue={Boolean(recipient.distance)} className="shipping-route-field">
                    <input id="shippingRouteRecipientDistance" className={fieldClass('recipientDistance')} type="number" min="0" step="0.1" placeholder="0" value={recipient.distance} onChange={event => updateRecipient('distance', event.target.value)} />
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
                  <FloatingField htmlFor="shippingRouteRecipientAddress" label="Dirección de entrega" hasValue={Boolean(recipient.address)} className="shipping-route-field">
                    <AddressAbbreviationInput id="shippingRouteRecipientAddress" className={fieldClass('recipientAddress')} value={recipient.address} onChange={event => { updateRecipient('address', event.target.value); setRecipientAddressStandardized(false); }} onBlur={handleRecipientAddressBlur} placeholder="Carrera 45 # 10-20" />
                  </FloatingField>
                  <button
                    type="button"
                    className="shipping-route-validate"
                    onClick={() => setRecipientAddressModalOpen(true)}
                  >
                    Validar Estándar
                  </button>
                </div>
              </div>
              {recipientModalError && (
                <p className="shipping-route-error" role="alert">{recipientModalError}</p>
              )}
            </div>
            <div className="shipping-route-modal-actions">
              <button
                type="button"
                className="shipping-route-secondary"
                onClick={closeRecipientModal}
                disabled={recipientModalSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="shipping-route-primary"
                onClick={() => void saveRecipientModal()}
                disabled={recipientModalSaving}
              >
                {recipientModalSaving ? 'Guardando…' : 'Guardar destinatario'}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {previousOpen && createPortal(
        <div
          className="shipping-route-modal-overlay shipping-route-previous-overlay"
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
              <h3 id="package-remove-title">¿Borrar este paquete?</h3>
              <p className="uf-modal-subtitle">Esta acción quitará el paquete de la lista del destinatario. No podrá deshacerse.</p>
              <div className="uf-delete-info">
                <div className="uf-delete-name">
                  <div>
                    <span>Paquete</span>
                    <strong>{packageToRemove.description}</strong>
                  </div>
                </div>
                <div className="uf-delete-meta">
                  <div><span>Peso</span><strong>{packageToRemove.weight_kg} kg</strong></div>
                  <div><span>Dimensiones</span><strong>{packageToRemove.dimension_length_cm ?? '—'} × {packageToRemove.dimension_width_cm ?? '—'} × {packageToRemove.dimension_height_cm ?? '—'} cm</strong></div>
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
                <span>El paquete y sus adjuntos se quitarán de esta ruta.</span>
              </div>
            </div>
            <div className="uf-modal-footer">
              <button type="button" className="uf-modal-btn cancel" onClick={() => setPackageToRemove(null)}>Cancelar</button>
              <button type="button" className="uf-modal-btn danger" onClick={confirmRemovePackage}>Sí, borrar paquete</button>
            </div>
          </div>
        </div>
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
            <h2 id="packageAttachmentsTitle">Adjuntos del paquete</h2>
            <p>{attachmentPackage.description}</p>
            <div className="shipping-route-upload-host">
              <UploadFiles
                key={attachmentPackageId}
                ref={packageUploadRef}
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
