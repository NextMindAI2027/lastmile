import {
  ALTERNATE_STEPS,
  MAIN_STEPS,
  SHIPMENT_TYPES,
  type ProcessStep,
} from '../process/Process';
import type { UserRole } from '../../services/auth';

export type ChatbotContextType =
  | 'dashboard'
  | 'creation_step'
  | 'creation_publish'
  | 'process_state'
  | 'process_transition';

export interface ChatbotContext {
  key: string;
  label: string;
  type: ChatbotContextType;
  fallbackKeys?: string[];
}

export type DashboardChatbotRole = 'remitente' | 'transportista' | 'receptor';

export const DASHBOARD_CHATBOT_ROLES: DashboardChatbotRole[] = [
  'remitente',
  'transportista',
  'receptor',
];

const ROLE_LABEL: Record<DashboardChatbotRole, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
};

export const DASHBOARD_CHATBOT_CONTEXTS: Record<DashboardChatbotRole, ChatbotContext> = {
  remitente: {
    key: 'dashboard:remitente',
    label: 'Lista de envíos · Remitente',
    type: 'dashboard',
  },
  transportista: {
    key: 'dashboard:transportista',
    label: 'Lista de envíos · Transportista',
    type: 'dashboard',
  },
  receptor: {
    key: 'dashboard:receptor',
    label: 'Lista de envíos · Receptor',
    type: 'dashboard',
  },
};

export function slugProcessCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function processStateContextKey(code: string): string {
  return `process:state:${slugProcessCode(code)}`;
}

export function processTransitionContextKey(from: string, to: string): string {
  return `process:transition:${slugProcessCode(from)}>${slugProcessCode(to)}`;
}

export function creationStepContextKey(typeId: string, stepNumber: number): string {
  return `creation:${typeId}:step:${stepNumber}`;
}

export function creationPublishContextKey(typeId: string): string {
  return `creation:${typeId}:publish`;
}

function buildProcessStateContext(step: ProcessStep): ChatbotContext {
  return {
    key: processStateContextKey(step.code),
    label: `Proceso · ${step.code} · ${step.label}`,
    type: 'process_state',
  };
}

function buildProcessTransitionContext(fromCode: string, toCode: string, via: string): ChatbotContext {
  return {
    key: processTransitionContextKey(fromCode, toCode),
    label: `Transición · ${fromCode} → ${toCode} (${via})`,
    type: 'process_transition',
    fallbackKeys: [processStateContextKey(fromCode)],
  };
}

export const PROCESS_STATE_CONTEXTS: ChatbotContext[] = [...MAIN_STEPS, ...ALTERNATE_STEPS].map(
  buildProcessStateContext,
);

export const PROCESS_TRANSITION_CONTEXTS: ChatbotContext[] = [
  ...MAIN_STEPS,
  ...ALTERNATE_STEPS,
].flatMap(step =>
  step.transitions.map(transition =>
    buildProcessTransitionContext(step.code, transition.to, transition.via),
  ),
);

export const CREATION_STEP_CONTEXTS: ChatbotContext[] = SHIPMENT_TYPES.flatMap(type =>
  type.steps.map((step, index) => {
    const stepNumber = index + 1;
    return {
      key: creationStepContextKey(type.id, stepNumber),
      label: `Creación · ${type.title} · Paso ${stepNumber}: ${step.title}`,
      type: 'creation_step' as const,
      fallbackKeys:
        stepNumber === type.steps.length ? [creationPublishContextKey(type.id)] : undefined,
    };
  }),
);

export const CREATION_PUBLISH_CONTEXTS: ChatbotContext[] = SHIPMENT_TYPES.map(type => {
  const lastStep = type.steps.length;
  return {
    key: creationPublishContextKey(type.id),
    label: `Creación · ${type.title} · ${type.publishLabel}`,
    type: 'creation_publish' as const,
    fallbackKeys: [creationStepContextKey(type.id, lastStep)],
  };
});

export const DASHBOARD_LIST_CONTEXTS: ChatbotContext[] = DASHBOARD_CHATBOT_ROLES.map(
  role => DASHBOARD_CHATBOT_CONTEXTS[role],
);

const ALL_CONTEXTS = new Map<string, ChatbotContext>(
  [
    ...DASHBOARD_LIST_CONTEXTS,
    ...PROCESS_STATE_CONTEXTS,
    ...PROCESS_TRANSITION_CONTEXTS,
    ...CREATION_STEP_CONTEXTS,
    ...CREATION_PUBLISH_CONTEXTS,
  ].map(context => [context.key, context]),
);

export function findChatbotContext(key: string | null | undefined): ChatbotContext | null {
  if (!key) return null;
  return ALL_CONTEXTS.get(key) ?? null;
}

