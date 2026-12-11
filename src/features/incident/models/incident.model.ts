import type {
  ShipmentIncidentCollectionDto,
  ShipmentIncidentDto,
  ShipmentIncidentPayload,
  ShipmentIncidentUpdatePayload,
} from '../../../services/auth';

export type IncidentSeverity = 'critical' | 'high' | 'medium';

export type IncidentTypeDefinition = {
  type: string;
  category: string;
  severity: IncidentSeverity;
  name: string;
  description: string;
};

export const INCIDENT_TYPES: readonly IncidentTypeDefinition[] = [
  {
    type: 'danos',
    category: 'mercancia',
    severity: 'critical',
    name: 'Mercancía Dañada',
    description: 'Daños durante el transporte (C4)',
  },
  {
    type: 'perdida',
    category: 'mercancia',
    severity: 'critical',
    name: 'Pérdida / Extravío',
    description: 'Paquete perdido total o parcialmente',
  },
  {
    type: 'hurto',
    category: 'mercancia',
    severity: 'critical',
    name: 'Envío Hurtado',
    description: 'Robo en zona de distribución',
  },
  {
    type: 'manipulacion',
    category: 'mercancia',
    severity: 'high',
    name: 'Manipulación Inapropiada',
    description: 'Daño por manejo incorrecto',
  },
  {
    type: 'rechazo',
    category: 'destinatario',
    severity: 'high',
    name: 'Rechazo del Pedido',
    description: 'Cliente no acepta el paquete (C1)',
  },
  {
    type: 'direccion',
    category: 'direccion',
    severity: 'high',
    name: 'Dirección Incorrecta',
    description: 'Datos erróneos o incompletos (C2)',
  },
  {
    type: 'embalaje',
    category: 'mercancia',
    severity: 'medium',
    name: 'Embalaje Inadecuado',
    description: 'Falta de controles en empaque',
  },
  {
    type: 'ausencia',
    category: 'destinatario',
    severity: 'medium',
    name: 'Ausencia del Cliente',
    description: 'Destinatario no se encuentra',
  },
  {
    type: 'contacto',
    category: 'destinatario',
    severity: 'medium',
    name: 'Imposibilidad de Contacto',
    description: 'Teléfono apagado o número incorrecto',
  },
  {
    type: 'retraso',
    category: 'transportista',
    severity: 'medium',
    name: 'Retraso en Ruta',
    description: 'Avería, falta de capacidad (C6)',
  },
];

export const INCIDENT_CODE_OPTIONS = [
  { value: '', label: '-- Seleccione --' },
  { value: 'C1', label: 'C1: Destinatario rechaza pedido' },
  { value: 'C2', label: 'C2: Dirección errada' },
  { value: 'C4', label: 'C4: Pedido en mal estado' },
  { value: 'C6', label: 'C6: Incidencia en ruta' },
  { value: '0229', label: '0229: Llegó a domicilio y se rechazó' },
  { value: '0255', label: '0255: En revisión por incidencia' },
  { value: '0630', label: '0630: Rechazado por paquete dañado' },
];

export const SEVERITY_NAMES: Record<IncidentSeverity, string> = {
  critical: 'Nivel 1 - Crítica',
  high: 'Nivel 2 - Alta',
  medium: 'Nivel 3 - Media',
};

export const SEVERITY_ORDER: Record<IncidentSeverity, number> = {
  critical: 3,
  high: 2,
  medium: 1,
};

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  sent: 'Correo enviado',
  partial: 'Correo parcialmente enviado',
  failed: 'Correo no enviado',
  disabled: 'Correo deshabilitado',
  not_sent: 'Correo pendiente',
};

export type LocationState = {
  lat: number;
  lng: number;
  accuracy: number;
  address?: string;
};

export type PhotoState = {
  dataUrl: string;
  name: string;
  size: number;
};

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export type IncidentToastState = {
  message: string;
  type: ToastType;
  visible: boolean;
};

export type IncidentApi = {
  load: (shipmentId: string) => Promise<ShipmentIncidentCollectionDto>;
  create: (shipmentId: string, payload: ShipmentIncidentPayload) => Promise<ShipmentIncidentDto>;
  update: (
    shipmentId: string,
    incidentId: string,
    payload: ShipmentIncidentUpdatePayload,
  ) => Promise<ShipmentIncidentDto>;
  resend: (shipmentId: string, incidentId: string) => Promise<ShipmentIncidentDto>;
};

export type IncidentDto = ShipmentIncidentDto;
export type IncidentBootstrap = ShipmentIncidentCollectionDto;
export type IncidentCreatePayload = ShipmentIncidentPayload;
export type IncidentUpdatePayload = ShipmentIncidentUpdatePayload;

export function severityFromValue(value: string): IncidentSeverity | null {
  return value === 'critical' || value === 'high' || value === 'medium' ? value : null;
}

export function getHighestSeverity(types: string[]): IncidentSeverity | null {
  let highest: IncidentSeverity | null = null;
  let level = 0;
  for (const type of types) {
    const definition = INCIDENT_TYPES.find(item => item.type === type);
    if (!definition) continue;
    const candidate = SEVERITY_ORDER[definition.severity];
    if (candidate > level) {
      level = candidate;
      highest = definition.severity;
    }
  }
  return highest;
}
