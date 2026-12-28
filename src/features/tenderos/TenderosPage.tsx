import { useCallback, useEffect, useRef, useState } from 'react';
import './tenderos.css';
import './tenderos-route.css';
import {
  TENDEROS_NAV_ITEMS,
  TENDEROS_PAGE_TITLES,
  TENDEROS_ROLE_LABELS,
  TENDEROS_STORAGE_KEY,
  calcMaster,
  calcMasterTotal,
  createDefaultTenderosData,
  getProduct,
  getShopkeeper,
  getTopProducts,
  getWholesaler,
  loadTenderosData,
  money,
  offerTotal,
  todayIso,
  type TenderosData,
  type TenderosPageKey,
  type TenderosRole,
  type TenderosUser,
} from './tenderosData';
import {
  TenderosActivityItem,
  TenderosModalHost,
  TenderosStatCard,
  type TenderosModalState,
  type UpdateTenderosData,
} from './TenderosModals';

type ToastFn = (message: string) => void;
type OpenModalFn = (modal: TenderosModalState) => void;
type NavigateFn = (page: TenderosPageKey) => void;

type ViewProps = {
  data: TenderosData;
  updateData: UpdateTenderosData;
  toast: ToastFn;
  openModal: OpenModalFn;
  navigate: NavigateFn;
  user: TenderosUser;
};

