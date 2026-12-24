import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getAdminUsers, getSession, updateAdminUser } from '../../../services/auth';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';
import {
  ACCOUNT_TYPES,
  CATEGORY_META,
  CATEGORY_ORDER,
  CHARGE_TYPE_LABELS,
  CURRENCY_CONFIG,
  USAGE_TYPES,
  cloneData,
  createDefaultData,
  createId,
  type AccountType,
  type CategoryKey,
  type CategoryTone,
  type CheckedKey,
  type CurrencyCode,
  type CurrencyState,
  type DefaultRate,
  type ProjectionMap,
  type RateManagementData,
  type RateUser,
  type TariffItem,
  type UsageType,
} from '../models/ratemanagement.model';
import {
  assignmentsFromSets,
  buildExportSnapshot,
  capitalize,
  downloadJson,
  fetchTrm,
  formatCurrencyValue,
  loadRateManagementState,
  loadRateManagementStateFromBackend,
  saveAssignments,
  saveChecked,
  saveCurrency,
  saveData,
  saveDefaultRates,
  saveProjections,
  saveRateManagementStateToBackend,
  setsFromAssignments,
  toDisplayValue,
  toUsdValue,
} from '../services/ratemanagement.service';
import TariffFormModal, { type TariffFormPayload } from '../components/TariffFormModal';
import ProjectionModal, { type ProjectionTarget } from '../components/ProjectionModal';
import BulkEditScreen from '../components/BulkEditScreen';
import AssignTariffsScreen from '../components/AssignTariffsScreen';
import ShippingFee from '../components/ShippingFee';
import { ModalBrandFooter } from '../components/ModalBranding';
import './ratemanagement.css';

const ADMIN_USERS_LIMIT = 500;

const CATEGORY_COPY: Record<CategoryKey, { title: string; subtitle: string; tone: CategoryTone }> = {  comision: { title: 'Comisión por Envío Entregado', subtitle: 'Tarifas aplicadas por cada envío completado', tone: 'indigo' },
  vas: { title: 'VAS - Valores Agregados', subtitle: 'Servicios adicionales por envío', tone: 'purple' },
  suscripcion: { title: 'Suscripción & Servicios', subtitle: 'Planes, envíos por lote y servicios sin límite', tone: 'amber' },
  publicidad: { title: 'Publicidad en la App', subtitle: 'Ingresos por publicidad de suscriptores y terceros', tone: 'rose' },
};

interface ChartSegment {
  label: string;
  short: string;
  value: number;
  tone: CategoryTone;
}

function DonutChart({ segments, currency }: { segments: ChartSegment[]; currency: CurrencyCode }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(segment.value, 0), 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="rm-donut">
      <svg viewBox="0 0 100 100" role="img" aria-label="Distribución de tarifas por categoría">
        <circle className="rm-donut-track" cx="50" cy="50" r={radius} />
        {total > 0 &&
          segments.map(segment => {
            if (segment.value <= 0) return null;
            const length = (segment.value / total) * circumference;
            const dashOffset = -accumulated;
            accumulated += length;
            return (
              <circle
                key={segment.label}
                className={`rm-donut-segment rm-donut-tone-${segment.tone}`}
                cx="50"
                cy="50"
                r={radius}
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={dashOffset}
              >
                <title>{`${segment.label}: ${formatCurrencyValue(segment.value, currency)}`}</title>
              </circle>
            );
          })}
      </svg>
      <div className="rm-donut-center">
        <strong>{total > 0 ? formatCurrencyValue(total, currency) : '—'}</strong>
        <span>por categoría</span>
      </div>
    </div>
  );
}

