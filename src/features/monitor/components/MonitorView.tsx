import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MONITOR_FILTER_OPTIONS,
  monitorService,
} from '../services/monitor.service';
import type {
  MonitorFilter,
  MonitorPageVariant,
  MonitorToastState,
  MonitorToastType,
} from '../models/monitor.model';
import MonitorItemCard from './MonitorItemCard';
import '../pages/monitor.css';

const FILTER_ANIMATION_MS = 200;
const PROGRESS_ANIMATION_MS = 100;
const TOAST_VISIBLE_MS = 3000;
const REFRESH_MS = 1000;
const LIVE_TICK_MS = 8000;
const INITIAL_TOAST_MS = 600;

interface MonitorViewProps {
  page?: MonitorPageVariant;
}

export default function MonitorView({ page = 'monitor' }: MonitorViewProps) {
  const [items, setItems] = useState(() => monitorService.createItems());
  const [filter, setFilter] = useState<MonitorFilter>('all');
  const [search, setSearch] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<{ filter: MonitorFilter; search: string }>({
    filter: 'all',
    search: '',
  });
  const [leaving, setLeaving] = useState(false);
  const [viewVersion, setViewVersion] = useState(0);
  const [progressReady, setProgressReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<MonitorToastState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const refreshTimer = useRef<number | undefined>(undefined);

  const filteredItems = useMemo(
    () => monitorService.filterItems(items, appliedFilters.filter, appliedFilters.search),
    [appliedFilters.filter, appliedFilters.search, items],
  );

  const filterCounts = useMemo(() => {
    const counts = {} as Record<MonitorFilter, number>;
    MONITOR_FILTER_OPTIONS.forEach(option => {
      counts[option.id] = monitorService.countByFilter(items, option.id);
    });
    return counts;
  }, [items]);

  const showToast = useCallback((message: string, type: MonitorToastType = 'info') => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_VISIBLE_MS);
  }, []);

  useEffect(() => {
    document.body.classList.add('monitor-page-standalone');
    return () => document.body.classList.remove('monitor-page-standalone');
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      showToast(`📡 Monitor en vivo activo — ${items.length} elementos`, 'success');
    }, INITIAL_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [items.length, showToast]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setItems(previous => monitorService.advanceTransitProgress(previous));
    }, LIVE_TICK_MS);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    setProgressReady(false);
    const timer = window.setTimeout(() => setProgressReady(true), PROGRESS_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [viewVersion]);

  useEffect(() => {
    if (filter === appliedFilters.filter && search === appliedFilters.search) return undefined;

    setLeaving(true);
    const timer = window.setTimeout(() => {
      setAppliedFilters({ filter, search });
      setLeaving(false);
      setProgressReady(false);
      setViewVersion(version => version + 1);
    }, FILTER_ANIMATION_MS);

    return () => window.clearTimeout(timer);
  }, [appliedFilters.filter, appliedFilters.search, filter, search]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
      if (refreshTimer.current !== undefined) window.clearTimeout(refreshTimer.current);
    };
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    showToast('Actualizando datos en vivo...', 'info');
    if (refreshTimer.current !== undefined) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      setRefreshing(false);
      setProgressReady(false);
      setViewVersion(version => version + 1);
      showToast('✅ Datos actualizados', 'success');
    }, REFRESH_MS);
  }, [showToast]);

  const handleClearSearch = useCallback(() => {
    setSearch('');
    searchInputRef.current?.focus();
  }, []);

  const handleOpenItem = useCallback(
    (code: string) => {
      showToast(`Abriendo detalles del paquete ${code}`, 'info');
    },
    [showToast],
  );

  const handleItemAction = useCallback(
    (code: string) => {
      showToast(`Acción en paquete ${code}`, 'info');
    },
    [showToast],
  );

  return (
    <div className="legacy-page monitor-page" data-page={page}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <div className={`toast${toast ? ` ${toast.type} show` : ''}`} id="toast" role="status" aria-live="polite">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ width: 18, height: 18 }}
        >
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
                width={32}
                height={32}
                alt="Logística Última Milla"
              />
            </div>
            <div className="brand-text">
              <span className="brand-title">Envío Fácil</span>
              <span className="brand-subtitle">Monitor en vivo</span>
            </div>
          </div>
          <div className="header-actions">
            <span className="live-indicator">
              <span className="dot" />
              <span>LIVE</span>
            </span>
            <button type="button" className="icon-btn" id="refreshBtn" aria-label="Actualizar" onClick={handleRefresh}>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ transform: refreshing ? 'rotate(360deg)' : 'none', transition: 'transform 1s' }}
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
            </button>
            <button type="button" className="icon-btn" aria-label="Notificaciones">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <div className="page-header">
          <div className="page-title-row">
            <h1>
              <span className="icon">📡</span> Monitor del Sistema
            </h1>
            <span className="results-count" id="resultsCount">
              Mostrando <strong id="visibleCount">{filteredItems.length}</strong> de{' '}
              <strong>{items.length}</strong>
            </span>
          </div>
          <p className="page-subtitle">Seguimiento en tiempo real de paquetes, transacciones y alertas</p>
        </div>

        <div className="filter-wrapper">
          <nav className="filter-nav" role="tablist" aria-label="Filtrar contenido">
            {MONITOR_FILTER_OPTIONS.map(option => (
              <button
                key={option.id}
                type="button"
                className={`filter-btn${filter === option.id ? ' active' : ''}`}
                data-filter={option.id}
                role="tab"
                aria-selected={filter === option.id}
                onClick={() => setFilter(option.id)}
              >
                <span className="filter-icon">{option.icon}</span>
                <span>{option.label}</span>
                <span className="filter-count" id={option.countId}>
                  {filterCounts[option.id]}
                </span>
              </button>
            ))}
          </nav>
        </div>

        <div className="search-wrapper">
          <div className="search-box">
            <svg
              className="search-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              className="search-input"
              id="searchInput"
              placeholder="Buscar por ID, destino, transportista..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            <button
              type="button"
              className={`search-clear${search.length > 0 ? ' visible' : ''}`}
              id="searchClear"
              aria-label="Limpiar búsqueda"
              onClick={handleClearSearch}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="content-grid" id="contentGrid">
          {filteredItems.map((item, index) => (
            <MonitorItemCard
              key={`${item.id}-${viewVersion}`}
              item={item}
              index={index}
              leaving={leaving}
              progressReady={progressReady}
              onOpen={handleOpenItem}
              onAction={handleItemAction}
            />
          ))}
        </div>

        <div className={`empty-state${filteredItems.length === 0 ? ' visible' : ''}`} id="emptyState">
          <div className="empty-state-icon">🔍</div>
          <div className="empty-state-title">No se encontraron resultados</div>
          <div className="empty-state-text">Intenta con otro filtro o término de búsqueda</div>
        </div>
      </main>
    </div>
  );
}
