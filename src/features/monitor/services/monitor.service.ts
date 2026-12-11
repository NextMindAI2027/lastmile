import type {
  MonitorFilter,
  MonitorFilterOption,
  MonitorItem,
} from '../models/monitor.model';

export const MONITOR_FILTER_OPTIONS: readonly MonitorFilterOption[] = [
  { id: 'all', icon: '🌐', label: 'Todos', countId: 'countAll' },
  { id: 'transito', icon: '🚚', label: 'En Tránsito', countId: 'countTransito' },
  { id: 'entregado', icon: '✅', label: 'Entregados', countId: 'countEntregado' },
  { id: 'pendiente', icon: '⏳', label: 'Pendientes', countId: 'countPendiente' },
  { id: 'puja', icon: '💰', label: 'Pujas', countId: 'countPuja' },
  { id: 'alerta', icon: '⚠️', label: 'Alertas', countId: 'countAlerta' },
];

export const MONITOR_ITEMS: readonly MonitorItem[] = [
  {
    id: 1,
    code: '#001',
    category: 'transito',
    title: 'Paquete',
    route: ['Bogotá', 'Medellín'],
    status: 'EN TRÁNSITO',
    statusClass: 'transito',
    icon: '📦',
    iconClass: 'transito',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Juan Pérez' },
      { icon: '🚚', label: 'Transportista', value: 'Transp. Rápidos' },
      { icon: '⚖️', label: 'Peso', value: '15.5 kg' },
      { icon: '💎', label: 'Valor', value: '$ 2.5M', tone: 'highlight' },
    ],
    progress: { label: 'Progreso del envío', value: 65, category: 'transito' },
    meta: { time: 'Hace 20min', hash: '0x3m4n...5o6p' },
    actions: [
      { label: 'Timeline', icon: 'clock', primary: false },
      { label: 'Ver mapa', icon: 'map-pin', primary: true },
    ],
  },
  {
    id: 2,
    code: '#002',
    category: 'transito',
    title: 'Paquete',
    route: ['Cali', 'Barranquilla'],
    status: 'EN TRÁNSITO',
    statusClass: 'transito',
    icon: '📦',
    iconClass: 'transito',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Ana Torres' },
      { icon: '🚚', label: 'Transportista', value: 'Logística Express' },
      { icon: '⚖️', label: 'Peso', value: '8.2 kg' },
      { icon: '💎', label: 'Valor', value: '$ 1.2M', tone: 'highlight' },
    ],
    progress: { label: 'Progreso del envío', value: 42, category: 'transito' },
    meta: { time: 'Hace 5min', hash: '0x7a8b...2c3d' },
    actions: [
      { label: 'Timeline', icon: 'clock', primary: false },
      { label: 'Ver mapa', icon: 'map-pin', primary: true },
    ],
  },
  {
    id: 3,
    code: '#003',
    category: 'entregado',
    title: 'Paquete',
    route: ['Medellín', 'Cartagena'],
    status: 'ENTREGADO',
    statusClass: 'entregado',
    icon: '✅',
    iconClass: 'entregado',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Carlos Ruiz' },
      { icon: '🏠', label: 'Receptor', value: 'María Gómez' },
      { icon: '⚖️', label: 'Peso', value: '5.0 kg' },
      { icon: '💎', label: 'Valor', value: '$ 800K', tone: 'highlight' },
    ],
    progress: { label: 'Completado', value: 100, category: 'entregado' },
    meta: { time: 'Hace 2h', hash: '0x9i0j...1k2l' },
    actions: [
      { label: 'Ver recibo', icon: 'file-text', primary: false },
      { label: 'Calificar', icon: 'star', primary: true },
    ],
  },
  {
    id: 4,
    code: '#004',
    category: 'puja',
    title: 'Paquete',
    route: ['Bogotá', 'Bucaramanga'],
    status: 'EN PUJA',
    statusClass: 'puja',
    icon: '💰',
    iconClass: 'puja',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Luis Vargas' },
      { icon: '💵', label: 'Mejor puja', value: '$ 35.000', tone: 'warning' },
      { icon: '👥', label: 'Pujas recibidas', value: '3', tone: 'highlight' },
      { icon: '⏱', label: 'Tiempo restante', value: '1h 45m', tone: 'warning' },
    ],
    progress: { label: 'Tiempo de puja', value: 58, category: 'puja' },
    meta: { time: 'Hace 35min', hash: '0xc4e1...2b8a' },
    actions: [{ label: 'Ver pujas', icon: 'eye', primary: true }],
  },
  {
    id: 5,
    code: '#005',
    category: 'pendiente',
    title: 'Paquete',
    route: ['Bogotá', 'Medellín'],
    status: 'ASIGNADO',
    statusClass: 'pendiente',
    icon: '⏳',
    iconClass: 'pendiente',
    details: [
      { icon: '👤', label: 'Remitente', value: 'María López' },
      { icon: '🚚', label: 'Transportista', value: 'Envíos del Norte' },
      { icon: '📅', label: 'Recogida', value: 'Mañana 10:00' },
      { icon: '💎', label: 'Valor', value: '$ 1.5M', tone: 'highlight' },
    ],
    progress: { label: 'Esperando recogida', value: 15, category: 'pendiente' },
    meta: { time: 'Hace 1h', hash: '0xd5f2...3c9b' },
    actions: [
      { label: 'Detalles', icon: 'info', primary: false },
      { label: 'Contactar', icon: 'message-circle', primary: true },
    ],
  },
  {
    id: 6,
    code: '#006',
    category: 'transito',
    title: 'Paquete',
    route: ['Medellín', 'Pereira'],
    status: 'EN TRÁNSITO',
    statusClass: 'transito',
    icon: '📦',
    iconClass: 'transito',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Pedro Sánchez' },
      { icon: '🚚', label: 'Transportista', value: 'Transp. Rápidos' },
      { icon: '⚖️', label: 'Peso', value: '22.0 kg' },
      { icon: '💎', label: 'Valor', value: '$ 3.2M', tone: 'highlight' },
    ],
    progress: { label: 'Progreso del envío', value: 88, category: 'transito' },
    meta: { time: 'Hace 10min', hash: '0xe6g3...4d0c' },
    actions: [
      { label: 'Timeline', icon: 'clock', primary: false },
      { label: 'Ver mapa', icon: 'map-pin', primary: true },
    ],
  },
  {
    id: 7,
    code: '#007',
    category: 'entregado',
    title: 'Paquete',
    route: ['Bogotá', 'Cali'],
    status: 'ENTREGADO',
    statusClass: 'entregado',
    icon: '✅',
    iconClass: 'entregado',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Sofía Martínez' },
      { icon: '🏠', label: 'Receptor', value: 'Diego López' },
      { icon: '⚖️', label: 'Peso', value: '3.5 kg' },
      { icon: '💎', label: 'Valor', value: '$ 450K', tone: 'highlight' },
    ],
    progress: { label: 'Completado', value: 100, category: 'entregado' },
    meta: { time: 'Hace 5h', hash: '0xf7h4...5e1d' },
    actions: [
      { label: 'Ver recibo', icon: 'file-text', primary: false },
      { label: 'Calificar', icon: 'star', primary: true },
    ],
  },
  {
    id: 8,
    code: '#008',
    category: 'alerta',
    title: 'Paquete',
    route: ['Cartagena', 'Bogotá'],
    status: 'RETARDADO',
    statusClass: 'alerta',
    icon: '⚠️',
    iconClass: 'alerta',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Jorge Ramírez' },
      { icon: '🚚', label: 'Transportista', value: 'Logística Express' },
      { icon: '⏱', label: 'Retraso', value: '+3h 20m', tone: 'danger' },
      { icon: '💎', label: 'Valor', value: '$ 2.0M', tone: 'highlight' },
    ],
    progress: { label: 'Progreso del envío', value: 35, category: 'alerta' },
    meta: { time: 'Hace 3h', hash: '0xg8i5...6f2e' },
    actions: [
      { label: 'Contactar', icon: 'phone', primary: false },
      { label: 'Reportar', icon: 'alert-triangle', primary: true },
    ],
  },
  {
    id: 9,
    code: '#009',
    category: 'puja',
    title: 'Paquete',
    route: ['Medellín', 'Bogotá'],
    status: 'EN PUJA',
    statusClass: 'puja',
    icon: '💰',
    iconClass: 'puja',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Laura Gómez' },
      { icon: '💵', label: 'Mejor puja', value: '$ 48.000', tone: 'warning' },
      { icon: '👥', label: 'Pujas recibidas', value: '5', tone: 'highlight' },
      { icon: '⏱', label: 'Tiempo restante', value: '45min', tone: 'warning' },
    ],
    progress: { label: 'Tiempo de puja', value: 82, category: 'puja' },
    meta: { time: 'Hace 15min', hash: '0xh9j6...7g3f' },
    actions: [{ label: 'Ver pujas', icon: 'eye', primary: true }],
  },
  {
    id: 10,
    code: '#010',
    category: 'entregado',
    title: 'Paquete',
    route: ['Bucaramanga', 'Medellín'],
    status: 'ENTREGADO',
    statusClass: 'entregado',
    icon: '✅',
    iconClass: 'entregado',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Andrés Castro' },
      { icon: '🏠', label: 'Receptor', value: 'Valeria Ríos' },
      { icon: '⚖️', label: 'Peso', value: '12.0 kg' },
      { icon: '💎', label: 'Valor', value: '$ 1.8M', tone: 'highlight' },
    ],
    progress: { label: 'Completado', value: 100, category: 'entregado' },
    meta: { time: 'Ayer', hash: '0xi0k7...8h4g' },
    actions: [
      { label: 'Ver recibo', icon: 'file-text', primary: false },
      { label: 'Calificar', icon: 'star', primary: true },
    ],
  },
  {
    id: 11,
    code: '#011',
    category: 'transito',
    title: 'Paquete',
    route: ['Bogotá', 'Santa Marta'],
    status: 'EN TRÁNSITO',
    statusClass: 'transito',
    icon: '📦',
    iconClass: 'transito',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Camila Herrera' },
      { icon: '🚚', label: 'Transportista', value: 'Envíos del Norte' },
      { icon: '⚖️', label: 'Peso', value: '6.8 kg' },
      { icon: '💎', label: 'Valor', value: '$ 950K', tone: 'highlight' },
    ],
    progress: { label: 'Progreso del envío', value: 22, category: 'transito' },
    meta: { time: 'Hace 2min', hash: '0xj1l8...9i5h' },
    actions: [
      { label: 'Timeline', icon: 'clock', primary: false },
      { label: 'Ver mapa', icon: 'map-pin', primary: true },
    ],
  },
  {
    id: 12,
    code: '#012',
    category: 'pendiente',
    title: 'Paquete',
    route: ['Cali', 'Medellín'],
    status: 'CREADO',
    statusClass: 'pendiente',
    icon: '⏳',
    iconClass: 'pendiente',
    details: [
      { icon: '👤', label: 'Remitente', value: 'Ricardo Mora' },
      { icon: '📅', label: 'Creación', value: 'Hoy 09:15' },
      { icon: '⚖️', label: 'Peso', value: '18.5 kg' },
      { icon: '💎', label: 'Valor', value: '$ 2.8M', tone: 'highlight' },
    ],
    progress: { label: 'Esperando transportista', value: 5, category: 'pendiente' },
    meta: { time: 'Hace 3h', hash: '0xk2m9...0j6i' },
    actions: [
      { label: 'Editar', icon: 'edit', primary: false },
      { label: 'QR', icon: 'qr-code', primary: true },
    ],
  },
];

