export type TenderosRole = 'admin' | 'tendero' | 'mayorista';

export type TenderosUser = {
  role: TenderosRole;
  name: string;
  id: number | null;
};

export type TenderosProduct = {
  id: number;
  name: string;
  category: string;
  unit: string;
};

export type TenderosShopkeeper = {
  id: number;
  name: string;
  shop: string;
  phone: string;
  active: boolean;
};

export type TenderosInventoryItem = {
  productId: number;
  qty: number;
};

export type TenderosInventory = {
  shopkeeperId: number;
  items: TenderosInventoryItem[];
};

export type TenderosWholesaler = {
  id: number;
  name: string;
  contact: string;
  email: string;
  phone: string;
  specialty: string;
  rating: number;
  invitedProducts: number[];
};

export type TenderosOfferItem = {
  productId: number;
  qty: number;
  unitPrice: number;
  discount: number;
};

export type TenderosOffer = {
  id: number;
  wholesalerId: number;
  createdAt: string;
  validUntil: string;
  items: TenderosOfferItem[];
  deliveryDays: number;
  transportCost: number;
  notes: string;
  status: 'pending' | 'accepted' | 'rejected';
};

export type TenderosRecommendation = {
  id: number;
  shopkeeperId: number;
  productId: number;
  existingWholesalerId?: number | null;
  wholesalerName: string;
  wholesalerContact: string;
  wholesalerPhone: string;
  wholesalerEmail: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
};

export type TenderosData = {
  currentUser: TenderosUser | null;
  association: {
    name: string;
    neighborhood: string;
    city: string;
    cutoffDay: number;
    cutoffTime: string;
    nextCutoff: string;
  };
  products: TenderosProduct[];
  shopkeepers: TenderosShopkeeper[];
  inventories: TenderosInventory[];
  wholesalers: TenderosWholesaler[];
  offers: TenderosOffer[];
  recommendations: TenderosRecommendation[];
  masterOrder: { status: string; lastUpdated: string };
};

export type TenderosPageKey =
  | 'dashboard'
  | 'products'
  | 'shopkeepers'
  | 'inventory'
  | 'master'
  | 'recommendations'
  | 'wholesalers'
  | 'offers'
  | 'settings'
  | 'myinventory'
  | 'myrecommendations'
  | 'myoffers';

export type TenderosNavItem = {
  id: TenderosPageKey;
  icon: string;
  label: string;
  badge?: boolean;
};

export const TENDEROS_STORAGE_KEY = 'tenderosUnidos_v3';