function RoleLoginCard({
  role,
  icon,
  iconClassName,
  title,
  description,
  onLogin,
}: {
  role: TenderosRole;
  icon: string;
  iconClassName: string;
  title: string;
  description: string;
  onLogin: (role: TenderosRole) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onLogin(role)}
      className="w-full text-left p-3 sm:p-4 border-2 border-slate-200 rounded-xl hover:border-brand-500 hover:bg-brand-50 transition group active:scale-[0.98]"
    >
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 sm:w-12 sm:h-12 ${iconClassName} rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0`}>{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm sm:text-base">{title}</div>
          <div className="text-xs leading-snug text-slate-500">{description}</div>
        </div>
        <span className="text-slate-400 group-hover:text-brand-500 shrink-0">→</span>
      </div>
    </button>
  );
}

function TenderosLogin({ onLogin }: { onLogin: (role: TenderosRole) => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-brand-500 via-brand-600 to-navy-800 p-4 sm:p-6 lg:p-8">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-4xl w-full grid md:grid-cols-2 overflow-hidden">
        <div className="p-6 sm:p-8 lg:p-10 bg-gradient-to-br from-brand-600 to-navy-800 text-white">
          <div>
            <div className="flex items-center gap-3 mb-4 sm:mb-6">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/20 backdrop-blur rounded-2xl flex items-center justify-center text-2xl sm:text-3xl">🏪</div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold">TenderosUnidos</h1>
                <p className="text-brand-100 text-xs sm:text-sm">Asociación de Tenderos</p>
              </div>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold mb-3 sm:mb-4">Optimiza las compras de tu barrio</h2>
            <p className="text-brand-100 text-sm sm:text-base leading-relaxed">Plataforma colaborativa para que tenderos consoliden sus pedidos y obtengan mejores condiciones de distribuidores y mayoristas.</p>
          </div>
          <ul className="space-y-2 sm:space-y-3 mt-6 sm:mt-8 text-xs sm:text-sm">
            <li className="flex items-center gap-2"><span className="text-brand-300">✓</span> Inventario común de productos</li>
            <li className="flex items-center gap-2"><span className="text-brand-300">✓</span> Pedido Maestro consolidado</li>
            <li className="flex items-center gap-2"><span className="text-brand-300">✓</span> Ofertas competitivas de mayoristas</li>
            <li className="flex items-center gap-2"><span className="text-brand-300">✓</span> Recomendaciones de mayoristas</li>
          </ul>
        </div>
        <div className="p-6 sm:p-8 lg:p-10">
          <h3 className="text-xl sm:text-2xl font-bold mb-2">Iniciar sesión</h3>
          <p className="text-slate-500 mb-5 sm:mb-6 text-sm">Selecciona tu rol para acceder al sistema</p>
          <div className="space-y-3">
            <RoleLoginCard
              role="admin"
              icon="👥"
              iconClassName="bg-navy-100"
              title="Administrador Asociación"
              description="Gestiona la asociación, mayoristas y cortes"
              onLogin={onLogin}
            />
            <RoleLoginCard
              role="tendero"
              icon="🛒"
              iconClassName="bg-brand-100"
              title="Tendero"
              description="Actualiza tu inventario y pedidos"
              onLogin={onLogin}
            />
            <RoleLoginCard
              role="mayorista"
              icon="🚚"
              iconClassName="bg-emerald-100"
              title="Mayorista / Distribuidor"
              description="Revisa necesidades y envía ofertas"
              onLogin={onLogin}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardView({ data, user, navigate }: ViewProps) {
  const userId = user.id ?? 0;

  if (user.role === 'admin') {
    const totalProducts = data.products.length;
    const totalShopkeepers = data.shopkeepers.filter(shopkeeper => shopkeeper.active).length;
    const totalWholesalers = data.wholesalers.length;
    const pendingOffers = data.offers.filter(offer => offer.status === 'pending').length;
    const pendingRecs = data.recommendations.filter(recommendation => recommendation.status === 'pending').length;
    const masterTotal = calcMasterTotal(data);
    const topProducts = getTopProducts(data);
    const recentRecommendations = data.recommendations.filter(recommendation => recommendation.status === 'pending').slice(0, 2);

    return (
      <>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <TenderosStatCard icon="📦" label="Productos" value={totalProducts} sub="Catálogo activo" color="brand" />
          <TenderosStatCard icon="🛒" label="Tenderos" value={totalShopkeepers} sub={`de ${data.shopkeepers.length} reg.`} color="navy" />
          <TenderosStatCard icon="🚚" label="Mayoristas" value={totalWholesalers} sub="Invitados" color="emerald" />
          <TenderosStatCard icon="💰" label="Ofertas" value={pendingOffers} sub="Pendientes" color="amber" />
          <TenderosStatCard icon="💡" label="Recomend." value={pendingRecs} sub="Por evaluar" color="violet" />
        </div>

        {pendingRecs > 0 && (
          <div className="mb-6 p-3 sm:p-4 bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 bg-violet-500 text-white rounded-xl flex items-center justify-center text-lg shrink-0">💡</div>
              <div className="min-w-0">
                <div className="font-semibold text-violet-900 text-sm sm:text-base">Tienes {pendingRecs} recomendación{pendingRecs > 1 ? 'es' : ''}</div>
                <div className="text-xs sm:text-sm text-violet-700 truncate">Los tenderos han sugerido nuevos mayoristas</div>
              </div>
            </div>
            <button type="button" onClick={() => navigate('recommendations')} className="px-4 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold hover:bg-violet-700 touch-target whitespace-nowrap">Ver →</button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 mb-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-base sm:text-lg">Pedido Maestro Actual</h3>
                <p className="text-xs sm:text-sm text-slate-500">Consolidado de {totalShopkeepers} tenderos</p>
              </div>
              <button type="button" onClick={() => navigate('master')} className="text-xs sm:text-sm text-brand-600 hover:text-brand-700 font-semibold whitespace-nowrap">Ver →</button>
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-navy-800 mb-1">{money(masterTotal)}</div>
            <div className="text-xs text-slate-500 mb-4">Valor estimado total</div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-brand-500 to-navy-600" style={{ width: '75%' }}></div>
            </div>
            <div className="flex justify-between text-xs text-slate-500 mt-2">
              <span>Progreso del ciclo</span>
              <span className="hidden sm:inline">Corte: {data.association.nextCutoff}</span>
              <span className="sm:hidden">{data.association.nextCutoff.slice(5)}</span>
            </div>
          </div>

          <div className="bg-gradient-to-br from-brand-500 to-navy-700 rounded-2xl p-4 sm:p-6 text-white">
            <div className="text-xs sm:text-sm opacity-80 mb-2">Próxima fecha de corte</div>
            <div className="flex items-baseline gap-2">
              <div className="text-4xl sm:text-5xl font-bold">{new Date(data.association.nextCutoff).getDate()}</div>
              <div className="text-sm sm:text-base opacity-90">{new Date(data.association.nextCutoff).toLocaleDateString('es-CO', { month: 'short', year: 'numeric' })}</div>
            </div>
            <div className="pt-4 mt-4 border-t border-white/20 text-xs sm:text-sm">
              <div>Hora límite: <strong>{data.association.cutoffTime}</strong></div>
              <div className="mt-1 opacity-80 hidden sm:block">Los tenderos deben actualizar inventarios antes de esta fecha.</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
            <h3 className="font-bold mb-4 text-base sm:text-lg">🏆 Top productos solicitados</h3>
            <div className="space-y-3">
              {topProducts.map((product, index) => (
                <div key={product.id} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-sm shrink-0">{index + 1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-xs sm:text-sm truncate">{product.name}</div>
                    <div className="text-xs text-slate-500">{product.category}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-xs sm:text-sm">{product.total} {product.unit}</div>
                    <div className="text-xs text-slate-500">{product.shops} tiendas</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
            <h3 className="font-bold mb-4 text-base sm:text-lg">📊 Actividad reciente</h3>
            <div className="space-y-3">
              {recentRecommendations.map(recommendation => {
                const shopkeeper = getShopkeeper(data, recommendation.shopkeeperId);
                const product = getProduct(data, recommendation.productId);
                return (
                  <TenderosActivityItem
                    key={recommendation.id}
                    text={`${shopkeeper.name} recomendó a "${recommendation.wholesalerName}" para ${product.name}`}
                    time={recommendation.createdAt}
                    icon="💡"
                  />
                );
              })}
              <TenderosActivityItem text="Don José actualizó su inventario" time="hace 2 horas" icon="🛒" />
              <TenderosActivityItem text="Distribuidora Andina envió oferta" time="hace 5 horas" icon="💰" />
            </div>
          </div>
        </div>
      </>
    );
  }

  if (user.role === 'tendero') {
    const myInventory = data.inventories.find(inventory => inventory.shopkeeperId === userId);
    const myItems = myInventory ? myInventory.items : [];
    const totalProducts = myItems.length;
    const totalUnits = myItems.reduce((sum, item) => sum + item.qty, 0);
    const myRecommendations = data.recommendations.filter(recommendation => recommendation.shopkeeperId === userId);
    const shopkeeper = getShopkeeper(data, userId);

    return (
      <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
          <TenderosStatCard icon="📦" label="Productos" value={totalProducts} sub="En tu inventario" color="brand" />
          <TenderosStatCard icon="📊" label="Unidades" value={totalUnits} sub="Para este ciclo" color="navy" />
          <TenderosStatCard icon="💰" label="Ofertas" value={data.offers.filter(offer => offer.status === 'pending').length} sub="Disponibles" color="emerald" />
          <TenderosStatCard icon="💡" label="Mis recs" value={myRecommendations.length} sub="Enviadas" color="violet" />
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 mb-4 sm:mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-base sm:text-lg">Bienvenido, {user.name.split(' ')[0]}</h3>
              <p className="text-xs sm:text-sm text-slate-500 truncate">{shopkeeper.shop}</p>
            </div>
            <button type="button" onClick={() => navigate('myinventory')} className="px-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 touch-target whitespace-nowrap">Actualizar inventario</button>
          </div>
          <div className="p-3 sm:p-4 bg-brand-50 rounded-xl border border-brand-200">
            <div className="flex items-start gap-3">
              <span className="text-2xl shrink-0">⏰</span>
              <div className="min-w-0">
                <div className="font-semibold text-brand-900 text-sm sm:text-base">Fecha de corte próxima</div>
                <div className="text-xs sm:text-sm text-brand-700">Actualiza tu inventario antes del <strong>{data.association.nextCutoff}</strong> a las <strong>{data.association.cutoffTime}</strong>.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
            <h3 className="font-bold mb-4 text-base sm:text-lg">Mis productos solicitados</h3>
            {myItems.length === 0 ? (
              <p className="text-slate-500 text-sm">Aún no has agregado productos</p>
            ) : (
              <div className="space-y-2">
                {myItems.slice(0, 6).map(item => {
                  const product = getProduct(data, item.productId);
                  return (
                    <div key={item.productId} className="p-3 bg-slate-50 rounded-lg flex justify-between items-center">
                      <div className="min-w-0 flex-1 mr-2">
                        <div className="font-medium text-xs sm:text-sm truncate">{product.name}</div>
                        <div className="text-xs text-slate-500">{product.unit}</div>
                      </div>
                      <div className="font-bold text-brand-600 text-sm sm:text-base shrink-0">{item.qty}</div>
                    </div>
                  );
                })}
                {myItems.length > 6 && (
                  <div className="text-xs text-slate-500 text-center pt-2">+ {myItems.length - 6} productos más</div>
                )}
              </div>
            )}
          </div>

          <div className="bg-gradient-to-br from-violet-500 to-purple-700 rounded-2xl p-4 sm:p-6 text-white">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-white/20 backdrop-blur rounded-xl flex items-center justify-center text-xl sm:text-2xl shrink-0">💡</div>
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-bold">¿Conoces un buen mayorista?</h3>
                <p className="text-xs sm:text-sm opacity-90 mt-1">Recomiéndalo a la asociación para uno o varios productos.</p>
              </div>
            </div>
            <button type="button" onClick={() => navigate('myinventory')} className="w-full mt-3 px-4 py-2.5 bg-white/20 backdrop-blur rounded-lg text-sm font-semibold hover:bg-white/30 touch-target">Recomendar desde mi inventario →</button>
          </div>
        </div>
      </>
    );
  }

  const wholesaler = getWholesaler(data, userId);
  const myOffers = data.offers.filter(offer => offer.wholesalerId === userId);
  const masterTotal = calcMasterTotal(data);

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6 sm:mb-8">
        <TenderosStatCard icon="📑" label="Pedido Maestro" value={money(masterTotal)} sub="Necesidad consolidada" color="brand" />
        <TenderosStatCard icon="💰" label="Mis ofertas" value={myOffers.length} sub="Enviadas" color="navy" />
        <TenderosStatCard icon="⭐" label="Calificación" value={wholesaler.rating} sub="de 5.0" color="emerald" />
      </div>

      <div className="bg-gradient-to-br from-emerald-500 to-teal-700 rounded-2xl p-4 sm:p-6 text-white mb-4 sm:mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs sm:text-sm opacity-80">Hola, {user.name.split(' ')[0]}</div>
            <h3 className="text-xl sm:text-2xl font-bold mt-1 truncate">{wholesaler.name}</h3>
            <p className="text-xs sm:text-sm opacity-90 mt-2">Especialidad: <strong>{wholesaler.specialty}</strong></p>
          </div>
          <button type="button" onClick={() => navigate('master')} className="px-4 py-2.5 bg-white/20 backdrop-blur rounded-lg text-sm font-semibold hover:bg-white/30 touch-target whitespace-nowrap">Ver Pedido Maestro →</button>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200">
        <h3 className="font-bold mb-4 text-base sm:text-lg">Mis ofertas enviadas</h3>
        {myOffers.length === 0 ? (
          <p className="text-slate-500 text-sm">Aún no has enviado ofertas</p>
        ) : (
          <div className="space-y-3">
            {myOffers.map(offer => (
              <div key={offer.id} className="p-3 sm:p-4 border border-slate-200 rounded-xl">
                <div className="flex justify-between items-start mb-2 gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm sm:text-base">Oferta #{offer.id} - {offer.items.length} productos</div>
                    <div className="text-xs text-slate-500">Creada: {offer.createdAt}</div>
                  </div>
                  <span className={`px-2 py-1 text-xs rounded-full shrink-0 ${offer.status === 'pending' ? 'bg-amber-100 text-amber-700' : offer.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {offer.status === 'pending' ? 'Pendiente' : offer.status === 'accepted' ? 'Aceptada' : 'Rechazada'}
                  </span>
                </div>
                <div className="text-xs sm:text-sm">Total: <strong>{money(offer.items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0) + offer.transportCost)}</strong> · Entrega: {offer.deliveryDays} días</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function ProductsView({ data, updateData, toast, openModal }: ViewProps) {
  const deleteProduct = (id: number) => {
    if (!window.confirm('¿Eliminar este producto?')) return;
    updateData(current => ({ ...current, products: current.products.filter(product => product.id !== id) }));
    toast('Producto eliminado');
  };

  return (
    <>
      <div className="flex flex-col xs:flex-row xs:items-center justify-between mb-4 sm:mb-6 gap-3">
        <div className="text-xs sm:text-sm text-slate-500">{data.products.length} productos en el catálogo</div>
        <button type="button" onClick={() => openModal({ type: 'product' })} className="px-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 touch-target">+ Agregar producto</button>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto scrollbar">
          <table className="w-full responsive-table">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 sm:px-5 py-3 text-xs font-semibold text-slate-600">Producto</th>
                <th className="text-left px-4 sm:px-5 py-3 text-xs font-semibold text-slate-600">Categoría</th>
                <th className="text-left px-4 sm:px-5 py-3 text-xs font-semibold text-slate-600">Unidad</th>
                <th className="text-right px-4 sm:px-5 py-3 text-xs font-semibold text-slate-600">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.products.map(product => (
                <tr key={product.id} className="hover:bg-slate-50">
                  <td data-label="Producto" className="px-4 sm:px-5 py-3 font-medium text-sm">{product.name}</td>
                  <td data-label="Categoría" className="px-4 sm:px-5 py-3"><span className="px-2 py-1 bg-navy-100 text-navy-700 rounded-md text-xs font-medium">{product.category}</span></td>
                  <td data-label="Unidad" className="px-4 sm:px-5 py-3 text-sm text-slate-600">{product.unit}</td>
                  <td data-label="" className="px-4 sm:px-5 py-3 text-right">
                    <button type="button" onClick={() => deleteProduct(product.id)} className="text-red-500 hover:text-red-700 text-xs font-semibold touch-target">Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ShopkeepersView({ data, updateData, openModal }: ViewProps) {
  const toggleShopkeeper = (id: number) => {
    updateData(current => ({
      ...current,
      shopkeepers: current.shopkeepers.map(shopkeeper => (
        shopkeeper.id === id ? { ...shopkeeper, active: !shopkeeper.active } : shopkeeper
      )),
    }));
  };

  return (
    <>
      <div className="flex flex-col xs:flex-row xs:items-center justify-between mb-4 sm:mb-6 gap-3">
        <div className="text-xs sm:text-sm text-slate-500">{data.shopkeepers.length} tenderos registrados</div>
        <button type="button" onClick={() => openModal({ type: 'shopkeeper' })} className="px-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 touch-target">+ Invitar tendero</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {data.shopkeepers.map(shopkeeper => {
          const inventory = data.inventories.find(item => item.shopkeeperId === shopkeeper.id);
          const itemCount = inventory ? inventory.items.length : 0;
          const recCount = data.recommendations.filter(recommendation => recommendation.shopkeeperId === shopkeeper.id).length;
          return (
            <div key={shopkeeper.id} className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 hover:shadow-lg transition">
              <div className="flex items-start justify-between mb-3">
                <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-br from-brand-400 to-navy-600 rounded-xl flex items-center justify-center text-white font-bold text-base sm:text-lg shrink-0">{shopkeeper.name.charAt(0)}</div>
                <span className={`px-2 py-1 text-xs rounded-full ${shopkeeper.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{shopkeeper.active ? 'Activo' : 'Inactivo'}</span>
              </div>
              <div className="font-bold text-sm sm:text-base truncate">{shopkeeper.name}</div>
              <div className="text-xs sm:text-sm text-slate-500 mb-3 truncate">{shopkeeper.shop}</div>
              <div className="flex items-center gap-2 text-xs text-slate-600 mb-3">
                <span className="truncate">📱 {shopkeeper.phone}</span>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-between items-center gap-2">
                <div className="text-xs text-slate-500 min-w-0 flex-1">
                  <div>{itemCount} productos</div>
                  {recCount > 0 && <div className="text-violet-600 font-semibold mt-1">💡 {recCount} rec.</div>}
                </div>
                <button type="button" onClick={() => toggleShopkeeper(shopkeeper.id)} className={`text-xs font-semibold shrink-0 touch-target px-2 ${shopkeeper.active ? 'text-red-500' : 'text-emerald-600'}`}>{shopkeeper.active ? 'Desactivar' : 'Activar'}</button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function InventoryView({ data }: ViewProps) {
  return (
    <>
      <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-navy-50 border border-navy-200 rounded-xl text-xs sm:text-sm text-navy-800">
        <strong>📋 Vista consolidada:</strong> Cada tendero actualiza sus productos a comprar. Revisa lo que cada uno necesita antes del corte.
      </div>
      <div className="space-y-3 sm:space-y-4">
        {data.shopkeepers.filter(shopkeeper => shopkeeper.active).map(shopkeeper => {
          const inventory = data.inventories.find(item => item.shopkeeperId === shopkeeper.id);
          const items = inventory ? inventory.items : [];
          return (
            <div key={shopkeeper.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-3 sm:p-4 bg-gradient-to-r from-brand-50 to-white border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 bg-brand-500 text-white rounded-xl flex items-center justify-center font-bold shrink-0">{shopkeeper.name.charAt(0)}</div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm sm:text-base truncate">{shopkeeper.name}</div>
                    <div className="text-xs text-slate-500 truncate">{shopkeeper.shop} · {items.length} productos</div>
                  </div>
                </div>
                <span className="text-xs px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full shrink-0">✓</span>
              </div>
              {items.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">Sin productos registrados</div>
              ) : (
                <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-slate-100">
                  {items.map(item => {
                    const product = getProduct(data, item.productId);
                    return (
                      <div key={item.productId} className="bg-white p-3">
                        <div className="text-xs text-slate-500">{product.category}</div>
                        <div className="text-xs sm:text-sm font-medium truncate">{product.name}</div>
                        <div className="text-brand-600 font-bold text-xs sm:text-sm mt-1">{item.qty} {product.unit}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function MyInventoryView({ data, updateData, toast, openModal, user }: ViewProps) {
  const userId = user.id ?? 0;
  const myInventory = data.inventories.find(inventory => inventory.shopkeeperId === userId);
  const items = myInventory ? myInventory.items : [];

  const updateQty = (productId: number, delta: number) => {
    updateData(current => ({
      ...current,
      inventories: current.inventories.map(inventory => {
        if (inventory.shopkeeperId !== userId) return inventory;
        return {
          ...inventory,
          items: inventory.items.map(item => (
            item.productId === productId ? { ...item, qty: Math.max(1, item.qty + delta) } : item
          )),
        };
      }),
    }));
  };

  const removeItem = (productId: number) => {
    updateData(current => ({
      ...current,
      inventories: current.inventories.map(inventory => (
        inventory.shopkeeperId === userId
          ? { ...inventory, items: inventory.items.filter(item => item.productId !== productId) }
          : inventory
      )),
    }));
  };

  const openBulkRecommend = () => {
    if (items.length === 0) {
      toast('Agrega productos primero');
      return;
    }
    openModal({ type: 'bulkRecommend' });
  };

  return (
    <>
      <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs sm:text-sm text-amber-900">
        <strong>⏰ Fecha de corte:</strong> {data.association.nextCutoff} a las {data.association.cutoffTime}. Actualiza antes de esta fecha.
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 mb-4 sm:mb-6">
        <div className="p-4 sm:p-5 border-b border-slate-200">
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="font-bold text-base sm:text-lg">Productos que necesito comprar</h3>
              <p className="text-xs text-slate-500">Actualiza las cantidades para tu tienda</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button type="button" onClick={openBulkRecommend} className="flex-1 xs:flex-none px-3 sm:px-4 py-2.5 bg-violet-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-violet-700 touch-target flex items-center justify-center gap-1.5">
                <span>💡</span> <span>Recomendar</span>
              </button>
              <button type="button" onClick={() => openModal({ type: 'addItem' })} className="flex-1 xs:flex-none px-3 sm:px-4 py-2.5 bg-brand-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-brand-700 touch-target flex items-center justify-center gap-1.5">
                <span>+</span> <span>Agregar</span>
              </button>
            </div>
          </div>
        </div>
        {items.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No has agregado productos todavía</div>
        ) : (
          <div className="overflow-x-auto scrollbar">
            <table className="w-full responsive-table">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-3 sm:px-5 py-3">Producto</th>
                  <th className="text-left px-3 sm:px-5 py-3 hidden sm:table-cell">Categoría</th>
                  <th className="text-center px-3 sm:px-5 py-3">Cantidad</th>
                  <th className="text-center px-3 sm:px-5 py-3">💡 Rec.</th>
                  <th className="text-right px-3 sm:px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map(item => {
                  const product = getProduct(data, item.productId);
                  const recs = data.recommendations.filter(recommendation => (
                    recommendation.shopkeeperId === userId && recommendation.productId === item.productId
                  ));
                  return (
                    <tr key={item.productId}>
                      <td data-label="Producto" className="px-3 sm:px-5 py-3">
                        <div className="font-medium text-xs sm:text-sm">{product.name}</div>
                        <div className="text-xs text-slate-500 sm:hidden">{product.category} · {product.unit}</div>
                      </td>
                      <td data-label="Categoría" className="px-3 sm:px-5 py-3 text-sm text-slate-600 hidden sm:table-cell">{product.category}</td>
                      <td data-label="Cantidad" className="px-3 sm:px-5 py-3">
                        <div className="inline-flex items-center gap-1 sm:gap-2">
                          <button type="button" onClick={() => updateQty(item.productId, -1)} className="w-8 h-8 sm:w-7 sm:h-7 bg-slate-100 rounded-md hover:bg-slate-200 touch-target flex items-center justify-center font-bold">-</button>
                          <span className="font-bold w-8 sm:w-10 text-center text-sm sm:text-base">{item.qty}</span>
                          <button type="button" onClick={() => updateQty(item.productId, 1)} className="w-8 h-8 sm:w-7 sm:h-7 bg-slate-100 rounded-md hover:bg-slate-200 touch-target flex items-center justify-center font-bold">+</button>
                        </div>
                      </td>
                      <td data-label="Recomendación" className="px-3 sm:px-5 py-3 text-center">
                        {recs.length > 0 ? (
                          <button type="button" onClick={() => openModal({ type: 'viewRecommendations', productId: item.productId })} className="inline-flex items-center gap-1 px-2 py-1.5 bg-violet-100 text-violet-700 rounded-md text-xs font-semibold touch-target">
                            💡 {recs.length}
                          </button>
                        ) : (
                          <button type="button" onClick={() => openModal({ type: 'recommend', productId: item.productId })} className="inline-flex items-center gap-1 px-2 py-1.5 bg-slate-100 text-slate-600 rounded-md text-xs font-semibold hover:bg-violet-100 hover:text-violet-700 touch-target">
                            + Rec.
                          </button>
                        )}
                      </td>
                      <td data-label="" className="px-3 sm:px-5 py-3 text-right">
                        <button type="button" onClick={() => removeItem(item.productId)} className="text-red-500 hover:text-red-700 text-xs touch-target">Quitar</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={() => toast('Inventario actualizado correctamente')} className="w-full sm:w-auto px-6 py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 touch-target">✓ Guardar inventario</button>
      </div>
    </>
  );
}

function MyRecommendationsView({ data, toast, openModal, navigate, user }: ViewProps) {
  const userId = user.id ?? 0;
  const myRecs = data.recommendations.filter(recommendation => recommendation.shopkeeperId === userId);
  const inventory = data.inventories.find(item => item.shopkeeperId === userId);
  const items = inventory ? inventory.items : [];

  const openBulkRecommend = () => {
    if (items.length === 0) {
      toast('Agrega productos primero');
      return;
    }
    openModal({ type: 'bulkRecommend' });
  };

  return (
    <>
      <div className="mb-4 sm:mb-6 flex flex-col xs:flex-row xs:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-500">{myRecs.length} recomendación{myRecs.length !== 1 ? 'es' : ''}</div>
        <button type="button" onClick={openBulkRecommend} className="px-4 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold hover:bg-violet-700 touch-target flex items-center justify-center gap-2">
          <span>💡</span> Nueva recomendación
        </button>
      </div>

      {myRecs.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200">
          <div className="text-5xl mb-3">💡</div>
          <h3 className="font-bold text-base sm:text-lg mb-2">Aún no has enviado recomendaciones</h3>
          <p className="text-xs sm:text-sm text-slate-500 mb-4">Si conoces un buen mayorista, recomiéndalo a la asociación.</p>
          <button type="button" onClick={() => navigate('myinventory')} className="px-4 py-2.5 bg-violet-600 text-white rounded-lg text-sm font-semibold touch-target">Ir a mi inventario</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          {myRecs.map(recommendation => {
            const product = getProduct(data, recommendation.productId);
            return (
              <div key={recommendation.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-3 sm:p-4 bg-gradient-to-r from-violet-50 to-purple-50 border-b border-slate-200">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-violet-700 font-semibold">Para:</div>
                      <div className="font-bold text-sm sm:text-base truncate">{product.name}</div>
                      <div className="text-xs text-slate-500">{product.category} · {product.unit}</div>
                    </div>
                    <span className={`px-2 py-1 text-xs rounded-full font-semibold shrink-0 ${recommendation.status === 'pending' ? 'bg-amber-100 text-amber-700' : recommendation.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {recommendation.status === 'pending' ? '⏳ Pendiente' : recommendation.status === 'approved' ? '✓ Aprobada' : '✗ Rechazada'}
                    </span>
                  </div>
                </div>
                <div className="p-3 sm:p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-9 h-9 sm:w-10 sm:h-10 ${recommendation.existingWholesalerId ? 'bg-emerald-100 text-emerald-700' : 'bg-violet-100 text-violet-700'} rounded-lg flex items-center justify-center text-base sm:text-lg shrink-0`}>
                      {recommendation.existingWholesalerId ? '🏢' : '🆕'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm truncate">{recommendation.wholesalerName}</div>
                      <div className="text-xs text-slate-500">{recommendation.existingWholesalerId ? 'Mayorista existente' : 'Nuevo sugerido'}</div>
                    </div>
                  </div>
                  {recommendation.wholesalerContact && <div className="text-xs text-slate-600 mb-1">👤 {recommendation.wholesalerContact}</div>}
                  {recommendation.wholesalerPhone && <div className="text-xs text-slate-600 mb-1">📱 {recommendation.wholesalerPhone}</div>}
                  <div className="mt-3 p-2 bg-slate-50 rounded-lg text-xs text-slate-700 italic">&quot;{recommendation.reason}&quot;</div>
                  <div className="text-xs text-slate-400 mt-2">Enviada: {recommendation.createdAt}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function AdminRecommendationsView({ data, updateData, toast, openModal }: ViewProps) {
  const pending = data.recommendations.filter(recommendation => recommendation.status === 'pending');
  const processed = data.recommendations.filter(recommendation => recommendation.status !== 'pending');

  const approveRecommendation = (recommendationId: number) => {
    const recommendation = data.recommendations.find(item => item.id === recommendationId);
    if (!recommendation) return;
    if (recommendation.existingWholesalerId) {
      const wholesaler = getWholesaler(data, recommendation.existingWholesalerId);
      updateData(current => ({
        ...current,
        wholesalers: current.wholesalers.map(item => (
          item.id === wholesaler.id
            ? { ...item, invitedProducts: item.invitedProducts.includes(recommendation.productId) ? item.invitedProducts : [...item.invitedProducts, recommendation.productId] }
            : item
        )),
        recommendations: current.recommendations.map(item => (
          item.id === recommendationId ? { ...item, status: 'approved' } : item
        )),
      }));
      toast(`Aprobada. Producto asignado a ${wholesaler.name}`);
      return;
    }
    openModal({ type: 'inviteWholesaler', recommendationId });
  };

  const rejectRecommendation = (recommendationId: number) => {
    if (!window.confirm('¿Rechazar esta recomendación?')) return;
    updateData(current => ({
      ...current,
      recommendations: current.recommendations.map(item => (
        item.id === recommendationId ? { ...item, status: 'rejected' } : item
      )),
    }));
    toast('Recomendación rechazada');
  };

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-6">
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-3 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Pendientes</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{pending.length}</div>
          <div className="text-xs opacity-80 mt-1 hidden sm:block">Por evaluar</div>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-3 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Aprobadas</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{data.recommendations.filter(recommendation => recommendation.status === 'approved').length}</div>
          <div className="text-xs opacity-80 mt-1 hidden sm:block">Invitados</div>
        </div>
        <div className="bg-gradient-to-br from-slate-500 to-slate-700 rounded-2xl p-3 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Total</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{data.recommendations.length}</div>
          <div className="text-xs opacity-80 mt-1 hidden sm:block">Histórico</div>
        </div>
      </div>

      {pending.length > 0 ? (
        <div className="mb-4 sm:mb-6">
          <h3 className="font-bold text-base sm:text-lg mb-3 flex items-center gap-2">
            <span className="w-2 h-2 bg-amber-500 rounded-full"></span>
            Pendientes ({pending.length})
          </h3>
          <div className="space-y-3">
            {pending.map(recommendation => {
              const shopkeeper = getShopkeeper(data, recommendation.shopkeeperId);
              const product = getProduct(data, recommendation.productId);
              const existingWholesaler = recommendation.existingWholesalerId ? getWholesaler(data, recommendation.existingWholesalerId) : null;
              return (
                <div key={recommendation.id} className="bg-white rounded-2xl border-2 border-amber-200 overflow-hidden">
                  <div className="p-3 sm:p-4 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-200">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 bg-violet-500 text-white rounded-xl flex items-center justify-center text-lg sm:text-xl shrink-0">💡</div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm sm:text-base truncate">{shopkeeper.name} recomienda a &quot;{recommendation.wholesalerName}&quot;</div>
                        <div className="text-xs text-slate-500 truncate">{shopkeeper.shop} · {recommendation.createdAt}</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 sm:p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-4">
                      <div>
                        <div className="text-xs font-semibold text-slate-600 mb-2">Producto</div>
                        <div className="p-2 sm:p-3 bg-slate-50 rounded-lg">
                          <div className="font-semibold text-xs sm:text-sm truncate">{product.name}</div>
                          <div className="text-xs text-slate-500">{product.category} · {product.unit}</div>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-600 mb-2">Mayorista</div>
                        <div className="p-2 sm:p-3 bg-slate-50 rounded-lg text-xs sm:text-sm">
                          {existingWholesaler ? (
                            <>
                              <div className="text-xs text-emerald-600 font-semibold mb-1">✓ Ya es mayorista</div>
                              <div className="font-semibold truncate">{existingWholesaler.name}</div>
                              <div className="text-xs text-slate-500 truncate">{existingWholesaler.specialty} · ★ {existingWholesaler.rating}</div>
                            </>
                          ) : (
                            <>
                              <div className="font-semibold truncate">{recommendation.wholesalerName}</div>
                              {recommendation.wholesalerContact && <div className="text-xs text-slate-600 truncate">👤 {recommendation.wholesalerContact}</div>}
                              {recommendation.wholesalerPhone && <div className="text-xs text-slate-600">📱 {recommendation.wholesalerPhone}</div>}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mb-4">
                      <div className="text-xs font-semibold text-slate-600 mb-1">Motivo</div>
                      <div className="p-2 sm:p-3 bg-violet-50 border border-violet-200 rounded-lg text-xs sm:text-sm text-violet-900 italic">&quot;{recommendation.reason}&quot;</div>
                    </div>
                    <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
                      <button type="button" onClick={() => approveRecommendation(recommendation.id)} className="py-2.5 bg-emerald-600 text-white rounded-lg text-xs sm:text-sm font-semibold touch-target">
                        {!recommendation.existingWholesalerId ? '✓ Aprobar e invitar' : '✓ Aprobar y asignar'}
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => rejectRecommendation(recommendation.id)} className="py-2.5 border border-slate-300 rounded-lg text-xs sm:text-sm font-semibold touch-target">✗ Rechazar</button>
                        <button type="button" onClick={() => openModal({ type: 'contactShopkeeper', shopkeeperId: recommendation.shopkeeperId })} className="py-2.5 border border-violet-300 text-violet-700 rounded-lg text-xs sm:text-sm font-semibold touch-target">💬 Contactar</button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mb-4 sm:mb-6 p-4 sm:p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
          <div className="text-3xl mb-2">✓</div>
          <div className="font-semibold text-emerald-900 text-sm sm:text-base">No hay recomendaciones pendientes</div>
        </div>
      )}

      {processed.length > 0 && (
        <div>
          <h3 className="font-bold text-base sm:text-lg mb-3 flex items-center gap-2">
            <span className="w-2 h-2 bg-slate-400 rounded-full"></span>
            Historial ({processed.length})
          </h3>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto scrollbar">
              <table className="w-full responsive-table">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-3 sm:px-4 py-3">Tendero</th>
                    <th className="text-left px-3 sm:px-4 py-3">Producto</th>
                    <th className="text-left px-3 sm:px-4 py-3">Mayorista</th>
                    <th className="text-left px-3 sm:px-4 py-3 hidden sm:table-cell">Fecha</th>
                    <th className="text-center px-3 sm:px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {processed.map(recommendation => {
                    const shopkeeper = getShopkeeper(data, recommendation.shopkeeperId);
                    const product = getProduct(data, recommendation.productId);
                    return (
                      <tr key={recommendation.id}>
                        <td data-label="Tendero" className="px-3 sm:px-4 py-3 text-xs sm:text-sm">{shopkeeper.name}</td>
                        <td data-label="Producto" className="px-3 sm:px-4 py-3 text-xs sm:text-sm truncate">{product.name}</td>
                        <td data-label="Mayorista" className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium truncate">{recommendation.wholesalerName}</td>
                        <td data-label="Fecha" className="px-3 sm:px-4 py-3 text-xs sm:text-sm text-slate-500 hidden sm:table-cell">{recommendation.createdAt}</td>
                        <td data-label="Estado" className="px-3 sm:px-4 py-3 text-center">
                          <span className={`px-2 py-1 text-xs rounded-full ${recommendation.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                            {recommendation.status === 'approved' ? '✓ Aprobada' : '✗ Rechazada'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function MasterView({ data, updateData, toast, user }: ViewProps) {
  const master = calcMaster(data);
  const totalValue = master.reduce((sum, row) => {
    const bestPrice = row.offers.length > 0 ? Math.min(...row.offers.map(offer => offer.price)) : row.product.id * 100 + 1000;
    return sum + bestPrice * row.totalQty;
  }, 0);
  const sortedMaster = [...master].sort((a, b) => b.totalQty - a.totalQty);

  const closeMasterOrder = () => {
    if (!window.confirm('¿Cerrar el ciclo actual y notificar a mayoristas?')) return;
    updateData(current => ({
      ...current,
      masterOrder: { status: 'closed', lastUpdated: todayIso() },
    }));
    toast('Ciclo cerrado. Mayoristas notificados.');
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div className="bg-gradient-to-br from-brand-500 to-brand-700 rounded-2xl p-4 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Productos</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{master.length}</div>
          <div className="text-xs opacity-80 mt-1">de {data.products.length} del catálogo</div>
        </div>
        <div className="bg-gradient-to-br from-navy-600 to-navy-800 rounded-2xl p-4 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Valor estimado</div>
          <div className="text-xl sm:text-2xl lg:text-3xl font-bold mt-1 truncate">{money(totalValue)}</div>
          <div className="text-xs opacity-80 mt-1">Según mejores ofertas</div>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-teal-700 rounded-2xl p-4 sm:p-5 text-white">
          <div className="text-xs sm:text-sm opacity-80">Tenderos</div>
          <div className="text-2xl sm:text-3xl font-bold mt-1">{data.shopkeepers.filter(shopkeeper => shopkeeper.active).length}</div>
          <div className="text-xs opacity-80 mt-1">Participando</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-4 sm:mb-6">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-base sm:text-lg">Pedido Maestro Consolidado</h3>
            <p className="text-xs text-slate-500">Actualizado: {data.masterOrder.lastUpdated} · <span className="font-semibold text-emerald-600">Abierto</span></p>
          </div>
          {user.role === 'admin' && (
            <button type="button" onClick={closeMasterOrder} className="px-4 py-2.5 bg-navy-700 text-white rounded-lg text-xs sm:text-sm font-semibold touch-target whitespace-nowrap">Cerrar ciclo</button>
          )}
        </div>
        <div className="overflow-x-auto scrollbar">
          <table className="w-full responsive-table">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="text-left px-3 sm:px-5 py-3">Producto</th>
                <th className="text-left px-3 sm:px-5 py-3 hidden md:table-cell">Categoría</th>
                <th className="text-center px-3 sm:px-5 py-3">Cantidad</th>
                <th className="text-center px-3 sm:px-5 py-3 hidden sm:table-cell">Tiendas</th>
                <th className="text-center px-3 sm:px-5 py-3">💡</th>
                <th className="text-right px-3 sm:px-5 py-3">Mejor precio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedMaster.map(row => {
                const bestPrice = row.offers.length > 0 ? Math.min(...row.offers.map(offer => offer.price)) : null;
                const recCount = data.recommendations.filter(recommendation => recommendation.productId === row.product.id).length;
                return (
                  <tr key={row.product.id}>
                    <td data-label="Producto" className="px-3 sm:px-5 py-3">
                      <div className="font-medium text-xs sm:text-sm">{row.product.name}</div>
                      <div className="text-xs text-slate-500 md:hidden">{row.product.category}</div>
                      <div className="text-xs text-slate-500">{row.product.unit}</div>
                    </td>
                    <td data-label="Categoría" className="px-3 sm:px-5 py-3 hidden md:table-cell"><span className="px-2 py-1 bg-navy-100 text-navy-700 rounded-md text-xs">{row.product.category}</span></td>
                    <td data-label="Cantidad" className="px-3 sm:px-5 py-3 text-center font-bold text-brand-600 text-sm sm:text-base">{row.totalQty}</td>
                    <td data-label="Tiendas" className="px-3 sm:px-5 py-3 hidden sm:table-cell">
                      <div className="flex justify-center -space-x-2">
                        {row.shops.slice(0, 3).map(shop => (
                          <div key={shop.shopkeeperId} className="w-6 h-6 bg-brand-500 border-2 border-white rounded-full flex items-center justify-center text-white text-xs">{getShopkeeper(data, shop.shopkeeperId).name.charAt(0)}</div>
                        ))}
                        {row.shops.length > 3 && (
                          <div className="w-6 h-6 bg-slate-400 border-2 border-white rounded-full flex items-center justify-center text-white text-xs">+{row.shops.length - 3}</div>
                        )}
                      </div>
                    </td>
                    <td data-label="Recs" className="px-3 sm:px-5 py-3 text-center">
                      {recCount > 0 ? <span className="inline-flex items-center gap-1 px-2 py-1 bg-violet-100 text-violet-700 rounded-md text-xs font-semibold">💡 {recCount}</span> : <span className="text-slate-300">—</span>}
                    </td>
                    <td data-label="Mejor precio" className="px-3 sm:px-5 py-3 text-right font-bold text-xs sm:text-sm">
                      {bestPrice ? money(Math.round(bestPrice)) : <span className="text-slate-400 text-xs">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function WholesalersView({ data, updateData, openModal }: ViewProps) {
  const deleteWholesaler = (id: number) => {
    if (!window.confirm('¿Eliminar este mayorista?')) return;
    updateData(current => ({ ...current, wholesalers: current.wholesalers.filter(wholesaler => wholesaler.id !== id) }));
  };

  return (
    <>
      <div className="flex flex-col xs:flex-row xs:items-center justify-between mb-4 sm:mb-6 gap-3">
        <div className="text-xs sm:text-sm text-slate-500">{data.wholesalers.length} mayoristas invitados</div>
        <button type="button" onClick={() => openModal({ type: 'wholesaler' })} className="px-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 touch-target">+ Invitar mayorista</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        {data.wholesalers.map(wholesaler => {
          const recCount = data.recommendations.filter(recommendation => recommendation.existingWholesalerId === wholesaler.id).length;
          return (
            <div key={wholesaler.id} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <div className="flex items-start justify-between mb-3 gap-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-br from-emerald-400 to-teal-600 rounded-xl flex items-center justify-center text-white font-bold text-base sm:text-lg shrink-0">{wholesaler.name.charAt(0)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm sm:text-base truncate">{wholesaler.name}</div>
                    <div className="text-xs text-slate-500 truncate">{wholesaler.contact}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-sm shrink-0">
                  <span className="text-amber-500">★</span>
                  <span className="font-bold">{wholesaler.rating}</span>
                </div>
              </div>
              <div className="text-xs sm:text-sm text-slate-600 mb-3 space-y-1">
                <div className="truncate">📧 {wholesaler.email}</div>
                <div>📱 {wholesaler.phone}</div>
              </div>
              <div className="mb-3">
                <div className="text-xs font-semibold text-slate-600 mb-1">Especialidad:</div>
                <div className="text-xs sm:text-sm">{wholesaler.specialty}</div>
              </div>
              {recCount > 0 && (
                <div className="mb-3 p-2 bg-violet-50 border border-violet-200 rounded-lg text-xs text-violet-800">
                  💡 Recomendado {recCount} vez{recCount > 1 ? 'es' : ''}
                </div>
              )}
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-2">Productos ({wholesaler.invitedProducts.length}):</div>
                <div className="flex flex-wrap gap-1">
                  {wholesaler.invitedProducts.map(productId => {
                    const product = getProduct(data, productId);
                    return (
                      <span key={productId} className="px-2 py-1 bg-brand-50 text-brand-700 rounded-md text-xs truncate max-w-full">{product.name.substring(0, 20)}</span>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => openModal({ type: 'editWholesalerProducts', wholesalerId: wholesaler.id })} className="py-2 border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-50 touch-target">Editar</button>
                <button type="button" onClick={() => deleteWholesaler(wholesaler.id)} className="py-2 text-red-500 text-xs font-semibold hover:bg-red-50 rounded-lg touch-target">Eliminar</button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function OffersView({ data, updateData, toast, user }: ViewProps) {
  const acceptOffer = (id: number) => {
    updateData(current => ({
      ...current,
      offers: current.offers.map(offer => (offer.id === id ? { ...offer, status: 'accepted' } : offer)),
    }));
    toast('Oferta aceptada');
  };

  const rejectOffer = (id: number) => {
    updateData(current => ({
      ...current,
      offers: current.offers.map(offer => (offer.id === id ? { ...offer, status: 'rejected' } : offer)),
    }));
    toast('Oferta rechazada');
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {data.offers.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-slate-500 border border-slate-200 text-sm">No hay ofertas aún</div>
      ) : data.offers.map(offer => {
        const wholesaler = getWholesaler(data, offer.wholesalerId);
        const total = offerTotal(offer);
        return (
          <div key={offer.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-3 sm:p-5 bg-gradient-to-r from-emerald-50 to-white border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-emerald-400 to-teal-600 rounded-xl flex items-center justify-center text-white font-bold shrink-0">{wholesaler.name.charAt(0)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm sm:text-base truncate">{wholesaler.name}</div>
                  <div className="text-xs text-slate-500 truncate">★ {wholesaler.rating} · {wholesaler.contact}</div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg sm:text-2xl font-bold text-emerald-600 truncate">{money(Math.round(total))}</div>
                <div className="text-xs text-slate-500 hidden xs:block">Total</div>
              </div>
            </div>
            <div className="p-3 sm:p-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 mb-4 text-xs sm:text-sm">
                <div><div className="text-xs text-slate-500">Creada</div><div className="font-semibold">{offer.createdAt}</div></div>
                <div><div className="text-xs text-slate-500">Válida hasta</div><div className="font-semibold">{offer.validUntil}</div></div>
                <div><div className="text-xs text-slate-500">Entrega</div><div className="font-semibold">{offer.deliveryDays} días</div></div>
                <div><div className="text-xs text-slate-500">Transporte</div><div className="font-semibold">{money(offer.transportCost)}</div></div>
              </div>
              <div className="mb-4">
                <div className="text-xs font-semibold text-slate-600 mb-2">Productos ofertados:</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {offer.items.map(item => {
                    const product = getProduct(data, item.productId);
                    const finalPrice = item.unitPrice * (1 - item.discount / 100);
                    return (
                      <div key={item.productId} className="p-2 sm:p-3 bg-slate-50 rounded-lg flex justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-medium truncate">{product.name}</div>
                          <div className="text-xs text-slate-500">{item.qty} {product.unit}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs sm:text-sm font-bold">{money(Math.round(finalPrice))}</div>
                          {item.discount > 0 && <div className="text-xs text-emerald-600">-{item.discount}%</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="p-2 sm:p-3 bg-brand-50 rounded-lg text-xs sm:text-sm text-brand-900 mb-4">
                <strong>Notas:</strong> {offer.notes}
              </div>
              {user.role === 'admin' && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => acceptOffer(offer.id)} className="py-2.5 bg-emerald-600 text-white rounded-lg text-xs sm:text-sm font-semibold touch-target">✓ Aceptar</button>
                  <button type="button" onClick={() => rejectOffer(offer.id)} className="py-2.5 border border-slate-300 rounded-lg text-xs sm:text-sm font-semibold touch-target">Rechazar</button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MyOffersView({ data, openModal, user }: ViewProps) {
  const userId = user.id ?? 0;
  const myOffers = data.offers.filter(offer => offer.wholesalerId === userId);
  const wholesaler = getWholesaler(data, userId);
  const master = calcMaster(data).filter(row => wholesaler.invitedProducts.includes(row.product.id));

  return (
    <>
      <div className="mb-4 sm:mb-6 flex justify-end">
        <button type="button" onClick={() => openModal({ type: 'newOffer' })} className="w-full xs:w-auto px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 touch-target">+ Crear nueva oferta</button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 mb-4 sm:mb-6">
        <div className="p-4 sm:p-5 border-b border-slate-200">
          <h3 className="font-bold text-base sm:text-lg">Necesidades de la asociación</h3>
          <p className="text-xs text-slate-500">Basado en el Pedido Maestro consolidado</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-slate-100">
          {master.length === 0 ? (
            <div className="p-6 text-center text-slate-500 bg-white text-sm">No hay productos disponibles</div>
          ) : master.map(row => (
            <div key={row.product.id} className="bg-white p-3 sm:p-4">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-xs sm:text-sm truncate">{row.product.name}</div>
                  <div className="text-xs text-slate-500">{row.product.category} · {row.product.unit}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-brand-600 text-sm sm:text-base">{row.totalQty}</div>
                  <div className="text-xs text-slate-500">{row.shops.length} tiendas</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-slate-200">
          <h3 className="font-bold text-base sm:text-lg">Mis ofertas enviadas</h3>
        </div>
        {myOffers.length === 0 ? (
          <div className="p-6 text-center text-slate-500 text-sm">Aún no has enviado ofertas</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {myOffers.map(offer => (
              <div key={offer.id} className="p-3 sm:p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-xs sm:text-sm">Oferta #{offer.id} · {offer.items.length} productos</div>
                  <div className="text-xs text-slate-500">{offer.createdAt} · {offer.deliveryDays} días</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-xs sm:text-sm">{money(Math.round(offerTotal(offer)))}</div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${offer.status === 'pending' ? 'bg-amber-100 text-amber-700' : offer.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {offer.status === 'pending' ? 'Pendiente' : offer.status === 'accepted' ? 'Aceptada' : 'Rechazada'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function SettingsView({ data, updateData, toast }: ViewProps) {
  const [name, setName] = useState(data.association.name);
  const [neighborhood, setNeighborhood] = useState(data.association.neighborhood);
  const [city, setCity] = useState(data.association.city);
  const [nextCutoff, setNextCutoff] = useState(data.association.nextCutoff);
  const [cutoffTime, setCutoffTime] = useState(data.association.cutoffTime);

  const saveSettings = () => {
    updateData(current => ({
      ...current,
      association: {
        ...current.association,
        name,
        neighborhood,
        city,
        nextCutoff,
        cutoffTime,
      },
    }));
    toast('Configuración guardada');
  };

  const resetData = () => {
    if (!window.confirm('¿Restablecer todos los datos?')) return;
    try {
      window.localStorage.removeItem(TENDEROS_STORAGE_KEY);
    } catch {
      // localStorage puede no estar disponible.
    }
    updateData(() => createDefaultTenderosData());
    toast('Datos restablecidos');
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 max-w-2xl">
      <h3 className="font-bold text-base sm:text-lg mb-4">Configuración de la asociación</h3>
      <div className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-slate-600">Nombre de la asociación</label>
          <input value={name} onChange={event => setName(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
        </div>
        <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Barrio / Pueblo</label>
            <input value={neighborhood} onChange={event => setNeighborhood(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Ciudad</label>
            <input value={city} onChange={event => setCity(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm touch-target" />
          </div>
        </div>
        <div className="p-3 sm:p-4 bg-brand-50 rounded-xl border border-brand-200">
          <div className="font-semibold text-brand-900 mb-3 text-sm sm:text-base">⏰ Fecha de corte para compras</div>
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Próxima fecha</label>
              <input type="date" value={nextCutoff} onChange={event => setNextCutoff(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white touch-target" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Hora límite</label>
              <input type="time" value={cutoffTime} onChange={event => setCutoffTime(event.target.value)} className="w-full mt-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white touch-target" />
            </div>
          </div>
          <p className="text-xs text-brand-700 mt-2">Los tenderos deben actualizar sus inventarios antes de esta fecha.</p>
        </div>
        <div className="flex flex-col xs:flex-row justify-end gap-2 pt-2">
          <button type="button" onClick={resetData} className="px-4 py-2.5 border border-red-300 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-50 touch-target order-2 xs:order-1">Restablecer datos</button>
          <button type="button" onClick={saveSettings} className="px-6 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 touch-target order-1 xs:order-2">Guardar cambios</button>
        </div>
      </div>
    </div>
  );
}

export default function TenderosPage() {
  const [data, setData] = useState<TenderosData>(() => loadTenderosData());
  const [page, setPage] = useState<TenderosPageKey>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modal, setModal] = useState<TenderosModalState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const toast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2500);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(TENDEROS_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // localStorage puede no estar disponible.
    }
  }, [data]);

  useEffect(() => {
    document.documentElement.classList.add('tenderos-route-html');
    document.body.classList.add('tenderos-route');
    return () => {
      document.documentElement.classList.remove('tenderos-route-html');
      document.body.classList.remove('tenderos-route');
    };
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    if (!modal && !sidebarOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modal, sidebarOpen]);

  useEffect(() => {
    if (!modal) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modal]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const updateData: UpdateTenderosData = useCallback(updater => {
    setData(current => updater(current));
  }, []);

  const navigate = useCallback((nextPage: TenderosPageKey) => {
    setPage(nextPage);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openModal = useCallback((nextModal: TenderosModalState) => {
    setModal(nextModal);
  }, []);

  const login = useCallback((role: TenderosRole) => {
    const user: TenderosUser = {
      role,
      name: role === 'admin' ? 'Admin Asociación' : role === 'tendero' ? 'Don José Ramírez' : 'Carlos Mendoza (Andina)',
      id: role === 'tendero' ? 1 : role === 'mayorista' ? 1 : null,
    };
    setData(current => ({ ...current, currentUser: user }));
    setPage('dashboard');
    setSidebarOpen(false);
  }, []);

  const logout = useCallback(() => {
    setData(current => ({ ...current, currentUser: null }));
    setPage('dashboard');
    setSidebarOpen(false);
    setModal(null);
  }, []);

  const user = data.currentUser;
  const toastNode = (
    <div
      className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:w-auto bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl z-[70] text-sm safe-bottom ${toastMessage ? '' : 'hidden'}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2">
        <span>✓</span>
        <span>{toastMessage}</span>
      </div>
    </div>
  );

  if (!user) {
    return (
      <div className="tenderos-page min-h-screen bg-slate-50 text-slate-800">
        <TenderosLogin onLogin={login} />
        {toastNode}
      </div>
    );
  }

  const navItems = TENDEROS_NAV_ITEMS[user.role];
  const pendingRecommendations = data.recommendations.filter(recommendation => recommendation.status === 'pending').length;
  const [title, subtitle] = TENDEROS_PAGE_TITLES[page];
  const cutoffDate = new Date(data.association.nextCutoff);
  const cutoffDiff = Number.isNaN(cutoffDate.getTime())
    ? -1
    : Math.ceil((cutoffDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const showCutoffIndicator = cutoffDiff >= 0 && cutoffDiff <= 7;

  const viewProps: ViewProps = {
    data,
    updateData,
    toast,
    openModal,
    navigate,
    user,
  };

  let pageContent;
  switch (page) {
    case 'products':
      pageContent = <ProductsView {...viewProps} />;
      break;
    case 'shopkeepers':
      pageContent = <ShopkeepersView {...viewProps} />;
      break;
    case 'inventory':
      pageContent = <InventoryView {...viewProps} />;
      break;
    case 'myinventory':
      pageContent = <MyInventoryView {...viewProps} />;
      break;
    case 'myrecommendations':
      pageContent = <MyRecommendationsView {...viewProps} />;
      break;
    case 'recommendations':
      pageContent = <AdminRecommendationsView {...viewProps} />;
      break;
    case 'master':
      pageContent = <MasterView {...viewProps} />;
      break;
    case 'wholesalers':
      pageContent = <WholesalersView {...viewProps} />;
      break;
    case 'offers':
      pageContent = <OffersView {...viewProps} />;
      break;
    case 'myoffers':
      pageContent = <MyOffersView {...viewProps} />;
      break;
    case 'settings':
      pageContent = <SettingsView {...viewProps} />;
      break;
    case 'dashboard':
    default:
      pageContent = <DashboardView {...viewProps} />;
      break;
  }

  return (
    <div className="tenderos-page min-h-screen bg-slate-50 text-slate-800">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 fade-overlay lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`fixed top-0 left-0 h-full w-72 sm:w-80 lg:w-64 bg-white border-r border-slate-200 flex flex-col z-50 transform transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-gradient-to-br from-brand-500 to-navy-700 rounded-xl flex items-center justify-center text-white text-xl">🏪</div>
            <div>
              <div className="font-bold text-sm">TenderosUnidos</div>
              <div className="text-xs text-slate-500">{TENDEROS_ROLE_LABELS[user.role]}</div>
            </div>
          </div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100" aria-label="Cerrar menú">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto scrollbar">
          {navItems.map(item => {
            const active = page === item.id;
            const badge = item.badge && pendingRecommendations > 0 ? (
              <span className="ml-auto bg-red-500 text-white text-xs rounded-full px-2 py-0.5 font-bold">{pendingRecommendations}</span>
            ) : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full text-left px-3 py-3 rounded-lg flex items-center gap-3 text-sm hover:bg-slate-100 transition touch-target active:scale-[0.98] ${active ? 'bg-brand-50 text-brand-700 font-semibold' : ''}`}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="font-medium flex-1">{item.label}</span>
                {badge}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-slate-200 safe-bottom">
          <div className="p-3 bg-brand-50 rounded-lg mb-2">
            <div className="text-xs text-brand-700 font-semibold truncate">{user.name}</div>
            <div className="text-xs text-brand-600 truncate">{data.association.name.substring(0, 30)}...</div>
          </div>
          <button type="button" onClick={logout} className="w-full text-sm text-slate-600 hover:text-brand-600 py-2 flex items-center gap-2 touch-target justify-center rounded-lg hover:bg-slate-50">
            <span>↩</span> Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="lg:ml-64 min-h-screen flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3 sm:py-4 flex items-center justify-between sticky top-0 z-30 safe-top">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden w-10 h-10 flex items-center justify-center rounded-lg hover:bg-slate-100 shrink-0 touch-target" aria-label="Abrir menú">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold truncate">{title}</h1>
              <p className="text-xs sm:text-sm text-slate-500 truncate hidden xs:block">{subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {showCutoffIndicator && (
              <div className="px-2 sm:px-3 py-1 sm:py-1.5 bg-brand-100 text-brand-700 rounded-full text-xs font-semibold badge-pulse whitespace-nowrap">
                ⏰{' '}
                <span className="hidden xs:inline">{cutoffDiff === 0 ? '¡HOY es el corte!' : `Corte en ${cutoffDiff} día${cutoffDiff > 1 ? 's' : ''}`}</span>
                <span className="xs:hidden">{cutoffDiff === 0 ? '¡HOY!' : `${cutoffDiff}d`}</span>
              </div>
            )}
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-navy-600 rounded-full flex items-center justify-center text-white font-semibold text-sm sm:text-base">
              {user.name.charAt(0)}
            </div>
          </div>
        </header>
        <div key={page} className="flex-1 p-4 sm:p-6 lg:p-8 fade-in">
          {pageContent}
        </div>
      </main>

      {modal && (
        <TenderosModalHost
          modal={modal}
          data={data}
          currentUserId={user.id ?? 1}
          onClose={() => setModal(null)}
          onOpenModal={openModal}
          toast={toast}
          updateData={updateData}
        />
      )}

      {toastNode}
    </div>
  );
}
