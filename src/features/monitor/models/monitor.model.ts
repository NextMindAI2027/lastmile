export type MonitorCategory = 'transito' | 'entregado' | 'pendiente' | 'puja' | 'alerta';

export type MonitorFilter = 'all' | MonitorCategory;

export type MonitorToastType = 'info' | 'success' | 'warning' | 'error';

export type MonitorActionIcon =
  | 'clock'
  | 'map-pin'
  | 'file-text'
  | 'star'
  | 'eye'
  | 'info'
  | 'message-circle'
  | 'phone'
  | 'alert-triangle'
  | 'edit'
  | 'qr-code';

export type MonitorDetailTone = 'highlight' | 'warning' | 'danger';

export interface MonitorDetail {
  icon: string;
  label: string;
  value: string;
  tone?: MonitorDetailTone;
}

export interface MonitorAction {
  label: string;
  icon: MonitorActionIcon;
  primary: boolean;
}

export interface MonitorProgress {
  label: string;
  value: number;
  category: MonitorCategory;
}

export interface MonitorItem {
  id: number;
  code: string;
  category: MonitorCategory;
  title: string;
  route: [origin: string, destination: string];
  status: string;
  statusClass: MonitorCategory;
  icon: string;
  iconClass: MonitorCategory;
  details: MonitorDetail[];
  progress: MonitorProgress;
  meta: {
    time: string;
    hash: string;
  };
  actions: MonitorAction[];
}

export interface MonitorFilterOption {
  id: MonitorFilter;
  icon: string;
  label: string;
  countId: string;
}

export interface MonitorToastState {
  message: string;
  type: MonitorToastType;
}

export type MonitorPageVariant = 'monitor' | 'monitor-copia';
