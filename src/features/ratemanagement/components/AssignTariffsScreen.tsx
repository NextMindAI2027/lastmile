import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CHARGE_TYPE_LABELS,
  type CategoryKey,
  type CurrencyCode,
  type RateManagementData,
  type RateUser,
  type TariffItem,
  type UsageType,
} from '../models/ratemanagement.model';
import { formatCurrencyValue, toDisplayValue } from '../services/ratemanagement.service';
import { ModalBrandFooter, ModalBrandLogo } from './ModalBranding';

interface Props {
  data: RateManagementData;
  users: RateUser[];
  usersLoading?: boolean;
  usersError?: string | null;
  onReloadUsers?: () => void;
  assignments: Record<string, Set<string>>;
  currency: CurrencyCode;
  trm: number;
  onClose: () => void;
  onSave: (assignments: Record<string, Set<string>>, changes: number) => void;
  onChangeToPremium: (userId: string) => Promise<void>;
  showToast: (message: string) => void;
}

type UsageFilter = 'all' | UsageType;

const tariffKey = (category: CategoryKey, id: string) => `${category}|${id}`;

function initialsOf(name: string): string {
  return name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase();
}

function valueLabel(item: TariffItem, currency: CurrencyCode, trm: number): string {
  if (item.type === 'porcentaje') return `${item.value}%`;
  return `${formatCurrencyValue(toDisplayValue(item.value, currency, trm), currency)} ${CHARGE_TYPE_LABELS[item.type] ?? ''}`;
}

