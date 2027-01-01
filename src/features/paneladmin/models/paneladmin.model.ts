import type { AdminDashboardSummary } from '../../../models/domain.model';

export interface PanelAdminViewModel extends AdminDashboardSummary {
  readonly page: 'paneladmin';
}

/** Vistas que renderiza el panel dentro de la SPA. */
export type PanelAdminView =
  | 'dashboard'
  | 'users'
  | 'blocked-carriers'
  | 'packages'
  | 'charges'
  | 'finance'
  | 'routes'
  | 'metrics'
  | 'standard-metrics'
  | 'incident-support'
  | 'support'
  | 'geoeasy-test'
  | 'alarms'
  | 'transactions'
  | 'nodes'
  | 'version-history'
  | 'settings'
  | 'chatbot'
  | 'design-flowchart'
  | 'design-architecture'
  | 'design-sequence';

/** Destinos del menú lateral; algunos redirigen fuera del panel. */
export type PanelAdminNavTarget = PanelAdminView | 'config' | 'rate-management';

export type PanelAdminToastType = 'success' | 'error' | 'info';

export interface PanelAdminToastState {
  message: string;
  type: PanelAdminToastType;
}

export interface PanelAdminViewMeta {
  title: string;
  subtitle: string;
}

/** Participante de un envío cuyo detalle se puede consultar desde Paquetes. */
export type PanelAdminParticipantRole = 'remitente' | 'receptor' | 'transportista';

export interface PanelAdminParticipant {
  id: string | null;
  role: PanelAdminParticipantRole;
  name: string | null;
  email?: string | null;
  notRegistered?: boolean;
}