export const DEFAULT_TENDEROS_DATA: TenderosData = {
  currentUser: null,
  association: {
    name: 'Asociación de Tenderos Barrio El Progreso',
    neighborhood: 'Barrio El Progreso',
    city: 'Bogotá',
    cutoffDay: 15,
    cutoffTime: '18:00',
    nextCutoff: '2026-12-15',
  },
  products: [
    { id: 1, name: 'Cerveza Club Colombia 330ml', category: 'Cerveza', unit: 'Six-pack' },
    { id: 2, name: 'Cerveza Poker 330ml', category: 'Cerveza', unit: 'Six-pack' },
    { id: 3, name: 'Gaseosa Coca-Cola 1.5L', category: 'Gaseosa', unit: 'Unidad' },
    { id: 4, name: 'Gaseosa Postobón 1.5L', category: 'Gaseosa', unit: 'Unidad' },
    { id: 5, name: 'Chocolate Jet', category: 'Chocolate', unit: 'Caja (24u)' },
    { id: 6, name: 'Chocolate Jumbo', category: 'Chocolate', unit: 'Caja (12u)' },
    { id: 7, name: 'Pan tajado Bimbo', category: 'Pan', unit: 'Unidad' },
    { id: 8, name: 'Pan Molido', category: 'Pan', unit: 'Bolsa 500g' },
    { id: 9, name: 'Arroz Diana 1kg', category: 'Granos', unit: 'Bolsa' },
    { id: 10, name: 'Lenteja 500g', category: 'Granos', unit: 'Bolsa' },
    { id: 11, name: 'Frijol cargamento 500g', category: 'Granos', unit: 'Bolsa' },
    { id: 12, name: 'Aceite Vegetal 900ml', category: 'Abarrotes', unit: 'Unidad' },
    { id: 13, name: 'Azúcar 1kg', category: 'Abarrotes', unit: 'Bolsa' },
    { id: 14, name: 'Leche en polvo 400g', category: 'Lácteos', unit: 'Bolsa' },
  ],
  shopkeepers: [
    { id: 1, name: 'Don José Ramírez', shop: 'Minimercado La Esquina', phone: '3001234567', active: true },
    { id: 2, name: 'Doña María López', shop: 'Tienda Doña Mary', phone: '3007654321', active: true },
    { id: 3, name: 'Pedro Sánchez', shop: 'Almacén Pedro', phone: '3009876543', active: true },
    { id: 4, name: 'Ana Torres', shop: 'La Despensa de Ana', phone: '3001112233', active: true },
  ],
  inventories: [
    {
      shopkeeperId: 1,
      items: [
        { productId: 1, qty: 20 },
        { productId: 3, qty: 30 },
        { productId: 5, qty: 5 },
        { productId: 9, qty: 40 },
        { productId: 11, qty: 25 },
        { productId: 13, qty: 30 },
      ],
    },
    {
      shopkeeperId: 2,
      items: [
        { productId: 2, qty: 15 },
        { productId: 3, qty: 25 },
        { productId: 6, qty: 8 },
        { productId: 7, qty: 20 },
        { productId: 10, qty: 15 },
        { productId: 12, qty: 18 },
      ],
    },
    {
      shopkeeperId: 3,
      items: [
        { productId: 1, qty: 25 },
        { productId: 4, qty: 20 },
        { productId: 8, qty: 30 },
        { productId: 9, qty: 50 },
        { productId: 14, qty: 12 },
      ],
    },
    {
      shopkeeperId: 4,
      items: [
        { productId: 2, qty: 18 },
        { productId: 3, qty: 35 },
        { productId: 5, qty: 6 },
        { productId: 11, qty: 20 },
        { productId: 13, qty: 25 },
        { productId: 14, qty: 10 },
      ],
    },
  ],
  wholesalers: [
    { id: 1, name: 'Distribuidora Andina', contact: 'Carlos Mendoza', email: 'carlos@andina.com', phone: '3101234567', specialty: 'Cerveza, Gaseosa', rating: 4.8, invitedProducts: [1, 2, 3, 4] },
    { id: 2, name: 'Mayorista El Granero', contact: 'Lucía Vargas', email: 'lucia@granero.com', phone: '3107654321', specialty: 'Granos, Abarrotes', rating: 4.6, invitedProducts: [9, 10, 11, 12, 13] },
    { id: 3, name: 'Dulces y Chocolates S.A.', contact: 'Roberto Díaz', email: 'roberto@dulces.com', phone: '3109876543', specialty: 'Chocolates, Pan', rating: 4.9, invitedProducts: [5, 6, 7, 8] },
    { id: 4, name: 'Lácteos del Valle', contact: 'Patricia Gómez', email: 'patricia@lacteos.com', phone: '3101112233', specialty: 'Lácteos', rating: 4.5, invitedProducts: [14] },
  ],
  offers: [
    {
      id: 1,
      wholesalerId: 1,
      createdAt: '2026-12-10',
      validUntil: '2026-12-20',
      items: [
        { productId: 1, qty: 45, unitPrice: 18000, discount: 5 },
        { productId: 3, qty: 90, unitPrice: 4500, discount: 8 },
      ],
      deliveryDays: 2,
      transportCost: 50000,
      notes: 'Entrega en bodega central del barrio. Pago a 15 días.',
      status: 'pending',
    },
    {
      id: 2,
      wholesalerId: 2,
      createdAt: '2026-12-11',
      validUntil: '2026-12-22',
      items: [
        { productId: 9, qty: 90, unitPrice: 3800, discount: 10 },
        { productId: 11, qty: 45, unitPrice: 5200, discount: 7 },
        { productId: 13, qty: 55, unitPrice: 3200, discount: 5 },
      ],
      deliveryDays: 1,
      transportCost: 35000,
      notes: 'Entrega gratuita por volumen. Pago contra entrega.',
      status: 'pending',
    },
  ],
  recommendations: [
    {
      id: 1,
      shopkeeperId: 1,
      productId: 12,
      wholesalerName: 'Aceites La Campiña',
      wholesalerContact: 'Jorge Peña',
      wholesalerPhone: '3155551234',
      wholesalerEmail: 'ventas@lacampana.com',
      reason: 'Tienen los mejores precios en aceite vegetal y entregan en 24h.',
      status: 'pending',
      createdAt: '2026-12-15',
    },
    {
      id: 2,
      shopkeeperId: 2,
      productId: 10,
      wholesalerName: 'Granos del Campo',
      wholesalerContact: 'Marta Ruiz',
      wholesalerPhone: '3155559876',
      wholesalerEmail: '',
      reason: 'Excelente calidad en lentejas y precios mayoristas muy competitivos.',
      status: 'pending',
      createdAt: '2026-12-16',
    },
  ],
  masterOrder: { status: 'open', lastUpdated: '2026-12-18' },
};