export default function RateManagementPage() {
  const [persisted] = useState(() => loadRateManagementState());
  const [data, setData] = useState<RateManagementData>(persisted.data);
  const [currencyState, setCurrencyState] = useState<CurrencyState>(persisted.currency);
  const [projections, setProjections] = useState<ProjectionMap>(persisted.projections);
  const [checked, setChecked] = useState<Set<CheckedKey>>(() => new Set(persisted.checked));
  const [users, setUsers] = useState<RateUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Record<string, Set<string>>>(() => setsFromAssignments(persisted.assignments));
  const [defaultRates, setDefaultRates] = useState<DefaultRate[]>(persisted.defaultRates);
  const [backendReady, setBackendReady] = useState(false);
  const [hydratedFromBackend, setHydratedFromBackend] = useState(false);

  const [usage, setUsage] = useState<UsageType>('empresarial');
  const [account, setAccount] = useState<AccountType>('freemium');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [fetchingTrm, setFetchingTrm] = useState(false);
  const [tariffModal, setTariffModal] = useState<{ category: CategoryKey; item: TariffItem | null } | null>(null);
  const [projectionTarget, setProjectionTarget] = useState<ProjectionTarget | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [shippingFeeOpen, setShippingFeeOpen] = useState(false);

  const toastTimer = useRef<number | null>(null);
  const trmInputRef = useRef<HTMLInputElement>(null);
  const skipNextPersist = useRef(false);
  const trmAutoRequested = useRef(false);
  const persistErrorShown = useRef(false);

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    let active = true;
    const session = getSession();
    if (!session) return;
    void loadRateManagementStateFromBackend(session)
      .then(response => {
        if (!active) return;
        if (response.configured && response.state) {
          const next = response.state;
          skipNextPersist.current = true;
          setData(next.data);
          setCurrencyState(next.currency);
          setProjections(next.projections);
          setChecked(new Set(next.checked));
          setAssignments(setsFromAssignments(next.assignments));
          setDefaultRates(next.defaultRates);
          setHydratedFromBackend(true);
          // Mantiene la copia local como respaldo de lectura.
          saveData(next.data);
          saveCurrency(next.currency);
          saveProjections(next.projections);
          saveChecked(next.checked);
          saveAssignments(next.assignments);
          saveDefaultRates(next.defaultRates);
        }
        setBackendReady(true);
      })
      .catch(error => {
        if (!active) return;
        showToast(
          error instanceof Error
            ? error.message
            : 'No fue posible cargar la configuración de tarifas del backend',
        );
      });
    return () => {
      active = false;
    };
    // La carga se ejecuta una sola vez al montar la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!backendReady) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    const session = getSession();
    if (!session) return;
    const timer = window.setTimeout(() => {
      void saveRateManagementStateToBackend(session, {
        data,
        currency: currencyState,
        projections,
        checked: Array.from(checked),
        assignments: assignmentsFromSets(assignments),
        defaultRates,
      })
        .then(() => {
          persistErrorShown.current = false;
        })
        .catch(error => {
          if (!persistErrorShown.current) {
            persistErrorShown.current = true;
            showToast(
              error instanceof Error
                ? error.message
                : 'No fue posible guardar la configuración de tarifas',
            );
          }
        });
    }, 450);
    return () => window.clearTimeout(timer);
    // La persistencia se recalcula cuando cambia cualquiera de los bloques.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendReady, data, currencyState, projections, checked, assignments, defaultRates]);

  /**
   * La lista de usuarios ya no vive en localStorage: se obtiene del sistema
   * mediante el endpoint administrativo y se normaliza al modelo RateUser.
   */
  const loadSystemUsers = useCallback(async () => {
    const session = getSession();
    if (!session) {
      setUsers([]);
      setUsersError('No hay una sesión activa para consultar los usuarios del sistema.');
      setUsersLoading(false);
      return;
    }
    setUsersLoading(true);
    setUsersError(null);
    try {
      const rows = await getAdminUsers(session, '', ADMIN_USERS_LIMIT);
      const mapped: RateUser[] = rows
        .filter(row => Boolean(row.id) && Boolean(row.email))
        .map(row => {
          const usage: UsageType =
            row.usage_type === 'empresarial' || (!row.usage_type && Boolean(row.company))
              ? 'empresarial'
              : 'personal';
          const account: AccountType =
            String(row.account_type ?? '').trim().toLowerCase() === 'freemium' ? 'freemium' : 'premium';
          return {
            id: String(row.id),
            name: row.name?.trim() || row.email,
            email: row.email,
            usage,
            account,
          };
        })
        .sort((left, right) => left.name.localeCompare(right.name, 'es'));
      setUsers(mapped);
      // Solo se depuran asignaciones si la respuesta contiene la lista completa;
      // si llegó al límite pudo haberse truncado y no se debe borrar nada.
      if (mapped.length > 0 && rows.length < ADMIN_USERS_LIMIT) {
        setAssignments(previous => {
          const next: Record<string, Set<string>> = {};
          mapped.forEach(user => {
            if (user.account !== 'premium') return;
            const current = previous[user.id];
            if (current && current.size > 0) next[user.id] = new Set(current);
          });
          saveAssignments(assignmentsFromSets(next));
          return next;
        });
      }
    } catch (error) {
      setUsers([]);
      setUsersError(
        error instanceof Error
          ? error.message
          : 'No fue posible cargar los usuarios del sistema.',
      );
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSystemUsers();
  }, [loadSystemUsers]);

  const openAssignScreen = () => {
    setAssignOpen(true);
    if (users.length === 0 || usersError) void loadSystemUsers();
  };

  useEffect(() => {
    const session = getSession();
    if (!session) {
      window.location.href = '/login';
      return;
    }
    if (!session.user.is_admin && session.user.role !== 'administrador') {
      window.location.href = '/app/home';
    }
  }, []);

  useLayoutEffect(() => {
    document.body.classList.add('rm-standalone');
    return () => {
      document.body.classList.remove('rm-standalone');
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const applyCurrency = (next: CurrencyState) => {
    setCurrencyState(next);
    saveCurrency(next);
  };

  const runTrmFetch = async () => {
    setFetchingTrm(true);
    const result = await fetchTrm();
    setFetchingTrm(false);
    if (!result) {
      setCurrencyState(previous => {
        const next: CurrencyState = { ...previous, trmSource: 'error' };
        saveCurrency(next);
        return next;
      });
      showToast('No se pudo obtener la TRM');
      return;
    }
    setCurrencyState(previous => {
      const next: CurrencyState = {
        ...previous,
        trm: result.rate,
        trmSource: 'auto',
        trmLastUpdate: result.fetchedAt,
      };
      saveCurrency(next);
      return next;
    });
    showToast(`TRM actualizada: ${result.rate.toLocaleString('es-CO')} COP/USD`);
  };

  const requestTrm = () => {
    if (currencyState.currency !== 'COP') {
      showToast('La TRM solo aplica para COP');
      return;
    }
    void runTrmFetch();
  };

  useEffect(() => {
    if (!backendReady || hydratedFromBackend || trmAutoRequested.current) return;
    if (currencyState.currency !== 'COP') return;
    trmAutoRequested.current = true;
    const timer = window.setTimeout(() => {
      void runTrmFetch();
    }, 500);
    return () => window.clearTimeout(timer);
    // La TRM automática solo se solicita al migrar una configuración nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendReady, hydratedFromBackend, currencyState.currency]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (tariffModal) setTariffModal(null);
      else if (projectionTarget) setProjectionTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tariffModal, projectionTarget]);

  const toDisplay = (valueUSD: number) => toDisplayValue(valueUSD, currencyState.currency, currencyState.trm);
  const toUsd = (valueDisplay: number) => toUsdValue(valueDisplay, currencyState.currency, currencyState.trm);
  const fmt = (value: number) => formatCurrencyValue(value, currencyState.currency);

  const currentTariffs = data[usage][account];
  const activeCount = CATEGORY_ORDER.reduce(
    (total, category) => total + currentTariffs[category].filter(item => item.active).length,
    0,
  );

  const summary = useMemo(() => {
    let active = 0;
    let inactive = 0;
    CATEGORY_ORDER.forEach(category => {
      currentTariffs[category].forEach(item => {
        if (item.active) active += 1;
        else inactive += 1;
      });
    });
    return { active, inactive, total: active + inactive };
  }, [currentTariffs]);

  const chartSegments = useMemo<ChartSegment[]>(() => {
    return CATEGORY_ORDER.map(category => {
      const sumUSD = currentTariffs[category]
        .filter(item => item.active && item.type !== 'porcentaje')
        .reduce((total, item) => total + (Number.isFinite(item.value) ? item.value : 0), 0);
      return {
        label: CATEGORY_META[category].label,
        short: CATEGORY_META[category].short,
        value: toDisplayValue(sumUSD, currencyState.currency, currencyState.trm),
        tone: CATEGORY_META[category].color,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTariffs, currencyState.currency, currencyState.trm]);

  const changeCurrency = (code: CurrencyCode) => {
    applyCurrency({ ...currencyState, currency: code });
    if (code === 'COP') void runTrmFetch();
  };

  const editTrm = (raw: string) => {
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    applyCurrency({ ...currencyState, trm: parsed, trmSource: 'manual', trmLastUpdate: new Date().toISOString() });
  };

  const openNewTariff = (category: CategoryKey = 'comision') => setTariffModal({ category, item: null });
  const openEditTariff = (category: CategoryKey, item: TariffItem) => setTariffModal({ category, item });

  const submitTariff = (payload: TariffFormPayload) => {
    const next = cloneData(data);
    const list = next[usage][account][payload.category];
    const storedValue = payload.type === 'porcentaje' ? payload.displayValue : toUsd(payload.displayValue);
    if (payload.id) {
      const index = list.findIndex(item => item.id === payload.id);
      if (index >= 0) {
        list[index] = {
          ...list[index],
          name: payload.name,
          value: storedValue,
          type: payload.type,
          desc: payload.desc,
          active: payload.active,
          freeLimit: payload.freeLimit,
        };
      }
    } else {
      list.push({
        id: createId(),
        name: payload.name,
        value: storedValue,
        type: payload.type,
        desc: payload.desc,
        active: payload.active,
        freeLimit: payload.freeLimit,
      });
    }
    setData(next);
    saveData(next);
    setTariffModal(null);
    showToast(payload.id ? 'Tarifa actualizada' : 'Tarifa creada');
  };

  const deleteTariff = (category: CategoryKey, item: TariffItem) => {
    if (!window.confirm('¿Eliminar esta tarifa?')) return;
    const next = cloneData(data);
    next[usage][account][category] = next[usage][account][category].filter(candidate => candidate.id !== item.id);
    setData(next);
    saveData(next);
    showToast('Tarifa eliminada');
  };

  const duplicateConfiguration = () => {
    const targetAccount: AccountType = account === 'freemium' ? 'premium' : 'freemium';
    const next = cloneData(data);
    next[usage][targetAccount] = cloneData(data[usage][account]);
    setData(next);
    saveData(next);
    showToast(`Configuración duplicada a ${capitalize(targetAccount)}`);
  };

  const resetConfiguration = () => {
    if (!window.confirm('¿Restablecer todas las tarifas de esta configuración a los valores predeterminados?')) return;
    const defaults = createDefaultData();
    const next = cloneData(data);
    next[usage][account] = defaults[usage][account];
    setData(next);
    saveData(next);
    showToast('Valores restablecidos');
  };

  const exportData = () => {
    const snapshot = buildExportSnapshot({
      currency: currencyState,
      usage,
      account,
      projections,
      checked,
      users,
      assignments: assignmentsFromSets(assignments),
      defaultRates,
      data,
    });
    downloadJson(`enviofacil-${usage}-${account}-${Date.now()}.json`, snapshot);
    showToast('Datos exportados');
  };

  const saveBulkResult = (result: {
    data: RateManagementData;
    projections: ProjectionMap;
    checked: Set<CheckedKey>;
    changes: number;
  }) => {
    setData(result.data);
    saveData(result.data);
    setProjections(result.projections);
    saveProjections(result.projections);
    setChecked(result.checked);
    saveChecked(result.checked);
    setBulkOpen(false);
    showToast(`${result.changes} cambio${result.changes === 1 ? '' : 's'} guardado${result.changes === 1 ? '' : 's'}`);
  };

  const changeUserToPremium = async (userId: string) => {
    const session = getSession();
    if (!session) {
      showToast('No hay una sesión activa para actualizar el usuario');
      return;
    }
    try {
      const updated = await updateAdminUser(session, userId, { account_type: 'premium' });
      const displayName = updated.name?.trim() || updated.email;
      setUsers(previous =>
        previous.map(user =>
          user.id === userId
            ? {
                ...user,
                name: displayName || user.name,
                email: updated.email || user.email,
                account: 'premium',
              }
            : user,
        ),
      );
      showToast(`El usuario ${displayName} ahora es Premium`);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : 'No fue posible cambiar el usuario a Premium',
      );
    }
  };

  const saveAssignResult = (next: Record<string, Set<string>>, changes: number) => {
    const premiumIds = new Set(users.filter(user => user.account === 'premium').map(user => user.id));
    const cleaned: Record<string, Set<string>> = {};
    Object.keys(next).forEach(userId => {
      if (premiumIds.has(userId)) cleaned[userId] = next[userId];
    });
    setAssignments(cleaned);
    saveAssignments(assignmentsFromSets(cleaned));
    setAssignOpen(false);
    showToast(`Asignaciones guardadas (${changes} cambio${changes === 1 ? '' : 's'})`);
  };

  const saveDefaultRateRows = (next: DefaultRate[]) => {
    setDefaultRates(next);
    saveDefaultRates(next);
  };

  const trmSourceLabel =
    currencyState.trmSource === 'auto'
      ? 'open.er-api.com'
      : currencyState.trmSource === 'manual'
        ? 'Manual (usuario)'
        : 'Sin conexión';

  const lastUpdateLabel = currencyState.trmLastUpdate
    ? new Date(currencyState.trmLastUpdate).toLocaleString('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';

  const renderItem = (category: CategoryKey, item: TariffItem) => {
    const valueDisplay =
      item.type === 'porcentaje'
        ? `${item.value}%`
        : `${fmt(toDisplay(item.value))} ${CHARGE_TYPE_LABELS[item.type] ?? ''}`;
    return (
      <div key={item.id} className={`rm-tariff-row ${item.active ? '' : 'inactive'}`}>
        <span className="rm-tariff-icon">{CATEGORY_META[category].icon}</span>
        <div className="rm-tariff-info">
          <div>
            <strong>{item.name}</strong>
            {!item.active && <span className="rm-inactive-badge">Inactiva</span>}
            {category === 'vas' && (
              <span className="rm-inactive-badge" title="Usos incluidos sin cobro VAS">
                Tope libre: {item.freeLimit ?? 2}
              </span>
            )}
          </div>
          <small>{item.desc || 'Sin descripción'}</small>
        </div>
        <div className="rm-tariff-actions">
          <b>{valueDisplay}</b>
          <button type="button" className="rm-action-btn" title="Proyección" onClick={() => setProjectionTarget({ category, item })}>📈</button>
          <button type="button" className="rm-action-btn" title="Editar" onClick={() => openEditTariff(category, item)}>✏️</button>
          <button type="button" className="rm-action-btn danger" title="Eliminar" onClick={() => deleteTariff(category, item)}>🗑️</button>
        </div>
      </div>
    );
  };

  return (
    <div className="rm-page">
      <header className="rm-header">
        <div className="rm-header-inner">
          <div className="rm-brand">
            <BrandLogoWithVersion
              wrapperClassName="rm-brand-logo-wrap"
              imageClassName="rm-brand-logo"
              alt="Logística Última Milla"
            />
            <div>
              <BrandNameWithTooltip as="h1">
                <span className="rm-title-envio">Envío</span> <span className="rm-title-facil">Fácil</span>
              </BrandNameWithTooltip>
              <p>Administrador de Tarifas</p>
            </div>
          </div>
          <div className="rm-toolbar">
            <div className="rm-currency-control">
              <span>💲</span>
              <select value={currencyState.currency} onChange={event => changeCurrency(event.target.value as CurrencyCode)} aria-label="Moneda">
                <option value="USD">USD - Dólar USA</option>
                <option value="COP">COP - Peso Colombiano</option>
              </select>
            </div>
            <div className="rm-trm-control">
              <span className="rm-trm-label">TRM:</span>
              <input
                ref={trmInputRef}
                type="number"
                step="0.01"
                min="0"
                placeholder={currencyState.currency === 'COP' ? 'Ingrese TRM' : 'N/A'}
                value={currencyState.currency === 'COP' ? currencyState.trm : ''}
                disabled={currencyState.currency !== 'COP'}
                onChange={event => editTrm(event.target.value)}
                aria-label="TRM COP por USD"
              />
              <button
                type="button"
                className={`rm-trm-refresh ${fetchingTrm ? 'spinning' : ''}`}
                title="Obtener TRM del endpoint"
                onClick={requestTrm}
                disabled={fetchingTrm || currencyState.currency !== 'COP'}
              >
                ↻
              </button>
              {currencyState.currency === 'COP' && (
                <span className={`rm-trm-badge ${currencyState.trmSource}`}>{currencyState.trmSource.toUpperCase()}</span>
              )}
              <span className="rm-trm-unit">{currencyState.currency === 'COP' ? 'COP/USD' : 'N/A'}</span>
            </div>
            <button type="button" className="rm-btn rm-btn-glass" onClick={exportData}>⬇ Exportar</button>          </div>
        </div>
        {currencyState.currency === 'COP' && (
          <div className="rm-trm-info">
            <span>🕘 Última actualización: <strong>{lastUpdateLabel}</strong></span>
            <span>🔗 Fuente: <strong>{trmSourceLabel}</strong></span>
            <button
              type="button"
              onClick={() => {
                trmInputRef.current?.focus();
                trmInputRef.current?.select();
              }}
            >
              ✏️ Editar manualmente
            </button>
          </div>
        )}
      </header>

      <div className="rm-body-shell">
        <aside className="rm-sidebar" aria-label="Menú de gestión de tarifas">
          <div className="rm-sidebar-title">Menú</div>
          <nav className="rm-sidebar-menu">
            <button type="button" className="rm-sidebar-item" onClick={openAssignScreen}>
              <span className="rm-sidebar-item-icon assign">👥</span>
              <span className="rm-sidebar-item-copy">
                <strong>Asignar Tarifas</strong>
                <small>Tarifas a usuarios del sistema</small>
              </span>
            </button>
            <button type="button" className="rm-sidebar-item" onClick={() => setBulkOpen(true)}>
              <span className="rm-sidebar-item-icon update">⇄</span>
              <span className="rm-sidebar-item-copy">
                <strong>Actualizar Tarifas</strong>
                <small>Edición masiva por categoría</small>
              </span>
            </button>
            <button type="button" className="rm-sidebar-item" onClick={() => setShippingFeeOpen(true)}>
              <span className="rm-sidebar-item-icon defaults">🏷️</span>
              <span className="rm-sidebar-item-copy">
                <strong>Tarifas por Defecto</strong>
                <small>{defaultRates.length} asignaciones defaultRates</small>
              </span>
            </button>
          </nav>
        </aside>

        <main className="rm-main">
        <section className="rm-stats">
          <article>
            <div><span>Tarifas Activas</span><i className="indigo">🛡️</i></div>
            <strong>{activeCount}</strong>
          </article>
          <article>
            <div><span>Tipos de Uso</span><i className="purple">👥</i></div>
            <strong>{USAGE_TYPES.length}</strong>
          </article>
          <article>
            <div><span>Clases de Cuenta</span><i className="amber">✨</i></div>
            <strong>{ACCOUNT_TYPES.length}</strong>
          </article>
          <article>
            <div><span>Categorías</span><i className="emerald">▦</i></div>
            <strong>{CATEGORY_ORDER.length}</strong>
          </article>
        </section>

        <div className="rm-tab-groups">
          <div className="rm-tabs">
            {USAGE_TYPES.map(option => (
              <button key={option} type="button" className={usage === option ? 'active' : ''} onClick={() => setUsage(option)}>
                {option === 'empresarial' ? '🏢' : '👤'} {capitalize(option)}
              </button>
            ))}
          </div>
          <div className="rm-tabs">
            {ACCOUNT_TYPES.map(option => (
              <button key={option} type="button" className={account === option ? 'active' : ''} onClick={() => setAccount(option)}>
                <span className={`rm-account-dot ${option}`} /> {capitalize(option)}
              </button>
            ))}
          </div>
        </div>

        <section className="rm-context-banner">
          <div>
            <span className="rm-context-icon">ℹ️</span>
            <div>
              <small>Configurando tarifas para</small>
              <strong>{capitalize(usage)} · {capitalize(account)}</strong>
            </div>
          </div>
          <button type="button" className="rm-btn rm-btn-light" onClick={() => openNewTariff()}>＋ Nueva Tarifa</button>
        </section>

        <div className="rm-layout">
          <div className="rm-category-column">
            {CATEGORY_ORDER.map(category => {
              const meta = CATEGORY_META[category];
              const items = currentTariffs[category];
              return (
                <section key={category} className="rm-card">
                  <header className={`rm-card-header tone-${CATEGORY_COPY[category].tone}`}>
                    <div className="rm-card-title">
                      <span className="rm-card-icon">{meta.icon}</span>
                      <div>
                        <h3>{CATEGORY_COPY[category].title}</h3>
                        <p>{CATEGORY_COPY[category].subtitle}</p>
                      </div>
                    </div>
                    <button type="button" className="rm-icon-btn" onClick={() => openNewTariff(category)} title={`Nueva tarifa de ${meta.short}`}>＋</button>
                  </header>
                  <div className="rm-card-body">
                    {items.length === 0 ? (
                      <div className="rm-empty-card">
                        <span>🗂️</span>
                        <p>Sin tarifas configuradas</p>
                      </div>
                    ) : (
                      items.map(item => renderItem(category, item))
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          <aside className="rm-side-column">
            <section className="rm-card rm-chart-card">
              <h3>📊 Distribución por Categoría</h3>
              <DonutChart segments={chartSegments} currency={currencyState.currency} />
              <ul className="rm-chart-legend">
                {chartSegments.map(segment => (
                  <li key={segment.label}>
                    <span className={`rm-chart-dot rm-chart-dot-${segment.tone}`} />
                    {segment.short}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rm-card rm-summary-card">
              <h3>💰 Resumen de Tarifas</h3>
              <ul>
                <li><span>Tarifas activas</span><strong className="success">{summary.active}</strong></li>
                <li><span>Tarifas inactivas</span><strong className="muted">{summary.inactive}</strong></li>
                <li><span>Total configurado</span><strong>{summary.total}</strong></li>
                <li>
                  <span>Moneda activa</span>
                  <strong className="chip indigo">{currencyState.currency} · {CURRENCY_CONFIG[currencyState.currency].name}</strong>
                </li>
                {currencyState.currency === 'COP' && (
                  <li>
                    <span>TRM aplicada</span>
                    <strong className="chip amber">{formatCurrencyValue(currencyState.trm, 'COP')} / USD</strong>
                  </li>
                )}
                <li>
                  <span>Usuarios del sistema</span>
                  <strong className="chip emerald">
                    {usersLoading ? '…' : usersError ? 'Error' : users.length}
                  </strong>
                </li>
              </ul>
            </section>

            <section className="rm-quick-card">
              <h3>⚡ Acciones Rápidas</h3>
              <button type="button" className="rm-btn rm-btn-success" onClick={openAssignScreen}>👥 Asignar Tarifas a Usuarios</button>
              <button type="button" className="rm-btn rm-btn-light" onClick={() => setBulkOpen(true)}>⇄ Actualizar Tarifas (Matriz)</button>
              <button type="button" className="rm-btn rm-btn-glass" onClick={duplicateConfiguration}>⧉ Duplicar configuración</button>
              <button type="button" className="rm-btn rm-btn-glass" onClick={resetConfiguration}>↻ Restablecer valores</button>
            </section>
          </aside>
        </div>
      </main>
      </div>

      <ModalBrandFooter className="rm-page-brand-footer" />

      <TariffFormModal
        open={Boolean(tariffModal)}
        category={tariffModal?.category ?? 'comision'}
        editingItem={tariffModal?.item ?? null}
        currency={currencyState.currency}
        trm={currencyState.trm}
        onClose={() => setTariffModal(null)}
        onSubmit={submitTariff}
      />

      <ProjectionModal
        open={Boolean(projectionTarget)}
        target={projectionTarget}
        currency={currencyState.currency}
        trm={currencyState.trm}
        onClose={() => setProjectionTarget(null)}
      />

      {bulkOpen && (
        <BulkEditScreen
          data={data}
          currency={currencyState}
          projections={projections}
          checked={checked}
          onClose={() => setBulkOpen(false)}
          onSave={saveBulkResult}
          showToast={showToast}
        />
      )}

      {assignOpen && (
        <AssignTariffsScreen
          data={data}
          users={users}
          usersLoading={usersLoading}
          usersError={usersError}
          onReloadUsers={() => void loadSystemUsers()}
          assignments={assignments}
          currency={currencyState.currency}
          trm={currencyState.trm}
          onClose={() => setAssignOpen(false)}
          onSave={saveAssignResult}
          onChangeToPremium={changeUserToPremium}
          showToast={showToast}
        />
      )}

      {shippingFeeOpen && (
        <ShippingFee
          data={data}
          defaultRates={defaultRates}
          onClose={() => setShippingFeeOpen(false)}
          onSave={saveDefaultRateRows}
          showToast={showToast}
        />
      )}

      {toastMessage && (
        <div className="rm-toast" role="status">
          <span>✓</span>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