export function getProcessStateContext(code: string): ChatbotContext {
  const key = processStateContextKey(code);
  return (
    findChatbotContext(key) ?? {
      key,
      label: `Proceso · ${code}`,
      type: 'process_state',
    }
  );
}

export function getProcessTransitionContext(from: string, to: string, via: string): ChatbotContext {
  const key = processTransitionContextKey(from, to);
  return (
    findChatbotContext(key) ?? {
      key,
      label: `Transición · ${from} → ${to} (${via})`,
      type: 'process_transition',
      fallbackKeys: [processStateContextKey(from)],
    }
  );
}

export function getCreationStepContext(typeId: string, stepNumber: number): ChatbotContext {
  const key = creationStepContextKey(typeId, stepNumber);
  return (
    findChatbotContext(key) ?? {
      key,
      label: `Creación · ${typeId} · Paso ${stepNumber}`,
      type: 'creation_step',
    }
  );
}

export function getCreationPublishContext(typeId: string): ChatbotContext {
  const key = creationPublishContextKey(typeId);
  return (
    findChatbotContext(key) ?? {
      key,
      label: `Creación · ${typeId} · Publicar`,
      type: 'creation_publish',
      fallbackKeys: [creationStepContextKey(typeId, 5)],
    }
  );
}

export function getDashboardContext(role: DashboardChatbotRole): ChatbotContext {
  return DASHBOARD_CHATBOT_CONTEXTS[role];
}

export function isDashboardChatbotRole(value: string): value is DashboardChatbotRole {
  return value === 'remitente' || value === 'transportista' || value === 'receptor';
}

export function normalizeChatbotRole(role: string | null | undefined): DashboardChatbotRole | null {
  const normalized = String(role || '').trim().toLowerCase();
  return isDashboardChatbotRole(normalized) ? normalized : null;
}

const CREATION_ROUTE_TYPE: Record<string, string> = {
  '/app/crear': 'single_package',
  '/creacionsolicitudentrega': 'single_package',
  '/app/carga-un-viaje': 'cargo_single',
  '/app/multiplecargo': 'cargo_multiple',
  '/app/ruta': 'multi_package',
};

const PROCESS_ROUTE_CONTEXTS: Record<string, ChatbotContext> = {
  '/app/pujas': getProcessTransitionContext('EN_PUJA', 'PENDIENTE_RECOGIDA', 'Aceptar puja'),
  '/puja': getProcessTransitionContext('EN_PUJA', 'PENDIENTE_RECOGIDA', 'Aceptar puja'),
  '/app/pujar-flete': getProcessStateContext('EN_PUJA'),
  '/qrgenerado': getProcessTransitionContext('PENDIENTE_RECOGIDA', 'EN_TRANSITO', 'Confirmar recogida con QR'),
  '/qrescaneo': getProcessTransitionContext('PENDIENTE_RECOGIDA', 'EN_TRANSITO', 'Confirmar recogida con QR'),
  '/confirmacionrecepcion': getProcessTransitionContext('EN_TRANSITO', 'ENTREGADO', 'Confirmación de entrega'),
  '/app/confirmacionexitosa': getProcessStateContext('ENTREGADO'),
  '/confirmacionexitosa-acciones': getProcessStateContext('ENTREGADO'),
};

export function resolveRouteChatbotContext(
  pathname: string,
  role: UserRole | string | null | undefined,
): ChatbotContext | null {
  const cleanPath = (pathname || '').replace(/\/+$/, '') || '/';
  if (cleanPath === '/dashboardremitente') return DASHBOARD_CHATBOT_CONTEXTS.remitente;
  if (cleanPath === '/dashboardtransportista') return DASHBOARD_CHATBOT_CONTEXTS.transportista;
  if (cleanPath === '/dashboardreceptor') return DASHBOARD_CHATBOT_CONTEXTS.receptor;

  const normalizedRole = normalizeChatbotRole(role);
  if (cleanPath === '/app/home' && normalizedRole) {
    return getDashboardContext(normalizedRole);
  }

  const creationType = CREATION_ROUTE_TYPE[cleanPath];
  if (creationType) {
    return getCreationStepContext(creationType, 1);
  }

  const processContext = PROCESS_ROUTE_CONTEXTS[cleanPath];
  if (processContext) return processContext;

  if (cleanPath.startsWith('/app/pujas/')) {
    return PROCESS_ROUTE_CONTEXTS['/app/pujas'];
  }
  if (cleanPath.startsWith('/dashboardremitente/')) return DASHBOARD_CHATBOT_CONTEXTS.remitente;
  if (cleanPath.startsWith('/dashboardtransportista/')) return DASHBOARD_CHATBOT_CONTEXTS.transportista;
  if (cleanPath.startsWith('/dashboardreceptor/')) return DASHBOARD_CHATBOT_CONTEXTS.receptor;

  return null;
}

export function dashboardRoleLabel(role: DashboardChatbotRole): string {
  return ROLE_LABEL[role];
}