/** Pantalla completa para asignar tarifas disponibles a usuarios. */
export default function AssignTariffsScreen({ data, users, usersLoading = false, usersError = null, onReloadUsers, assignments, currency, trm, onClose, onSave, onChangeToPremium, showToast }: Props) {
  const [original] = useState<Record<string, Set<string>>>(() => {
    const copy: Record<string, Set<string>> = {};
    Object.keys(assignments).forEach(userId => {
      copy[userId] = new Set(assignments[userId]);
    });
    return copy;
  });
  const [draft, setDraft] = useState<Record<string, Set<string>>>(() => {
    const copy: Record<string, Set<string>> = {};
    Object.keys(assignments).forEach(userId => {
      copy[userId] = new Set(assignments[userId]);
    });
    return copy;
  });
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(() => new Set());
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [usageFilter, setUsageFilter] = useState<UsageFilter>('all');
  const [emailFilter, setEmailFilter] = useState('');
  const [pendingUpgradeUser, setPendingUpgradeUser] = useState<RateUser | null>(null);
  const [upgradingUserId, setUpgradingUserId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<CategoryKey, boolean>>({
    comision: true,
    vas: true,
    suscripcion: true,
    publicidad: true,
  });

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const referenceTariffs = data.empresarial.freemium;

  const filteredUsers = useMemo(() => {
    const needle = emailFilter.trim().toLowerCase();
    return users.filter(user => {
      if (usageFilter !== 'all' && user.usage !== usageFilter) return false;
      if (needle && !user.email.toLowerCase().includes(needle) && !user.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [users, usageFilter, emailFilter]);

  const totalAvailableTariffs = CATEGORY_ORDER.reduce((total, category) => total + referenceTariffs[category].length, 0);

  const premiumUserIds = useMemo(
    () => new Set(users.filter(user => user.account === 'premium').map(user => user.id)),
    [users],
  );

  useEffect(() => {
    setSelectedUsers(previous => {
      const next = new Set(Array.from(previous).filter(userId => premiumUserIds.has(userId)));
      return next.size === previous.size ? previous : next;
    });
    if (activeUserId && !premiumUserIds.has(activeUserId)) setActiveUserId(null);
  }, [premiumUserIds, activeUserId]);

  const changes = useMemo(() => {
    let count = 0;
    const ids = new Set([...Object.keys(draft), ...Object.keys(original)]);
    ids.forEach(userId => {
      const current = draft[userId] ?? new Set<string>();
      const before = original[userId] ?? new Set<string>();
      current.forEach(key => {
        if (!before.has(key)) count += 1;
      });
      before.forEach(key => {
        if (!current.has(key)) count += 1;
      });
    });
    return count;
  }, [draft, original]);

  const activeUser = activeUserId ? users.find(user => user.id === activeUserId) ?? null : null;
  const targetUserIds = activeUserId
    ? activeUser && activeUser.account === 'premium'
      ? [activeUser.id]
      : []
    : Array.from(selectedUsers).filter(userId => premiumUserIds.has(userId));

  const close = () => {
    if (changes > 0 && !window.confirm('Tiene cambios sin guardar en las asignaciones. ¿Desea descartarlos?')) return;
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pendingUpgradeUser) {
        if (!upgradingUserId) setPendingUpgradeUser(null);
        return;
      }
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleUserSelection = (userId: string, checked: boolean) => {
    if (checked && !premiumUserIds.has(userId)) {
      showToast('Los usuarios Freemium no tienen tarifas asignadas ni se les cobran tarifas');
      return;
    }
    setSelectedUsers(previous => {
      const next = new Set(previous);
      if (checked) next.add(userId);
      else next.delete(userId);
      return next;
    });
  };

  const selectAllUsers = () => {
    setSelectedUsers(previous => {
      const next = new Set(previous);
      filteredUsers.forEach(user => {
        if (user.account === 'premium') next.add(user.id);
      });
      return next;
    });
  };

  const assignTariff = (category: CategoryKey, itemId: string, checked: boolean) => {
    if (targetUserIds.length === 0) {
      showToast('Seleccione al menos un usuario Premium');
      return;
    }
    setDraft(previous => {
      const next: Record<string, Set<string>> = { ...previous };
      targetUserIds.forEach(userId => {
        const set = new Set(next[userId] ?? []);
        const key = tariffKey(category, itemId);
        if (checked) set.add(key);
        else set.delete(key);
        next[userId] = set;
      });
      return next;
    });
  };

  const assignCategory = (category: CategoryKey, checked: boolean) => {
    if (targetUserIds.length === 0) {
      showToast('Seleccione al menos un usuario Premium');
      return;
    }
    setDraft(previous => {
      const next: Record<string, Set<string>> = { ...previous };
      targetUserIds.forEach(userId => {
        const set = new Set(next[userId] ?? []);
        referenceTariffs[category].forEach(item => {
          const key = tariffKey(category, item.id);
          if (checked) set.add(key);
          else set.delete(key);
        });
        next[userId] = set;
      });
      return next;
    });
  };

  const toggleActiveUser = (user: RateUser) => {
    if (user.account !== 'premium') {
      showToast('Los usuarios Freemium no tienen tarifas asignadas ni se les cobran tarifas');
      return;
    }
    setActiveUserId(current => (current === user.id ? null : user.id));
  };

  const confirmUpgradeToPremium = async () => {
    if (!pendingUpgradeUser || upgradingUserId) return;
    setUpgradingUserId(pendingUpgradeUser.id);
    try {
      await onChangeToPremium(pendingUpgradeUser.id);
    } finally {
      setUpgradingUserId(null);
      setPendingUpgradeUser(null);
    }
  };

  const getTariffState = (category: CategoryKey, itemId: string) => {
    const key = tariffKey(category, itemId);
    if (activeUserId) {
      const set = draft[activeUserId] ?? new Set<string>();
      return { checked: set.has(key), partial: false, assignedCount: set.has(key) ? 1 : 0 };
    }
    if (targetUserIds.length === 0) return { checked: false, partial: false, assignedCount: 0 };
    const assignedCount = targetUserIds.filter(userId => (draft[userId] ?? new Set<string>()).has(key)).length;
    return {
      checked: assignedCount === targetUserIds.length,
      partial: assignedCount > 0 && assignedCount < targetUserIds.length,
      assignedCount,
    };
  };

  const renderTariffItem = (category: CategoryKey, item: TariffItem) => {
    const state = getTariffState(category, item.id);
    return (
      <div key={`${category}-${item.id}`} className={`rm-tariff-item ${state.checked ? 'assigned' : ''}`}>
        <input
          type="checkbox"
          className={`rm-tariff-check${state.partial ? ' partial' : ''}`}
          checked={state.checked}
          onChange={event => assignTariff(category, item.id, event.target.checked)}
          title={
            state.partial
              ? `Asignada a ${state.assignedCount} de ${targetUserIds.length} usuarios`
              : state.checked
                ? 'Asignada'
                : 'No asignada'
          }
        />
        <div className="rm-tariff-copy">
          <div className="rm-tariff-title">
            <span>{CATEGORY_META[category].icon}</span>
            <strong>{item.name}</strong>
            {!item.active && <em>Inactiva</em>}
          </div>
          <div className="rm-tariff-meta">
            <span>{item.desc || 'Sin descripción'}</span>
            <b>{valueLabel(item, currency, trm)}</b>
          </div>
          {state.partial && !activeUserId && (
            <small className="rm-partial-hint">⚠ Asignada a {state.assignedCount} de {targetUserIds.length} usuarios seleccionados</small>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="rm-fullscreen rm-assign-screen" role="dialog" aria-modal="true" aria-labelledby="rm-assign-title">
      <header className="rm-fullscreen-header rm-assign-header">
        <div className="rm-fullscreen-title">
          <ModalBrandLogo className="rm-header-logo" />
          <div>
            <h2 id="rm-assign-title">Asignar Tarifas a Usuarios</h2>
            <p>Solo los usuarios Premium reciben tarifas · Freemium no tiene cobros</p>
          </div>
        </div>
        <div className="rm-fullscreen-tools">
          <span className="rm-chip">✓ {selectedUsers.size} usuarios seleccionados</span>
          <span className="rm-chip">{totalAvailableTariffs} tarifas en vista</span>
          <button type="button" className="rm-icon-btn rm-icon-btn-inverse" onClick={close} aria-label="Cerrar">✕</button>
        </div>
        {activeUser && (
          <div className="rm-assign-user-bar">
            <div className="rm-assign-user-info">
              <span className="rm-avatar">{initialsOf(activeUser.name)}</span>
              <div>
                <strong>{activeUser.name}</strong>
                <small>{activeUser.email}</small>
              </div>
              <span className={`rm-usage-badge ${activeUser.usage}`}>{activeUser.usage === 'empresarial' ? 'Empresarial' : 'Personal'}</span>
              <span className={`rm-account-badge ${activeUser.account}`}>{activeUser.account === 'premium' ? 'Premium' : 'Freemium'}</span>
            </div>
            <div className="rm-assign-user-count">
              <span>Tarifas asignadas:</span>
              <strong>{(draft[activeUser.id] ?? new Set()).size}</strong>
            </div>
          </div>
        )}
      </header>

      <div className="rm-assign-body">
        <section className="rm-users-panel">
          <div className="rm-panel-filters">
            <div className="rm-panel-heading">
              <h3>Usuarios del sistema <small>({usersLoading ? 'cargando…' : `${filteredUsers.length} de ${users.length}`})</small></h3>
              <div className="rm-link-actions">
                {onReloadUsers && (
                  <button type="button" onClick={onReloadUsers} title="Actualizar usuarios del sistema">↻</button>
                )}
                <button type="button" onClick={selectAllUsers}>Todos</button>
                <button type="button" onClick={() => setSelectedUsers(new Set())}>Ninguno</button>
              </div>
            </div>
            <input
              type="search"
              placeholder="Buscar por email o nombre..."
              value={emailFilter}
              onChange={event => setEmailFilter(event.target.value)}
            />
            <div className="rm-segmented">
              {(['all', 'empresarial', 'personal'] as UsageFilter[]).map(filter => (
                <button
                  key={filter}
                  type="button"
                  className={usageFilter === filter ? 'active' : ''}
                  onClick={() => setUsageFilter(filter)}
                >
                  {filter === 'all' ? 'Todos' : filter === 'empresarial' ? 'Empresarial' : 'Personal'}
                </button>
              ))}
            </div>
          </div>
          <div className="rm-users-list">
            {usersLoading && (
              <div className="rm-empty-state">
                <span>⏳</span>
                <p>Cargando usuarios del sistema…</p>
                <small>Consultando el listado administrativo de usuarios</small>
              </div>
            )}
            {!usersLoading && usersError && (
              <div className="rm-empty-state error">
                <span>⚠️</span>
                <p>No se pudieron cargar los usuarios</p>
                <small>{usersError}</small>
                {onReloadUsers && (
                  <button type="button" className="rm-btn rm-btn-ghost" onClick={onReloadUsers}>
                    ↻ Reintentar
                  </button>
                )}
              </div>
            )}
            {!usersLoading && !usersError && filteredUsers.length === 0 && (
              <div className="rm-empty-state">
                <span>👥</span>
                <p>No se encontraron usuarios</p>
                <small>Ajuste los filtros para ver resultados</small>
              </div>
            )}
            {!usersLoading && !usersError && filteredUsers.map(user => {
              const isSelected = selectedUsers.has(user.id);
              const isActive = activeUserId === user.id;
              const isFreemium = user.account === 'freemium';
              const assignedCount = isFreemium ? 0 : (draft[user.id] ?? new Set()).size;
              return (
                <div
                  key={user.id}
                  className={`rm-user-item ${isActive ? 'active' : ''} ${isFreemium ? 'is-freemium' : ''}`}
                  onClick={() => toggleActiveUser(user)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      toggleActiveUser(user);
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    className="rm-user-check"
                    checked={isSelected}
                    disabled={isFreemium}
                    onClick={event => event.stopPropagation()}
                    onChange={event => toggleUserSelection(user.id, event.target.checked)}
                    title={isFreemium ? 'Los usuarios Freemium no reciben tarifas' : 'Seleccionar para asignación masiva'}
                  />
                  <span className="rm-avatar">{initialsOf(user.name)}</span>
                  <div className="rm-user-copy">
                    <div>
                      <strong>{user.name}</strong>
                      <span className={`rm-usage-badge ${user.usage}`}>{user.usage === 'empresarial' ? 'Empresarial' : 'Personal'}</span>
                      <span className={`rm-account-badge ${user.account}`}>{user.account === 'premium' ? 'Premium' : 'Freemium'}</span>
                    </div>
                    <small>{user.email}</small>
                    <em>{isFreemium ? 'Sin tarifas ni cobros' : `${assignedCount} tarifa${assignedCount === 1 ? '' : 's'} asignada${assignedCount === 1 ? '' : 's'}`}</em>
                  </div>
                  {isFreemium && (
                    <button
                      type="button"
                      className="rm-upgrade-btn"
                      disabled={upgradingUserId === user.id}
                      onClick={event => {
                        event.stopPropagation();
                        setPendingUpgradeUser(user);
                      }}
                      onKeyDown={event => event.stopPropagation()}
                      title="Cambiar esta cuenta de Freemium a Premium"
                    >
                      {upgradingUserId === user.id ? 'Cambiando…' : '★ Hacer Premium'}
                    </button>
                  )}
                  {isActive && <span className="rm-user-chevron">›</span>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rm-tariffs-panel">
          <div className="rm-panel-filters">
            <div className="rm-panel-heading">
              <h3>Tarifas Disponibles</h3>
              <div className="rm-link-actions">
                <button type="button" onClick={() => setExpanded({ comision: true, vas: true, suscripcion: true, publicidad: true })}>Expandir</button>
                <button type="button" onClick={() => setExpanded({ comision: false, vas: false, suscripcion: false, publicidad: false })}>Colapsar</button>
              </div>
            </div>
            <p className="rm-panel-hint">
              {activeUser ? (
                <>
                  <strong>Viendo tarifas de: {activeUser.name}</strong> · Marque las tarifas que desea asignar a este usuario.
                </>
              ) : targetUserIds.length > 0 ? (
                <>
                  <strong>{targetUserIds.length} usuarios seleccionados</strong> · Los cambios se aplicarán a todos los usuarios seleccionados.
                </>
              ) : (
                'Seleccione un usuario Premium para asignar tarifas. Las cuentas Freemium no reciben tarifas ni cobros.'
              )}
            </p>
          </div>
          <div className="rm-tariffs-list">
            {CATEGORY_ORDER.map(category => {
              const meta = CATEGORY_META[category];
              const items = referenceTariffs[category];
              const assignedCount = items.filter(item => {
                const key = tariffKey(category, item.id);
                if (activeUserId) return (draft[activeUserId] ?? new Set()).has(key);
                return targetUserIds.length > 0 && targetUserIds.every(userId => (draft[userId] ?? new Set()).has(key));
              }).length;
              const isOpen = expanded[category];
              return (
                <div key={category} className="rm-category-accordion">
                  <div
                    className="rm-accordion-header"
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpanded(current => ({ ...current, [category]: !current[category] }))}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setExpanded(current => ({ ...current, [category]: !current[category] }));
                      }
                    }}
                  >
                    <span className={`rm-accordion-icon rm-tone-soft-${meta.color}`}>{meta.icon}</span>
                    <span className="rm-accordion-copy">
                      <strong>{meta.label}</strong>
                      <small>{items.length} tarifas · <b>{assignedCount} asignada{assignedCount === 1 ? '' : 's'}</b></small>
                    </span>
                    <span className="rm-accordion-actions">
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={event => {
                          event.stopPropagation();
                          assignCategory(category, true);
                        }}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.stopPropagation();
                            assignCategory(category, true);
                          }
                        }}
                      >
                        Todas
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={event => {
                          event.stopPropagation();
                          assignCategory(category, false);
                        }}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.stopPropagation();
                            assignCategory(category, false);
                          }
                        }}
                      >
                        Ninguna
                      </span>
                      <span className={`rm-chevron ${isOpen ? 'open' : ''}`}>›</span>
                    </span>
                  </div>
                  {isOpen && (
                    <div className="rm-accordion-content">
                      {items.length === 0 ? (
                        <p className="rm-empty-line">Sin tarifas configuradas</p>
                      ) : (
                        items.map(item => renderTariffItem(category, item))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="rm-fullscreen-footer">
        <div className="rm-footer-summary">
          <span>⚠ Los cambios se aplicarán a los usuarios seleccionados</span>
          <span className="rm-chip">{changes} cambio{changes === 1 ? '' : 's'} pendiente{changes === 1 ? '' : 's'}</span>
        </div>
        <div className="rm-footer-actions">
          <button type="button" className="rm-btn rm-btn-ghost" onClick={close}>Cancelar</button>
          <button
            type="button"
            className="rm-btn rm-btn-success"
            onClick={() => {
              onSave(draft, changes);
            }}
          >
            ✓ Guardar Asignaciones
          </button>
        </div>
      </footer>
      <ModalBrandFooter />

      {pendingUpgradeUser && (
        <div
          className="rm-overlay rm-confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rm-confirm-upgrade-title"
          onClick={event => {
            if (event.target === event.currentTarget && !upgradingUserId) {
              setPendingUpgradeUser(null);
            }
          }}
        >
          <div className="rm-modal rm-modal-narrow rm-confirm-modal">
            <header className="rm-modal-header rm-confirm-header">
              <div className="rm-modal-heading">
                <span className="rm-confirm-icon" aria-hidden="true">★</span>
                <div>
                  <h3 id="rm-confirm-upgrade-title">Cambiar a Premium</h3>
                  <p>Confirmación de cambio de cuenta</p>
                </div>
              </div>
              <button
                type="button"
                className="rm-icon-btn"
                onClick={() => setPendingUpgradeUser(null)}
                disabled={Boolean(upgradingUserId)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </header>
            <div className="rm-modal-body rm-confirm-body">
              <p className="rm-confirm-question">
                ¿Cambiar la cuenta de <strong>{pendingUpgradeUser.name}</strong> de{' '}
                <span className="rm-account-badge freemium">Freemium</span> a{' '}
                <span className="rm-account-badge premium">Premium</span>?
              </p>
              <p className="rm-confirm-email">{pendingUpgradeUser.email}</p>
              <div className="rm-info-banner">
                Al pasar a Premium el usuario podrá recibir tarifas y cobros asignados.
              </div>
              <div className="rm-modal-actions">
                <button
                  type="button"
                  className="rm-btn rm-btn-ghost"
                  onClick={() => setPendingUpgradeUser(null)}
                  disabled={Boolean(upgradingUserId)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="rm-btn rm-btn-success"
                  onClick={() => void confirmUpgradeToPremium()}
                  disabled={Boolean(upgradingUserId)}
                >
                  {upgradingUserId ? 'Cambiando…' : 'Sí, cambiar a Premium'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
