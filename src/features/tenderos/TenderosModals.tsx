import { useState, type ReactNode } from 'react';
import {
  getProduct,
  getShopkeeper,
  getWholesaler,
  todayIso,
  type TenderosData,
  type TenderosOffer,
  type TenderosRecommendation,
  type TenderosShopkeeper,
  type TenderosWholesaler,
} from './tenderosData';

export type UpdateTenderosData = (updater: (current: TenderosData) => TenderosData) => void;

type ModalBaseProps = {
  data: TenderosData;
  onClose: () => void;
  toast: (message: string) => void;
  updateData: UpdateTenderosData;
};

type ModalShellProps = {
  children: ReactNode;
  onClose: () => void;
  labelledBy?: string;
};

function ModalShell({ children, onClose, labelledBy }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 bg-black/50 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 fade-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl modal-sheet slide-up max-h-[92vh] sm:max-h-[90vh] overflow-hidden flex flex-col">
        <div className="overflow-y-auto scrollbar flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ProductModal({ onClose, toast, updateData }: ModalBaseProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('');

  const save = () => {
    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const trimmedUnit = unit.trim();
    if (!trimmedName || !trimmedCategory || !trimmedUnit) {
      toast('Completa todos los campos');
      return;
    }
    updateData(current => ({
      ...current,
      products: [...current.products, { id: Date.now(), name: trimmedName, category: trimmedCategory, unit: trimmedUnit }],
    }));
    onClose();
    toast('Producto agregado');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-product-modal-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-product-modal-title" className="font-bold text-lg mb-4">Nuevo producto</h3>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Nombre</label>
            <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Cerveza Poker 330ml" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Categoría</label>
            <input value={category} onChange={event => setCategory(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Cerveza" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Unidad de medida</label>
            <input value={unit} onChange={event => setUnit(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Six-pack" />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold touch-target">Guardar</button>
        </div>
      </div>
    </ModalShell>
  );
}

export function ShopkeeperModal({ onClose, toast, updateData }: ModalBaseProps) {
  const [name, setName] = useState('');
  const [shop, setShop] = useState('');
  const [phone, setPhone] = useState('');

  const save = () => {
    const trimmedName = name.trim();
    const trimmedShop = shop.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName || !trimmedShop || !trimmedPhone) {
      toast('Completa todos los campos');
      return;
    }
    const id = Date.now();
    updateData(current => ({
      ...current,
      shopkeepers: [...current.shopkeepers, { id, name: trimmedName, shop: trimmedShop, phone: trimmedPhone, active: true }],
      inventories: [...current.inventories, { shopkeeperId: id, items: [] }],
    }));
    onClose();
    toast('Tendero invitado');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-shopkeeper-modal-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-shopkeeper-modal-title" className="font-bold text-lg mb-4">Invitar nuevo tendero</h3>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Nombre completo</label>
            <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Nombre de la tienda</label>
            <input value={shop} onChange={event => setShop(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Teléfono</label>
            <input value={phone} onChange={event => setPhone(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold touch-target">Invitar</button>
        </div>
      </div>
    </ModalShell>
  );
}

type AddItemModalProps = ModalBaseProps & {
  shopkeeperId: number;
};

export function AddItemModal({ data, onClose, updateData, shopkeeperId }: AddItemModalProps) {
  const inventory = data.inventories.find(item => item.shopkeeperId === shopkeeperId);
  const existingIds = inventory ? inventory.items.map(item => item.productId) : [];
  const available = data.products.filter(product => !existingIds.includes(product.id));

  const addItem = (productId: number) => {
    updateData(current => ({
      ...current,
      inventories: current.inventories.map(item => {
        if (item.shopkeeperId !== shopkeeperId) return item;
        if (item.items.some(entry => entry.productId === productId)) return item;
        return { ...item, items: [...item.items, { productId, qty: 1 }] };
      }),
    }));
    onClose();
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-add-item-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-add-item-title" className="font-bold text-lg mb-4">Agregar producto</h3>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto scrollbar">
          {available.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">Ya tienes todos los productos</p>
          ) : available.map(product => (
            <div key={product.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:border-brand-400 gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{product.name}</div>
                <div className="text-xs text-slate-500">{product.category} · {product.unit}</div>
              </div>
              <button type="button" onClick={() => addItem(product.id)} className="px-3 py-2 bg-brand-600 text-white rounded-lg text-xs font-semibold shrink-0 touch-target">Agregar</button>
            </div>
          ))}
        </div>
        <button type="button" onClick={onClose} className="w-full mt-4 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cerrar</button>
      </div>
    </ModalShell>
  );
}

type RecommendModalProps = ModalBaseProps & {
  productId: number;
  shopkeeperId: number;
};

export function RecommendModal({ data, productId, shopkeeperId, onClose, toast, updateData }: RecommendModalProps) {
  const product = getProduct(data, productId);
  const [recType, setRecType] = useState<'existing' | 'new'>('existing');
  const [existingId, setExistingId] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');

  const save = () => {
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      toast('Indica el motivo');
      return;
    }
    let wholesalerName = '';
    let wholesalerContact = '';
    let wholesalerPhone = '';
    let wholesalerEmail = '';
    let existingWholesalerId: number | null = null;

    if (recType === 'existing') {
      const selectedId = Number(existingId);
      if (!selectedId) {
        toast('Selecciona un mayorista');
        return;
      }
      const wholesaler = getWholesaler(data, selectedId);
      existingWholesalerId = selectedId;
      wholesalerName = wholesaler.name;
      wholesalerContact = wholesaler.contact;
      wholesalerPhone = wholesaler.phone;
      wholesalerEmail = wholesaler.email;
    } else {
      wholesalerName = name.trim();
      wholesalerContact = contact.trim();
      wholesalerPhone = phone.trim();
      wholesalerEmail = email.trim();
      if (!wholesalerName) {
        toast('Indica el nombre');
        return;
      }
    }

    const duplicate = data.recommendations.find(recommendation => (
      recommendation.shopkeeperId === shopkeeperId
      && recommendation.productId === productId
      && recommendation.status === 'pending'
      && (existingWholesalerId
        ? recommendation.existingWholesalerId === existingWholesalerId
        : recommendation.wholesalerName.toLowerCase() === wholesalerName.toLowerCase())
    ));
    if (duplicate) {
      toast('Ya recomendaste este mayorista para este producto');
      return;
    }

    updateData(current => ({
      ...current,
      recommendations: [
        ...current.recommendations,
        {
          id: Date.now(),
          shopkeeperId,
          productId,
          existingWholesalerId,
          wholesalerName,
          wholesalerContact,
          wholesalerPhone,
          wholesalerEmail,
          reason: trimmedReason,
          status: 'pending',
          createdAt: todayIso(),
        },
      ],
    }));
    onClose();
    toast('Recomendación enviada');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-recommend-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-violet-100 text-violet-700 rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0">💡</div>
          <div className="min-w-0">
            <h3 id="tenderos-recommend-title" className="font-bold text-base sm:text-lg">Recomendar mayorista</h3>
            <p className="text-xs text-slate-500 truncate">Para: <strong>{product.name}</strong></p>
          </div>
        </div>

        <div className="p-3 bg-violet-50 border border-violet-200 rounded-lg mb-4 text-xs text-violet-800">
          Tu recomendación será revisada por el administrador. Si es aprobada, el mayorista será invitado.
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-2">Tipo de recomendación</label>
            <div className="grid grid-cols-2 gap-2">
              <label className={`p-2.5 sm:p-3 border-2 rounded-lg cursor-pointer text-center ${recType === 'existing' ? 'border-violet-500 bg-violet-50' : 'border-slate-200 hover:border-violet-300'}`}>
                <input type="radio" name="rec-type" value="existing" className="hidden" checked={recType === 'existing'} onChange={() => setRecType('existing')} />
                <div className={`font-semibold text-xs sm:text-sm ${recType === 'existing' ? 'text-violet-700' : ''}`}>🏢 Existente</div>
                <div className="text-xs text-slate-500 mt-0.5 hidden sm:block">Ya trabaja con la asociación</div>
              </label>
              <label className={`p-2.5 sm:p-3 border-2 rounded-lg cursor-pointer text-center ${recType === 'new' ? 'border-violet-500 bg-violet-50' : 'border-slate-200 hover:border-violet-300'}`}>
                <input type="radio" name="rec-type" value="new" className="hidden" checked={recType === 'new'} onChange={() => setRecType('new')} />
                <div className={`font-semibold text-xs sm:text-sm ${recType === 'new' ? 'text-violet-700' : ''}`}>🆕 Nuevo</div>
                <div className="text-xs text-slate-500 mt-0.5 hidden sm:block">Aún no está invitado</div>
              </label>
            </div>
          </div>

          {recType === 'existing' && (
            <div>
              <label className="text-xs font-semibold text-slate-600">Selecciona un mayorista</label>
              <select value={existingId} onChange={event => setExistingId(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target">
                <option value="">-- Selecciona --</option>
                {data.wholesalers.map(wholesaler => (
                  <option key={wholesaler.id} value={wholesaler.id}>{wholesaler.name} · {wholesaler.specialty}</option>
                ))}
              </select>
            </div>
          )}

          {recType === 'new' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Nombre del mayorista *</label>
                <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Distribuidora XYZ" />
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Contacto</label>
                  <input value={contact} onChange={event => setContact(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Teléfono</label>
                  <input value={phone} onChange={event => setPhone(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Email (opcional)</label>
                <input type="email" value={email} onChange={event => setEmail(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-600">¿Por qué lo recomiendas? *</label>
            <textarea rows={3} value={reason} onChange={event => setReason(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Tiene buenos precios, entrega rápida..." />
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold touch-target">Enviar</button>
        </div>
      </div>
    </ModalShell>
  );
}

type ProductRecommendationsModalProps = ModalBaseProps & {
  productId: number;
  shopkeeperId: number;
  onNewRecommendation: (productId: number) => void;
};

export function ProductRecommendationsModal({
  data,
  productId,
  shopkeeperId,
  onClose,
  onNewRecommendation,
}: ProductRecommendationsModalProps) {
  const product = getProduct(data, productId);
  const recommendations = data.recommendations.filter(recommendation => (
    recommendation.shopkeeperId === shopkeeperId && recommendation.productId === productId
  ));

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-product-recommendations-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-violet-100 text-violet-700 rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0">💡</div>
          <div className="min-w-0">
            <h3 id="tenderos-product-recommendations-title" className="font-bold text-base sm:text-lg">Mis recomendaciones</h3>
            <p className="text-xs text-slate-500 truncate">Para: <strong>{product.name}</strong></p>
          </div>
        </div>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto scrollbar">
          {recommendations.map(recommendation => (
            <div key={recommendation.id} className="p-3 border border-slate-200 rounded-lg">
              <div className="flex items-start justify-between mb-2 gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm truncate">{recommendation.wholesalerName}</div>
                  <div className="text-xs text-slate-500 truncate">{recommendation.wholesalerContact || 'Sin contacto'} {recommendation.wholesalerPhone ? `· ${recommendation.wholesalerPhone}` : ''}</div>
                </div>
                <span className={`px-2 py-0.5 text-xs rounded-full shrink-0 ${recommendation.status === 'pending' ? 'bg-amber-100 text-amber-700' : recommendation.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {recommendation.status === 'pending' ? 'Pendiente' : recommendation.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                </span>
              </div>
              <div className="text-xs text-slate-700 italic">&quot;{recommendation.reason}&quot;</div>
              <div className="text-xs text-slate-400 mt-1">Enviada: {recommendation.createdAt}</div>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cerrar</button>
          <button type="button" onClick={() => onNewRecommendation(productId)} className="flex-1 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold touch-target">+ Nueva</button>
        </div>
      </div>
    </ModalShell>
  );
}

type BulkRecommendModalProps = ModalBaseProps & {
  shopkeeperId: number;
};

export function BulkRecommendModal({ data, shopkeeperId, onClose, toast, updateData }: BulkRecommendModalProps) {
  const inventory = data.inventories.find(item => item.shopkeeperId === shopkeeperId);
  const items = inventory ? inventory.items : [];
  const [recType, setRecType] = useState<'existing' | 'new'>('existing');
  const [existingId, setExistingId] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<number[]>([]);
  const [reason, setReason] = useState('');

  const toggleProduct = (productId: number) => {
    setSelectedProducts(previous => (
      previous.includes(productId) ? previous.filter(id => id !== productId) : [...previous, productId]
    ));
  };

  const save = () => {
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      toast('Indica el motivo');
      return;
    }
    if (selectedProducts.length === 0) {
      toast('Selecciona al menos un producto');
      return;
    }

    let wholesalerName = '';
    let wholesalerContact = '';
    let wholesalerPhone = '';
    let wholesalerEmail = '';
    let existingWholesalerId: number | null = null;

    if (recType === 'existing') {
      const selectedId = Number(existingId);
      if (!selectedId) {
        toast('Selecciona un mayorista');
        return;
      }
      const wholesaler = getWholesaler(data, selectedId);
      existingWholesalerId = selectedId;
      wholesalerName = wholesaler.name;
      wholesalerContact = wholesaler.contact;
      wholesalerPhone = wholesaler.phone;
      wholesalerEmail = wholesaler.email;
    } else {
      wholesalerName = name.trim();
      wholesalerContact = contact.trim();
      wholesalerPhone = phone.trim();
      if (!wholesalerName) {
        toast('Indica el nombre');
        return;
      }
    }

    const newRecommendations: TenderosRecommendation[] = [];
    selectedProducts.forEach((productId, index) => {
      const duplicate = data.recommendations.find(recommendation => (
        recommendation.shopkeeperId === shopkeeperId
        && recommendation.productId === productId
        && recommendation.status === 'pending'
        && (existingWholesalerId
          ? recommendation.existingWholesalerId === existingWholesalerId
          : recommendation.wholesalerName.toLowerCase() === wholesalerName.toLowerCase())
      ));
      if (!duplicate) {
        newRecommendations.push({
          id: Date.now() + productId + index,
          shopkeeperId,
          productId,
          existingWholesalerId,
          wholesalerName,
          wholesalerContact,
          wholesalerPhone,
          wholesalerEmail,
          reason: trimmedReason,
          status: 'pending',
          createdAt: todayIso(),
        });
      }
    });

    if (newRecommendations.length === 0) {
      toast('Ya habías recomendado este mayorista');
      return;
    }

    updateData(current => ({
      ...current,
      recommendations: [...current.recommendations, ...newRecommendations],
    }));
    onClose();
    const added = newRecommendations.length;
    toast(`${added} recomendación${added > 1 ? 'es' : ''} enviada${added > 1 ? 's' : ''}`);
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-bulk-recommend-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-violet-100 text-violet-700 rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0">💡</div>
          <div className="min-w-0">
            <h3 id="tenderos-bulk-recommend-title" className="font-bold text-base sm:text-lg">Recomendar mayorista</h3>
            <p className="text-xs text-slate-500">Selecciona uno o varios productos</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-2">Tipo de recomendación</label>
            <div className="grid grid-cols-2 gap-2">
              <label className={`p-2.5 sm:p-3 border-2 rounded-lg cursor-pointer text-center ${recType === 'existing' ? 'border-violet-500 bg-violet-50' : 'border-slate-200 hover:border-violet-300'}`}>
                <input type="radio" name="bulk-type" value="existing" className="hidden" checked={recType === 'existing'} onChange={() => setRecType('existing')} />
                <div className={`font-semibold text-xs sm:text-sm ${recType === 'existing' ? 'text-violet-700' : ''}`}>🏢 Existente</div>
              </label>
              <label className={`p-2.5 sm:p-3 border-2 rounded-lg cursor-pointer text-center ${recType === 'new' ? 'border-violet-500 bg-violet-50' : 'border-slate-200 hover:border-violet-300'}`}>
                <input type="radio" name="bulk-type" value="new" className="hidden" checked={recType === 'new'} onChange={() => setRecType('new')} />
                <div className={`font-semibold text-xs sm:text-sm ${recType === 'new' ? 'text-violet-700' : ''}`}>🆕 Nuevo</div>
              </label>
            </div>
          </div>

          {recType === 'existing' && (
            <div>
              <label className="text-xs font-semibold text-slate-600">Selecciona un mayorista</label>
              <select value={existingId} onChange={event => setExistingId(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target">
                <option value="">-- Selecciona --</option>
                {data.wholesalers.map(wholesaler => (
                  <option key={wholesaler.id} value={wholesaler.id}>{wholesaler.name} · {wholesaler.specialty}</option>
                ))}
              </select>
            </div>
          )}

          {recType === 'new' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Nombre del mayorista *</label>
                <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Contacto</label>
                  <input value={contact} onChange={event => setContact(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Teléfono</label>
                  <input value={phone} onChange={event => setPhone(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-2">Productos a asociar *</label>
            <div className="space-y-1 max-h-48 overflow-y-auto scrollbar border border-slate-200 rounded-lg p-2">
              {items.map(item => {
                const product = getProduct(data, item.productId);
                return (
                  <label key={item.productId} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer touch-target">
                    <input type="checkbox" checked={selectedProducts.includes(product.id)} onChange={() => toggleProduct(product.id)} className="w-5 h-5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{product.name}</div>
                      <div className="text-xs text-slate-500">{product.category} · {item.qty} {product.unit}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">Motivo *</label>
            <textarea rows={3} value={reason} onChange={event => setReason(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Buenos precios, entrega rápida..." />
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold touch-target">Enviar</button>
        </div>
      </div>
    </ModalShell>
  );
}

type InviteWholesalerModalProps = ModalBaseProps & {
  recommendation: TenderosRecommendation;
};

export function InviteWholesalerModal({ data: _data, recommendation, onClose, toast, updateData }: InviteWholesalerModalProps) {
  const [name, setName] = useState(recommendation.wholesalerName);
  const [contact, setContact] = useState(recommendation.wholesalerContact);
  const [phone, setPhone] = useState(recommendation.wholesalerPhone);
  const [email, setEmail] = useState(recommendation.wholesalerEmail);
  const [specialty, setSpecialty] = useState('');

  const save = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast('Indica el nombre');
      return;
    }
    const newWholesaler: TenderosWholesaler = {
      id: Date.now(),
      name: trimmedName,
      contact: contact.trim(),
      phone: phone.trim(),
      email: email.trim(),
      specialty: specialty.trim() || 'Por definir',
      rating: 5.0,
      invitedProducts: [recommendation.productId],
    };
    updateData(current => ({
      ...current,
      wholesalers: [...current.wholesalers, newWholesaler],
      recommendations: current.recommendations.map(item => (
        item.id === recommendation.id ? { ...item, status: 'approved' } : item
      )),
    }));
    onClose();
    toast(`${trimmedName} ha sido invitado`);
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-invite-wholesaler-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0">🚚</div>
          <div className="min-w-0">
            <h3 id="tenderos-invite-wholesaler-title" className="font-bold text-base sm:text-lg">Invitar nuevo mayorista</h3>
            <p className="text-xs text-slate-500">Completa los datos para invitarlo</p>
          </div>
        </div>
        <div className="p-3 bg-violet-50 border border-violet-200 rounded-lg mb-4 text-xs text-violet-900">
          <strong>Datos sugeridos:</strong><br />
          Nombre: {recommendation.wholesalerName}
          {recommendation.wholesalerContact && <><br />Contacto: {recommendation.wholesalerContact}</>}
          {recommendation.wholesalerPhone && <><br />Tel: {recommendation.wholesalerPhone}</>}
          {recommendation.wholesalerEmail && <><br />Email: {recommendation.wholesalerEmail}</>}
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Nombre empresa</label>
            <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Contacto</label>
              <input value={contact} onChange={event => setContact(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Teléfono</label>
              <input value={phone} onChange={event => setPhone(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Email</label>
            <input type="email" value={email} onChange={event => setEmail(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Especialidad</label>
            <input value={specialty} onChange={event => setSpecialty(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" placeholder="Ej: Cerveza, Gaseosa" />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold touch-target">Invitar</button>
        </div>
      </div>
    </ModalShell>
  );
}

type ContactShopkeeperModalProps = ModalBaseProps & {
  shopkeeper: TenderosShopkeeper;
};

export function ContactShopkeeperModal({ shopkeeper, onClose }: ContactShopkeeperModalProps) {
  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-contact-shopkeeper-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-brand-500 text-white rounded-xl flex items-center justify-center font-bold text-base sm:text-lg shrink-0">{shopkeeper.name.charAt(0)}</div>
          <div className="min-w-0">
            <h3 id="tenderos-contact-shopkeeper-title" className="font-bold text-base sm:text-lg truncate">Contactar a {shopkeeper.name}</h3>
            <p className="text-xs text-slate-500 truncate">{shopkeeper.shop}</p>
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <div className="p-3 bg-slate-50 rounded-lg flex items-center gap-3">
            <span className="text-lg">📱</span>
            <div className="min-w-0">
              <div className="text-xs text-slate-500">Teléfono</div>
              <div className="font-semibold">{shopkeeper.phone}</div>
            </div>
          </div>
        </div>
        <div className="mt-4 p-3 bg-brand-50 border border-brand-200 rounded-lg text-xs text-brand-900">
          💬 Puedes contactarlo para pedir más detalles sobre la recomendación.
        </div>
        <button type="button" onClick={onClose} className="w-full mt-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold touch-target">Cerrar</button>
      </div>
    </ModalShell>
  );
}

export function WholesalerModal({ onClose, toast, updateData }: ModalBaseProps) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');

  const save = () => {
    const trimmedName = name.trim();
    const trimmedContact = contact.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName || !trimmedContact || !trimmedEmail || !trimmedPhone) {
      toast('Completa los campos');
      return;
    }
    updateData(current => ({
      ...current,
      wholesalers: [
        ...current.wholesalers,
        {
          id: Date.now(),
          name: trimmedName,
          contact: trimmedContact,
          email: trimmedEmail,
          phone: trimmedPhone,
          specialty: specialty.trim(),
          rating: 5.0,
          invitedProducts: [],
        },
      ],
    }));
    onClose();
    toast('Mayorista invitado');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-wholesaler-modal-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-wholesaler-modal-title" className="font-bold text-lg mb-4">Invitar mayorista</h3>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Nombre empresa</label>
            <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Persona de contacto</label>
            <input value={contact} onChange={event => setContact(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Email</label>
            <input type="email" value={email} onChange={event => setEmail(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Teléfono</label>
            <input value={phone} onChange={event => setPhone(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Especialidad</label>
            <input value={specialty} onChange={event => setSpecialty(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold touch-target">Invitar</button>
        </div>
      </div>
    </ModalShell>
  );
}

type EditWholesalerProductsModalProps = ModalBaseProps & {
  wholesalerId: number;
};

export function EditWholesalerProductsModal({ data, wholesalerId, onClose, updateData }: EditWholesalerProductsModalProps) {
  const wholesaler = getWholesaler(data, wholesalerId);

  const toggleProduct = (productId: number) => {
    updateData(current => ({
      ...current,
      wholesalers: current.wholesalers.map(item => {
        if (item.id !== wholesalerId) return item;
        const invitedProducts = item.invitedProducts.includes(productId)
          ? item.invitedProducts.filter(id => id !== productId)
          : [...item.invitedProducts, productId];
        return { ...item, invitedProducts };
      }),
    }));
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-edit-wholesaler-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-edit-wholesaler-title" className="font-bold text-base sm:text-lg mb-1">Productos para {wholesaler.name}</h3>
        <p className="text-xs text-slate-500 mb-4">Selecciona sobre qué productos puede ofertar</p>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto scrollbar">
          {data.products.map(product => (
            <label key={product.id} className="flex items-center gap-3 p-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer touch-target">
              <input type="checkbox" checked={wholesaler.invitedProducts.includes(product.id)} onChange={() => toggleProduct(product.id)} className="w-5 h-5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{product.name}</div>
                <div className="text-xs text-slate-500">{product.category}</div>
              </div>
            </label>
          ))}
        </div>
        <button type="button" onClick={onClose} className="w-full mt-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold touch-target">Listo</button>
      </div>
    </ModalShell>
  );
}

type NewOfferModalProps = ModalBaseProps & {
  wholesalerId: number;
};

type OfferProductForm = {
  checked: boolean;
  qty: string;
  unitPrice: string;
  discount: string;
};

export function NewOfferModal({ data, wholesalerId, onClose, toast, updateData }: NewOfferModalProps) {
  const wholesaler = getWholesaler(data, wholesalerId);
  const availableProducts = data.products.filter(product => wholesaler.invitedProducts.includes(product.id));
  const [days, setDays] = useState('2');
  const [transport, setTransport] = useState('50000');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [productForms, setProductForms] = useState<Record<number, OfferProductForm>>(() => (
    Object.fromEntries(availableProducts.map(product => [product.id, { checked: false, qty: '10', unitPrice: '1000', discount: '0' }]))
  ));

  const updateProductForm = (productId: number, patch: Partial<OfferProductForm>) => {
    setProductForms(previous => ({
      ...previous,
      [productId]: { ...previous[productId], ...patch },
    }));
  };

  const save = () => {
    const items = availableProducts
      .filter(product => productForms[product.id]?.checked)
      .map(product => ({
        productId: product.id,
        qty: parseInt(productForms[product.id].qty || '0', 10) || 0,
        unitPrice: parseInt(productForms[product.id].unitPrice || '0', 10) || 0,
        discount: parseInt(productForms[product.id].discount || '0', 10) || 0,
      }));

    if (items.length === 0) {
      toast('Selecciona al menos un producto');
      return;
    }
    if (!validUntil) {
      toast('Indica fecha de validez');
      return;
    }

    const newOffer: TenderosOffer = {
      id: Date.now(),
      wholesalerId: wholesaler.id,
      createdAt: todayIso(),
      validUntil,
      items,
      deliveryDays: parseInt(days || '0', 10) || 0,
      transportCost: parseInt(transport || '0', 10) || 0,
      notes,
      status: 'pending',
    };
    updateData(current => ({
      ...current,
      offers: [...current.offers, newOffer],
    }));
    onClose();
    toast('Oferta enviada');
  };

  return (
    <ModalShell onClose={onClose} labelledBy="tenderos-new-offer-title">
      <div className="p-5 sm:p-6">
        <h3 id="tenderos-new-offer-title" className="font-bold text-lg mb-4">Nueva oferta</h3>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Días de entrega</label>
              <input type="number" min="1" value={days} onChange={event => setDays(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Transporte</label>
              <input type="number" value={transport} onChange={event => setTransport(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Válida hasta</label>
            <input type="date" value={validUntil} onChange={event => setValidUntil(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Notas</label>
            <textarea rows={2} value={notes} onChange={event => setNotes(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>

          <div className="pt-2 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-600 mb-2">Productos a ofertar:</div>
            <div className="space-y-2 max-h-64 overflow-y-auto scrollbar">
              {availableProducts.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-4">No tienes productos asignados</p>
              ) : availableProducts.map(product => {
                const form = productForms[product.id];
                return (
                  <div key={product.id} className="p-2.5 border border-slate-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <input type="checkbox" checked={form.checked} onChange={event => updateProductForm(product.id, { checked: event.target.checked })} className="w-5 h-5 shrink-0" />
                      <div className="flex-1 text-xs sm:text-sm font-medium truncate">{product.name}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-xs text-slate-500">Cant.</label>
                        <input type="number" value={form.qty} onChange={event => updateProductForm(product.id, { qty: event.target.value })} className="w-full px-2 py-2 border border-slate-300 rounded touch-target" />
                      </div>
                      <div>
                        <label className="text-xs text-slate-500">Precio/u</label>
                        <input type="number" value={form.unitPrice} onChange={event => updateProductForm(product.id, { unitPrice: event.target.value })} className="w-full px-2 py-2 border border-slate-300 rounded touch-target" />
                      </div>
                      <div>
                        <label className="text-xs text-slate-500">%Dto</label>
                        <input type="number" value={form.discount} onChange={event => updateProductForm(product.id, { discount: event.target.value })} className="w-full px-2 py-2 border border-slate-300 rounded touch-target" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold touch-target">Cancelar</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold touch-target">Enviar</button>
        </div>
      </div>
    </ModalShell>
  );
}

export type TenderosModalState =
  | { type: 'product' }
  | { type: 'shopkeeper' }
  | { type: 'addItem' }
  | { type: 'recommend'; productId: number }
  | { type: 'viewRecommendations'; productId: number }
  | { type: 'bulkRecommend' }
  | { type: 'inviteWholesaler'; recommendationId: number }
  | { type: 'contactShopkeeper'; shopkeeperId: number }
  | { type: 'wholesaler' }
  | { type: 'editWholesalerProducts'; wholesalerId: number }
  | { type: 'newOffer' };

export function TenderosModalHost({
  modal,
  data,
  currentUserId,
  onClose,
  onOpenModal,
  toast,
  updateData,
}: {
  modal: TenderosModalState;
  data: TenderosData;
  currentUserId: number;
  onClose: () => void;
  onOpenModal: (modal: TenderosModalState) => void;
  toast: (message: string) => void;
  updateData: UpdateTenderosData;
}) {
  const baseProps: ModalBaseProps = { data, onClose, toast, updateData };

  switch (modal.type) {
    case 'product':
      return <ProductModal {...baseProps} />;
    case 'shopkeeper':
      return <ShopkeeperModal {...baseProps} />;
    case 'addItem':
      return <AddItemModal {...baseProps} shopkeeperId={currentUserId} />;
    case 'recommend':
      return <RecommendModal {...baseProps} productId={modal.productId} shopkeeperId={currentUserId} />;
    case 'viewRecommendations':
      return (
        <ProductRecommendationsModal
          {...baseProps}
          productId={modal.productId}
          shopkeeperId={currentUserId}
          onNewRecommendation={productId => onOpenModal({ type: 'recommend', productId })}
        />
      );
    case 'bulkRecommend':
      return <BulkRecommendModal {...baseProps} shopkeeperId={currentUserId} />;
    case 'inviteWholesaler': {
      const recommendation = data.recommendations.find(item => item.id === modal.recommendationId);
      if (!recommendation) return null;
      return <InviteWholesalerModal {...baseProps} recommendation={recommendation} />;
    }
    case 'contactShopkeeper': {
      const shopkeeper = getShopkeeper(data, modal.shopkeeperId);
      return <ContactShopkeeperModal {...baseProps} shopkeeper={shopkeeper} />;
    }
    case 'wholesaler':
      return <WholesalerModal {...baseProps} />;
    case 'editWholesalerProducts':
      return <EditWholesalerProductsModal {...baseProps} wholesalerId={modal.wholesalerId} />;
    case 'newOffer':
      return <NewOfferModal {...baseProps} wholesalerId={currentUserId} />;
    default:
      return null;
  }
}

type StatCardProps = {
  icon: string;
  label: string;
  value: string | number;
  sub: string;
  color: 'brand' | 'navy' | 'emerald' | 'amber' | 'violet';
};

export function TenderosStatCard({ icon, label, value, sub, color }: StatCardProps) {
  const colors: Record<StatCardProps['color'], string> = {
    brand: 'bg-brand-100 text-brand-700',
    navy: 'bg-navy-100 text-navy-700',
    emerald: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    violet: 'bg-violet-100 text-violet-700',
  };
  return (
    <div className="bg-white rounded-2xl p-3 sm:p-5 border border-slate-200">
      <div className={`w-9 h-9 sm:w-10 sm:h-10 ${colors[color]} rounded-xl flex items-center justify-center text-lg sm:text-xl mb-2 sm:mb-3`}>{icon}</div>
      <div className="text-xl sm:text-2xl font-bold truncate">{value}</div>
      <div className="text-xs sm:text-sm font-medium text-slate-700 truncate">{label}</div>
      <div className="text-xs text-slate-500 mt-0.5 truncate">{sub}</div>
    </div>
  );
}

export function TenderosActivityItem({ text, time, icon }: { text: string; time: string; icon: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-sm shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="text-xs sm:text-sm">{text}</div>
        <div className="text-xs text-slate-500">{time}</div>
      </div>
    </div>
  );
}


