import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSession } from '../../../services/auth';
import { GridShipmentCard } from '../components/GridShipmentCard';
import {
  GRID_FILTER_TABS,
  GRID_PAGE_SIZE,
  GRID_SORT_OPTIONS,
  type GridFilterKey,
  type GridShipmentViewModel,
  type GridSortKey,
  type GridToastType,
  type GridViewMode,
} from '../models/gridenvios.model';
import { gridenviosService } from '../services/gridenvios.service';
import './grid-envios.css';

type ToastState = { message: string; type: GridToastType } | null;

const ROLE_LABELS: Record<string, string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
  administrador: 'Administrador',
};

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}

function matchesSearch(item: GridShipmentViewModel, term: string): boolean {
  if (!term) return true;
  return normalizeSearch([
    item.code,
    item.route[0],
    item.route[1],
    item.status,
    item.description,
    item.transportLabel,
    item.priceLabel,
  ].join(' ')).includes(term);
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'JP';
  return parts.slice(0, 2).map(part => part.charAt(0).toUpperCase()).join('');
}

export default function GridEnviosPage() {
  const session = useMemo(() => getSession(), []);
  const [shipments, setShipments] = useState<GridShipmentViewModel[]>([]);
  const [filter, setFilter] = useState<GridFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<GridSortKey>('default');
  const [viewMode, setViewMode] = useState<GridViewMode>('grid');
  const [page, setPage] = useState(1);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<ToastState>(null);
  const [loading, setLoading] = useState(true);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string, type: GridToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const result = await gridenviosService.loadShipments(getSession());
      setShipments(result.shipments);
      showToast(`📦 ${result.shipments.length} envíos cargados correctamente`, 'success');
    } catch (error) {
      console.warn('No fue posible cargar el grid de envíos:', error);
      showToast('No fue posible cargar los envíos', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    document.documentElement.classList.add('grid-envios-page');
    document.body.classList.add('grid-envios-page');
    void loadShipments();

    return () => {
      document.documentElement.classList.remove('grid-envios-page');
      document.body.classList.remove('grid-envios-page');
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    };
  }, [loadShipments]);

  useEffect(() => {
    setPage(1);
  }, [filter, searchQuery, sortKey]);

  const counts = useMemo<Record<GridFilterKey, number>>(() => {
    const result: Record<GridFilterKey, number> = {
      all: shipments.length,
      transito: 0,
      entregado: 0,
      pendiente: 0,
      puja: 0,
      alerta: 0,
    };
    for (const item of shipments) result[item.category] += 1;
    return result;
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    const term = normalizeSearch(searchQuery);
    return shipments.filter(item => {
      const matchesFilter = filter === 'all' || item.category === filter;
      return matchesFilter && matchesSearch(item, term);
    });
  }, [filter, searchQuery, shipments]);

  const sortedShipments = useMemo(() => {
    const indexed = filteredShipments.map((item, index) => ({ item, index }));
    indexed.sort((left, right) => {
      switch (sortKey) {
        case 'title-asc':
          return left.item.code.localeCompare(right.item.code, 'es', { numeric: true });
        case 'title-desc':
          return right.item.code.localeCompare(left.item.code, 'es', { numeric: true });
        case 'progress-desc':
          return right.item.progressPercent - left.item.progressPercent;
        case 'progress-asc':
          return left.item.progressPercent - right.item.progressPercent;
        case 'default':
        default:
          return left.index - right.index;
      }
    });
    return indexed.map(entry => entry.item);
  }, [filteredShipments, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedShipments.length / GRID_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * GRID_PAGE_SIZE;
  const pageItems = sortedShipments.slice(pageStart, pageStart + GRID_PAGE_SIZE);

  useEffect(() => {
    setPage(current => Math.min(current, totalPages));
  }, [totalPages]);

  const favorite = useCallback((item: GridShipmentViewModel) => favorites.has(item.id), [favorites]);

  const toggleFavorite = useCallback((item: GridShipmentViewModel) => {
    const isActive = favorites.has(item.id);
    setFavorites(current => {
      const next = new Set(current);
      if (isActive) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
    showToast(isActive ? 'Eliminado de favoritos' : '❤️ Agregado a favoritos', 'info');
  }, [favorites, showToast]);

  const handleAction = useCallback((item: GridShipmentViewModel) => {
    showToast(`Acción en paquete ${item.code}`, 'info');
  }, [showToast]);

  const handleOpen = useCallback((item: GridShipmentViewModel) => {
    showToast(`Abriendo detalles del paquete ${item.code}`, 'info');
  }, [showToast]);

  const displayName = session?.user?.name?.trim() || 'Juan Pérez';
  const displayRole = ROLE_LABELS[session?.user?.role || 'remitente'] || 'Remitente';
  const initials = initialsFor(displayName);

  return (
    <div className="grid-envios-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div
        className={`toast${toast ? ` ${toast.type} show` : ''}`}
        id="toast"
        role="status"
        aria-live="polite"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span id="toastMessage">{toast?.message ?? 'Mensaje'}</span>
      </div>

      <header className="header">
        <div className="header-content">
          <div className="brand">
            <div className="brand-logo corporate-brand">
              <img
                className="corporate-logo"
                src="/logo-logistica-pin-rojo.svg"
                width="32"
                height="32"
                alt="Logística Última Milla"
              />
            </div>
            <span className="brand-text">Envío Fácil</span>
          </div>
          <div className="header-actions">
            <button type="button" className="icon-btn" aria-label="Notificaciones">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="notif-badge">3</span>
            </button>
            <div className="user-chip">
              <div className="user-avatar">{initials}</div>
              <div className="user-info">
                <span className="user-name">{displayName}</span>
                <span className="user-role">{displayRole}</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="main-container">
        <div className="page-header">
          <div className="page-title-row">
            <div>
              <h1><span className="icon">📦</span> Mis Envíos</h1>
              <p className="page-subtitle">Gestiona y monitorea todos tus paquetes en un solo lugar</p>
            </div>
            <button
              type="button"
              className="new-shipment-btn"
              id="newShipmentBtn"
              onClick={() => showToast('🚀 Creando nuevo envío...', 'info')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Nuevo envío</span>
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="filter-bar-inner">
            <div className="filter-tabs" id="filterTabs">
              {GRID_FILTER_TABS.map(tab => (
                <button
                  key={tab.filter}
                  type="button"
                  className={`filter-tab${filter === tab.filter ? ' active' : ''}`}
                  data-filter={tab.filter}
                  aria-pressed={filter === tab.filter}
                  onClick={() => setFilter(tab.filter)}
                >
                  <span>{tab.label}</span>
                  <span className="tab-count" id={tab.countId}>{counts[tab.filter]}</span>
                </button>
              ))}
            </div>
            <div className="search-box">
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="search-input"
                id="searchInput"
                placeholder="Buscar paquete..."
                aria-label="Buscar paquete"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="results-info">
          <div className="results-summary">
            <div className="results-count" aria-live="polite">
              Mostrando <strong id="visibleCount">{pageItems.length}</strong> de <strong>{sortedShipments.length}</strong> envíos
            </div>
            <div className="grid-sort-control">
              <label className="grid-sort-label" htmlFor="gridSortSelect">Ordenar por</label>
              <select
                className="grid-sort-select"
                id="gridSortSelect"
                value={sortKey}
                onChange={event => setSortKey(event.target.value as GridSortKey)}
              >
                {GRID_SORT_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="view-toggle" role="group" aria-label="Vista de envíos">
            <button
              type="button"
              className={`view-btn${viewMode === 'grid' ? ' active' : ''}`}
              data-view="grid"
              aria-label="Vista cuadrícula"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="14" y="14" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
              </svg>
            </button>
            <button
              type="button"
              className={`view-btn${viewMode === 'list' ? ' active' : ''}`}
              data-view="list"
              aria-label="Vista lista"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div
          className="cards-grid"
          id="cardsGrid"
          style={viewMode === 'list' ? { gridTemplateColumns: '1fr' } : undefined}
        >
          {loading ? (
            <div className="grid-loading">Cargando envíos…</div>
          ) : pageItems.map((item, index) => (
            <GridShipmentCard
              key={item.id}
              item={item}
              delay={index * 60}
              favorite={favorite(item)}
              onToggleFavorite={toggleFavorite}
              onAction={handleAction}
              onOpen={handleOpen}
            />
          ))}
        </div>

        <div
          className={`empty-state${!loading && sortedShipments.length === 0 ? ' visible' : ''}`}
          id="emptyState"
        >
          <div className="empty-state-icon">🔍</div>
          <div className="empty-state-title">No se encontraron envíos</div>
          <div className="empty-state-text">Intenta con otro filtro o término de búsqueda</div>
        </div>

        {!loading && totalPages > 1 ? (
          <nav className="grid-pagination" aria-label="Paginación de envíos">
            <button
              type="button"
              className="grid-page-btn"
              disabled={currentPage === 1}
              aria-label="Página anterior"
              onClick={() => setPage(current => Math.max(1, current - 1))}
            >
              ←
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map(pageNumber => (
              <button
                key={pageNumber}
                type="button"
                className={`grid-page-btn${pageNumber === currentPage ? ' active' : ''}`}
                aria-label={`Página ${pageNumber}`}
                aria-current={pageNumber === currentPage ? 'page' : undefined}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button
              type="button"
              className="grid-page-btn"
              disabled={currentPage === totalPages}
              aria-label="Página siguiente"
              onClick={() => setPage(current => Math.min(totalPages, current + 1))}
            >
              →
            </button>
          </nav>
        ) : null}
      </main>
    </div>
  );
}