export const TENDEROS_ROLE_LABELS: Record<TenderosRole, string> = {
  admin: 'Administrador',
  tendero: 'Tendero',
  mayorista: 'Mayorista',
};

export const TENDEROS_NAV_ITEMS: Record<TenderosRole, TenderosNavItem[]> = {
  admin: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'products', icon: '📦', label: 'Productos' },
    { id: 'shopkeepers', icon: '🛒', label: 'Tenderos' },
    { id: 'inventory', icon: '📋', label: 'Inventarios' },
    { id: 'master', icon: '📑', label: 'Pedido Maestro' },
    { id: 'recommendations', icon: '💡', label: 'Recomendaciones', badge: true },
    { id: 'wholesalers', icon: '🚚', label: 'Mayoristas' },
    { id: 'offers', icon: '💰', label: 'Ofertas' },
    { id: 'settings', icon: '⚙️', label: 'Configuración' },
  ],
  tendero: [
    { id: 'dashboard', icon: '📊', label: 'Mi Panel' },
    { id: 'myinventory', icon: '📋', label: 'Mi Inventario' },
    { id: 'myrecommendations', icon: '💡', label: 'Mis Recomendaciones' },
    { id: 'master', icon: '📑', label: 'Pedido Maestro' },
    { id: 'offers', icon: '💰', label: 'Ofertas Activas' },
  ],
  mayorista: [
    { id: 'dashboard', icon: '📊', label: 'Mi Panel' },
    { id: 'master', icon: '📑', label: 'Pedido Maestro' },
    { id: 'myoffers', icon: '💰', label: 'Mis Ofertas' },
  ],
};

export const TENDEROS_PAGE_TITLES: Record<TenderosPageKey, [string, string]> = {
  dashboard: ['Dashboard', 'Resumen general de la asociación'],
  products: ['Productos', 'Catálogo común de la asociación'],
  shopkeepers: ['Tenderos', 'Miembros de la asociación'],
  inventory: ['Inventarios', 'Pedidos individuales de cada tendero'],
  master: ['Pedido Maestro', 'Consolidado de todos los tenderos'],
  recommendations: ['Recomendaciones', 'Sugerencias enviadas por los tenderos'],
  wholesalers: ['Mayoristas', 'Distribuidores invitados'],
  offers: ['Ofertas', 'Propuestas de mayoristas'],
  settings: ['Configuración', 'Ajustes de la asociación'],
  myinventory: ['Mi Inventario', 'Actualiza los productos que necesitas'],
  myrecommendations: ['Mis Recomendaciones', 'Mayoristas que has recomendado'],
  myoffers: ['Mis Ofertas', 'Gestiona tus propuestas'],
};

export function createDefaultTenderosData(): TenderosData {
  return JSON.parse(JSON.stringify(DEFAULT_TENDEROS_DATA)) as TenderosData;
}