function cloneItem(item: MonitorItem): MonitorItem {
  return {
    ...item,
    route: [...item.route] as [string, string],
    details: item.details.map(detail => ({ ...detail })),
    progress: { ...item.progress },
    meta: { ...item.meta },
    actions: item.actions.map(action => ({ ...action })),
  };
}

export const monitorService = {
  createItems(): MonitorItem[] {
    return MONITOR_ITEMS.map(cloneItem);
  },

  filterItems(items: readonly MonitorItem[], filter: MonitorFilter, query: string): MonitorItem[] {
    const search = query.toLowerCase();
    return items.filter(item => {
      const matchesFilter = filter === 'all' || item.category === filter;
      const matchesSearch =
        query === '' ||
        item.code.toLowerCase().includes(search) ||
        item.route[0].toLowerCase().includes(search) ||
        item.route[1].toLowerCase().includes(search) ||
        item.status.toLowerCase().includes(search) ||
        item.details.some(detail => detail.value.toLowerCase().includes(search));
      return matchesFilter && matchesSearch;
    });
  },

  countByFilter(items: readonly MonitorItem[], filter: MonitorFilter): number {
    return filter === 'all' ? items.length : items.filter(item => item.category === filter).length;
  },

  advanceTransitProgress(items: MonitorItem[]): MonitorItem[] {
    let changed = false;
    const next = items.map(item => {
      if (item.category !== 'transito' || item.progress.value >= 95) return item;
      changed = true;
      return {
        ...item,
        progress: { ...item.progress, value: Math.min(item.progress.value + 1, 100) },
      };
    });
    return changed ? next : items;
  },

  getPage(): { page: 'monitor' } {
    return { page: 'monitor' };
  },
};
