import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCOUNT_TYPES,
  CATEGORY_META,
  CATEGORY_ORDER,
  USAGE_TYPES,
  createDefaultRates,
  createId,
  type AccountType,
  type CategoryKey,
  type DefaultRate,
  type RateManagementData,
  type UsageType,
} from '../models/ratemanagement.model';
import { ModalBrandFooter, ModalBrandLogo } from './ModalBranding';

interface Props {
  data: RateManagementData;
  defaultRates: DefaultRate[];
  onClose: () => void;
  onSave: (rows: DefaultRate[]) => void;
  showToast: (message: string) => void;
}

function usageLabel(usage: UsageType): string {
  return usage === 'empresarial' ? 'Empresarial' : 'Personal';
}

function accountLabel(account: AccountType): string {
  return account === 'freemium' ? 'Freemium' : 'Premium';
}

/**
 * Componente shippingFee: mantenimiento de la tabla `defaultRates`.
 * Permite crear, editar, eliminar y restaurar las tarifas asignadas por defecto
 * para cada combinación de tipo de uso y clase de cuenta.
 */
export default function ShippingFee({ data, defaultRates, onClose, onSave, showToast }: Props) {
  const [usage, setUsage] = useState<UsageType>('empresarial');
  const [account, setAccount] = useState<AccountType>('premium');
  const [category, setCategory] = useState<CategoryKey>('comision');
  const [tariffName, setTariffName] = useState(() => data.empresarial.premium.comision[0]?.name ?? 'Envío estándar');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  const tariffOptionsByCategory = useMemo(() => {
    const result = {} as Record<CategoryKey, string[]>;
    CATEGORY_ORDER.forEach(itemCategory => {
      const names = new Set<string>();
      USAGE_TYPES.forEach(itemUsage => {
        ACCOUNT_TYPES.forEach(itemAccount => {
          data[itemUsage][itemAccount][itemCategory].forEach(item => names.add(item.name));
        });
      });
      result[itemCategory] = Array.from(names).sort((left, right) => left.localeCompare(right, 'es'));
    });
    return result;
  }, [data]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const tariffOptions = useMemo(() => {
    const base = tariffOptionsByCategory[category] ?? [];
    if (tariffName && !base.includes(tariffName)) return [tariffName, ...base];
    return base;
  }, [tariffOptionsByCategory, category, tariffName]);

  const sortedRows = useMemo(() => {
    return [...defaultRates].sort((left, right) => {
      const usageOrder = USAGE_TYPES.indexOf(left.usage) - USAGE_TYPES.indexOf(right.usage);
      if (usageOrder !== 0) return usageOrder;
      const accountOrder = ACCOUNT_TYPES.indexOf(left.account) - ACCOUNT_TYPES.indexOf(right.account);
      if (accountOrder !== 0) return accountOrder;
      const categoryOrder = CATEGORY_ORDER.indexOf(left.category) - CATEGORY_ORDER.indexOf(right.category);
      if (categoryOrder !== 0) return categoryOrder;
      return left.tariffName.localeCompare(right.tariffName, 'es');
    });
  }, [defaultRates]);

  const filteredRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return sortedRows;
    return sortedRows.filter(row => {
      const haystack = [
        usageLabel(row.usage),
        accountLabel(row.account),
        CATEGORY_META[row.category].label,
        CATEGORY_META[row.category].short,
        row.tariffName,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [sortedRows, search]);

  const resetForm = () => {
    setEditingId(null);
    setUsage('empresarial');
    setAccount('premium');
    setCategory('comision');
    setTariffName(tariffOptionsByCategory.comision[0] ?? 'Envío estándar');
  };

  const freemiumBlocked = account === 'freemium';

  const changeAccount = (nextAccount: AccountType) => {
    setAccount(nextAccount);
    if (nextAccount === 'freemium') setTariffName('');
    else setTariffName(tariffOptionsByCategory[category][0] ?? '');
  };

  const changeCategory = (nextCategory: CategoryKey) => {
    setCategory(nextCategory);
    if (freemiumBlocked) {
      setTariffName('');
      return;
    }
    const options = tariffOptionsByCategory[nextCategory];
    if (!options.includes(tariffName)) setTariffName(options[0] ?? '');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (freemiumBlocked) {
      showToast('Las cuentas Freemium no tienen tarifas asignadas por defecto');
      return;
    }
    const name = tariffName.trim();
    if (!name) {
      showToast('Seleccione la tarifa asignada por defecto');
      return;
    }
    const duplicate = defaultRates.find(
      row =>
        row.id !== editingId &&
        row.usage === usage &&
        row.account === account &&
        row.category === category &&
        row.tariffName.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      showToast('Esa asignación por defecto ya existe');
      return;
    }
    if (editingId) {
      onSave(
        defaultRates.map(row =>
          row.id === editingId ? { ...row, usage, account, category, tariffName: name } : row,
        ),
      );
      showToast('Asignación por defecto actualizada');
    } else {
      onSave([
        ...defaultRates,
        { id: createId(), usage, account, category, tariffName: name },
      ]);
      showToast('Asignación por defecto agregada');
    }
    resetForm();
  };

  const handleEdit = (row: DefaultRate) => {
    setEditingId(row.id);
    setUsage(row.usage);
    setAccount(row.account);
    setCategory(row.category);
    setTariffName(row.tariffName);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleDelete = (row: DefaultRate) => {
    if (!window.confirm(`¿Eliminar la tarifa por defecto "${row.tariffName}" de ${usageLabel(row.usage)} · ${accountLabel(row.account)}?`)) {
      return;
    }
    onSave(defaultRates.filter(item => item.id !== row.id));
    if (editingId === row.id) resetForm();
    showToast('Asignación por defecto eliminada');
  };

  const handleRestore = () => {
    if (!window.confirm('¿Restaurar la tabla defaultRates a los valores iniciales?')) return;
    onSave(createDefaultRates());
    resetForm();
    showToast('Tabla de tarifas por defecto restaurada');
  };

  return (
    <div className="rm-fullscreen rm-shipping-screen" role="dialog" aria-modal="true" aria-labelledby="rm-shipping-fee-title">
      <header className="rm-fullscreen-header rm-shipping-fullscreen-header">
        <div className="rm-fullscreen-title">
          <ModalBrandLogo className="rm-header-logo" />
          <div>
            <p className="rm-eyebrow">Mantenimiento · defaultRates</p>
            <h2 id="rm-shipping-fee-title">Tarifas por Defecto</h2>
            <p>{defaultRates.length} asignaciones por tipo de uso, clase de cuenta y categoría</p>
          </div>
        </div>
        <div className="rm-fullscreen-tools">
          <span className="rm-chip">{defaultRates.length} asignaciones</span>
          <button type="button" className="rm-icon-btn rm-icon-btn-inverse" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
      </header>

      <div className="rm-shipping-body">
          <div className="rm-info-banner">
            💡 Esta tabla define qué tarifa se asigna por defecto a cada combinación de tipo de uso y clase de cuenta.
            Las cuentas <strong>Freemium no tienen tarifas asignadas por defecto</strong>. Sus cambios se guardan de inmediato.
          </div>

          <form ref={formRef} className="rm-shipping-form app-form app-form-panel" onSubmit={handleSubmit}>
            <div className="rm-field">
              <label htmlFor="rm-default-usage">Tipo de uso</label>
              <select id="rm-default-usage" value={usage} onChange={event => setUsage(event.target.value as UsageType)}>
                {USAGE_TYPES.map(option => (
                  <option key={option} value={option}>{usageLabel(option)}</option>
                ))}
              </select>
            </div>
            <div className="rm-field">
              <label htmlFor="rm-default-account">Clase de cuenta</label>
              <select id="rm-default-account" value={account} onChange={event => changeAccount(event.target.value as AccountType)}>
                {ACCOUNT_TYPES.map(option => (
                  <option key={option} value={option}>{accountLabel(option)}</option>
                ))}
              </select>
            </div>
            <div className="rm-field">
              <label htmlFor="rm-default-category">Categoría</label>
              <select
                id="rm-default-category"
                value={category}
                onChange={event => changeCategory(event.target.value as CategoryKey)}
              >
                {CATEGORY_ORDER.map(option => (
                  <option key={option} value={option}>{CATEGORY_META[option].label}</option>
                ))}
              </select>
            </div>
            <div className="rm-field">
              <label htmlFor="rm-default-tariff">Tarifa asignada por defecto</label>
              <select
                id="rm-default-tariff"
                value={tariffName}
                onChange={event => setTariffName(event.target.value)}
                disabled={freemiumBlocked}
              >
                {freemiumBlocked && <option value="">Sin tarifa asignada (Freemium)</option>}
                {!freemiumBlocked && tariffOptions.length === 0 && <option value="">Sin tarifas en esta categoría</option>}
                {!freemiumBlocked &&
                  tariffOptions.map(option => (
                    <option key={option} value={option}>{option}</option>
                  ))}
              </select>
            </div>
            {freemiumBlocked && (
              <p className="rm-shipping-warning">
                ⚠ Las cuentas Freemium no tienen tarifas asignadas por defecto.
              </p>
            )}
            <div className="rm-shipping-form-actions">
              {editingId && (
                <button type="button" className="rm-btn rm-btn-ghost" onClick={resetForm}>
                  Cancelar edición
                </button>
              )}
              <button type="submit" className="rm-btn rm-btn-primary" disabled={freemiumBlocked}>
                {editingId ? '✓ Guardar cambios' : '＋ Agregar asignación'}
              </button>
            </div>
          </form>

          <div className="rm-shipping-toolbar">
            <input
              type="search"
              placeholder="Buscar por uso, cuenta, categoría o tarifa..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            <span className="rm-shipping-count">{filteredRows.length} de {defaultRates.length}</span>
            <button type="button" className="rm-btn rm-btn-ghost" onClick={handleRestore}>↻ Restaurar por defecto</button>
          </div>

          <div className="rm-shipping-table-wrap">
            <table className="rm-shipping-table">
              <thead>
                <tr>
                  <th>Tipo de uso</th>
                  <th>Clase de cuenta</th>
                  <th>Categoría</th>
                  <th>Tarifa por defecto</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="rm-shipping-empty">
                      No se encontraron asignaciones por defecto.
                    </td>
                  </tr>
                )}
                {filteredRows.map(row => (
                  <tr key={row.id}>
                    <td>
                      <span className={`rm-usage-badge ${row.usage}`}>{usageLabel(row.usage)}</span>
                    </td>
                    <td>
                      <span className={`rm-account-badge ${row.account}`}>{accountLabel(row.account)}</span>
                    </td>
                    <td>
                      <span className="rm-shipping-category">
                        <span>{CATEGORY_META[row.category].icon}</span>
                        {CATEGORY_META[row.category].label}
                      </span>
                    </td>
                    <td className="rm-shipping-tariff">{row.tariffName}</td>
                    <td>
                      <div className="rm-shipping-row-actions">
                        <button type="button" onClick={() => handleEdit(row)} title="Editar">✏️</button>
                        <button type="button" className="danger" onClick={() => handleDelete(row)} title="Eliminar">🗑️</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rm-shipping-footer">
          <span>Los cambios se persisten en <code>enviofacil-default-rates</code>.</span>
          <button type="button" className="rm-btn rm-btn-primary" onClick={onClose}>Cerrar</button>
        </div>
      <ModalBrandFooter />
    </div>
  );
}