export function loadTenderosData(): TenderosData {
  try {
    const stored = window.localStorage.getItem(TENDEROS_STORAGE_KEY);
    if (!stored) return createDefaultTenderosData();
    const parsed = JSON.parse(stored) as Partial<TenderosData>;
    const defaults = createDefaultTenderosData();
    return {
      ...defaults,
      ...parsed,
      association: { ...defaults.association, ...(parsed.association ?? {}) },
      masterOrder: { ...defaults.masterOrder, ...(parsed.masterOrder ?? {}) },
    };
  } catch {
    return createDefaultTenderosData();
  }
}

export function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export function money(value: number): string {
  return `$${Math.round(value).toLocaleString('es-CO')}`;
}

export function getProduct(data: TenderosData, id: number): TenderosProduct {
  return data.products.find(product => product.id === id) ?? { id, name: 'Producto', category: 'Sin categoría', unit: 'Unidad' };
}

export function getShopkeeper(data: TenderosData, id: number): TenderosShopkeeper {
  return data.shopkeepers.find(shopkeeper => shopkeeper.id === id) ?? { id, name: 'Tendero', shop: 'Sin tienda', phone: '', active: false };
}

export function getWholesaler(data: TenderosData, id: number): TenderosWholesaler {
  return data.wholesalers.find(wholesaler => wholesaler.id === id) ?? {
    id,
    name: 'Mayorista',
    contact: '',
    email: '',
    phone: '',
    specialty: '',
    rating: 5,
    invitedProducts: [],
  };
}

export type TenderosMasterRow = {
  product: TenderosProduct;
  totalQty: number;
  shops: { shopkeeperId: number; qty: number }[];
  offers: { wholesalerId: number; price: number; discount: number }[];
};

export function calcMaster(data: TenderosData): TenderosMasterRow[] {
  const totals: Record<number, { total: number; shops: { shopkeeperId: number; qty: number }[] }> = {};
  data.inventories.forEach(inventory => {
    inventory.items.forEach(item => {
      if (!totals[item.productId]) totals[item.productId] = { total: 0, shops: [] };
      totals[item.productId].total += item.qty;
      totals[item.productId].shops.push({ shopkeeperId: inventory.shopkeeperId, qty: item.qty });
    });
  });
  return Object.entries(totals).map(([productId, detail]) => {
    const id = Number(productId);
    const product = getProduct(data, id);
    const offers: { wholesalerId: number; price: number; discount: number }[] = [];
    data.offers.forEach(offer => {
      const item = offer.items.find(offerItem => offerItem.productId === id);
      if (item) {
        offers.push({
          wholesalerId: offer.wholesalerId,
          price: item.unitPrice * (1 - item.discount / 100),
          discount: item.discount,
        });
      }
    });
    return { product, totalQty: detail.total, shops: detail.shops, offers };
  });
}

export function calcMasterTotal(data: TenderosData): number {
  return calcMaster(data).reduce((total, row) => {
    const bestPrice = row.offers.length > 0
      ? Math.min(...row.offers.map(offer => offer.price))
      : row.product.id * 100 + 1000;
    return total + bestPrice * row.totalQty;
  }, 0);
}

export function getTopProducts(data: TenderosData) {
  const totals: Record<number, { total: number; shops: Set<number> }> = {};
  data.inventories.forEach(inventory => {
    inventory.items.forEach(item => {
      if (!totals[item.productId]) totals[item.productId] = { total: 0, shops: new Set<number>() };
      totals[item.productId].total += item.qty;
      totals[item.productId].shops.add(inventory.shopkeeperId);
    });
  });
  return Object.entries(totals)
    .map(([productId, detail]) => ({
      ...getProduct(data, Number(productId)),
      total: detail.total,
      shops: detail.shops.size,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
}

export function offerTotal(offer: TenderosOffer): number {
  return offer.items.reduce((sum, item) => sum + item.qty * item.unitPrice * (1 - item.discount / 100), 0) + offer.transportCost;
}

export function recommendationStatusLabel(status: TenderosRecommendation['status']): string {
  if (status === 'pending') return 'Pendiente';
  if (status === 'approved') return 'Aprobada';
  return 'Rechazada';
}
