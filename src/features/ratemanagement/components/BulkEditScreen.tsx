import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CHARGE_TYPE_LABELS,
  USAGE_ACCOUNT_COLUMNS,
  cloneData,
  type AccountType,
  type CategoryKey,
  type CheckedKey,
  type CurrencyState,
  type ProjectionMap,
  type RateManagementData,
  type RowProjectionTotal,
  type ServiceListItem,
  type ServiceProjectionTotal,
  type TariffItem,
  type UsageAccountColumn,
  type UsageType,
} from '../models/ratemanagement.model';
import { formatCurrencyValue, toDisplayValue, toUsdValue } from '../services/ratemanagement.service';
import { ModalBrandFooter, ModalBrandLogo } from './ModalBranding';

interface Props {
  data: RateManagementData;
  currency: CurrencyState;
  projections: ProjectionMap;
  checked: Set<CheckedKey>;
  onClose: () => void;
  onSave: (result: { data: RateManagementData; projections: ProjectionMap; checked: Set<CheckedKey>; changes: number }) => void;
  showToast: (message: string) => void;
}

const EPSILON = 0.0001;

const checkedKeyOf = (usage: UsageType, account: AccountType, category: CategoryKey, id: string): CheckedKey =>
  `${usage}|${account}|${category}|${id}`;

function serviceProjectionKey(category: CategoryKey, id: string) {
  return `${category}|${id}`;
}

/**
 * Pantalla completa de actualización masiva de tarifas.
 * Mantiene un borrador aislado: nada se persiste hasta pulsar "Guardar Todo".
 */
export default function BulkEditScreen({ data, currency, projections, checked, onClose, onSave, showToast }: Props) {
  const [originalData] = useState<RateManagementData>(() => cloneData(data));
  const [draftData, setDraftData] = useState<RateManagementData>(() => cloneData(data));
  const [originalProjections] = useState<ProjectionMap>(() => ({ ...projections }));
  const [draftProjections, setDraftProjections] = useState<ProjectionMap>(() => ({ ...projections }));
  const [originalChecked] = useState<Set<CheckedKey>>(() => new Set(checked));
  const [draftChecked, setDraftChecked] = useState<Set<CheckedKey>>(() => new Set(checked));
  const [pivot, setPivot] = useState(false);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const services = useMemo(() => buildServiceList(draftData), [draftData]);

  const changedCells = useMemo(() => {
    let count = 0;
    Object.keys(draftData).forEach(usageKey => {
      const usage = usageKey as UsageType;
      Object.keys(draftData[usage]).forEach(accountKey => {
        const account = accountKey as AccountType;
        CATEGORY_ORDER.forEach(category => {
          draftData[usage][account][category].forEach(item => {
            const original = originalData[usage][account][category].find(candidate => candidate.id === item.id);
            if (!original || Math.abs(original.value - item.value) > EPSILON || original.active !== item.active) count += 1;
          });
        });
      });
    });
    return count;
  }, [draftData, originalData]);

  const projectionChanges = useMemo(() => {
    let count = 0;
    const keys = new Set([...Object.keys(draftProjections), ...Object.keys(originalProjections)]);
    keys.forEach(key => {
      const before = originalProjections[key];
      const after = draftProjections[key];
      if (before === undefined && (after === undefined || after === 0)) return;
      if (after === undefined && (before === undefined || before === 0)) return;
      if (Math.abs((before ?? 0) - (after ?? 0)) > EPSILON) count += 1;
    });
    return count;
  }, [draftProjections, originalProjections]);

  const checkedChanges = useMemo(() => {
    let count = 0;
    draftChecked.forEach(key => {
      if (!originalChecked.has(key)) count += 1;
    });
    originalChecked.forEach(key => {
      if (!draftChecked.has(key)) count += 1;
    });
    return count;
  }, [draftChecked, originalChecked]);

  const totalChanges = changedCells + projectionChanges + checkedChanges;

  const getCellDisplay = (item: TariffItem) =>
    item.type === 'porcentaje' ? item.value : toDisplayValue(item.value, currency.currency, currency.trm);

  const updateCellValue = (column: UsageAccountColumn, category: CategoryKey, id: string, rawValue: string) => {
    const parsed = Number.parseFloat(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setDraftData(previous => {
      const next = cloneData(previous);
      const item = next[column.usage][column.account][category].find(candidate => candidate.id === id);
      if (!item) return previous;
      item.value = item.type === 'porcentaje' ? parsed : toUsdValue(parsed, currency.currency, currency.trm);
      return next;
    });
  };

  const updateProjectionValue = (category: CategoryKey, id: string, rawValue: string) => {
    const parsed = Number.parseFloat(rawValue);
    setDraftProjections(previous => {
      const next = { ...previous };
      const key = serviceProjectionKey(category, id);
      if (!rawValue || !Number.isFinite(parsed) || parsed <= 0) delete next[key];
      else next[key] = parsed;
      return next;
    });
  };

  const toggleChecked = (column: UsageAccountColumn, category: CategoryKey, id: string) => {
    const key = checkedKeyOf(column.usage, column.account, category, id);
    setDraftChecked(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const calculateServiceTotalProjection = (service: ServiceListItem): ServiceProjectionTotal => {
    const projection = draftProjections[serviceProjectionKey(service.cat, service.id)] ?? 0;
    const hasProjection = projection > 0;
    if (service.type === 'porcentaje') {
      const reference = draftData.empresarial.freemium[service.cat].find(item => item.id === service.id);
      return {
        value: reference?.value ?? 0,
        isPercentage: true,
        hasProjection,
        projection,
        anyChecked: false,
      };
    }
    if (!hasProjection) return { value: 0, isPercentage: false, hasProjection: false, projection: 0, anyChecked: false };
    let total = 0;
    let anyChecked = false;
    USAGE_ACCOUNT_COLUMNS.forEach(column => {
      const item = draftData[column.usage][column.account][service.cat].find(candidate => candidate.id === service.id);
      if (!item) return;
      if (!draftChecked.has(checkedKeyOf(column.usage, column.account, service.cat, service.id))) return;
      anyChecked = true;
      total += getCellDisplay(item) * projection;
    });
    return { value: total, isPercentage: false, hasProjection: hasProjection && anyChecked, projection, anyChecked };
  };

  const calculateRowTotal = (column: UsageAccountColumn): RowProjectionTotal => {
    let total = 0;
    let hasAnyProjection = false;
    services.forEach(service => {
      const item = draftData[column.usage][column.account][service.cat].find(candidate => candidate.id === service.id);
      if (!item) return;
      const projection = draftProjections[serviceProjectionKey(service.cat, service.id)];
      if (!projection || projection <= 0) return;
      if (!draftChecked.has(checkedKeyOf(column.usage, column.account, service.cat, service.id))) return;
      hasAnyProjection = true;
      if (service.type === 'porcentaje') return;
      total += getCellDisplay(item) * projection;
    });
    return { value: total, hasProjection: hasAnyProjection };
  };

  const grandTotal = useMemo(() => {
    let total = 0;
    services.forEach(service => {
      const result = calculateServiceTotalProjection(service);
      if (!result.isPercentage && result.hasProjection) total += result.value;
    });
    return total;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, draftData, draftProjections, draftChecked, currency]);

  const requestClose = () => {
    if (totalChanges > 0 && !window.confirm(`Tiene ${totalChanges} cambio(s) sin guardar. ¿Desea descartarlos?`)) return;
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
      if (event.key === 's' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const resetDraft = () => {
    if (totalChanges > 0 && !window.confirm('¿Restablecer todos los cambios pendientes?')) return;
    setDraftData(cloneData(originalData));
    setDraftProjections({ ...originalProjections });
    setDraftChecked(new Set(originalChecked));
  };

  const save = () => {
    if (totalChanges === 0) {
      showToast('No hay cambios para guardar');
      onClose();
      return;
    }
    const cleanedProjections: ProjectionMap = {};
    Object.keys(draftProjections).forEach(key => {
      if (draftProjections[key] > 0) cleanedProjections[key] = draftProjections[key];
    });
    onSave({ data: draftData, projections: cleanedProjections, checked: draftChecked, changes: totalChanges });
  };

  const isCellChanged = (column: UsageAccountColumn, category: CategoryKey, item: TariffItem) => {
    const original = originalData[column.usage][column.account][category].find(candidate => candidate.id === item.id);
    return !original || Math.abs(original.value - item.value) > EPSILON;
  };

  const isProjectionChanged = (service: ServiceListItem) => {
    const key = serviceProjectionKey(service.cat, service.id);
    const before = originalProjections[key];
    const after = draftProjections[key];
    return Math.abs((before ?? 0) - (after ?? 0)) > EPSILON;
  };

  const renderTariffCell = (column: UsageAccountColumn, service: ServiceListItem) => {
    const item = draftData[column.usage][column.account][service.cat].find(candidate => candidate.id === service.id);
    if (!item) return <td key={`${column.usage}-${column.account}`} className="rm-cell-empty">—</td>;
    const checkedCell = draftChecked.has(checkedKeyOf(column.usage, column.account, service.cat, service.id));
    const changed = isCellChanged(column, service.cat, item);
    return (
      <td key={`${column.usage}-${column.account}`} className="rm-bulk-tariff-cell">
        <input
          type="checkbox"
          className="rm-bulk-check"
          checked={checkedCell}
          onChange={() => toggleChecked(column, service.cat, service.id)}
          title="Incluir en proyección"
          aria-label={`Incluir ${service.name} de ${column.label} ${column.sublabel} en la proyección`}
        />
        <div className="rm-bulk-input-wrap">
          <input
            type="number"
            className={`rm-bulk-input ${checkedCell ? 'checked' : 'unchecked'} ${changed ? 'changed' : ''}`}
            step={service.type === 'porcentaje' ? '0.01' : currency.currency === 'COP' ? '1' : '0.01'}
            min="0"
            value={Number(getCellDisplay(item).toFixed(service.type === 'porcentaje' ? 2 : 4))}
            onChange={event => updateCellValue(column, service.cat, service.id, event.target.value)}
            onFocus={event => event.currentTarget.select()}
            aria-label={`${service.name} · ${column.label} ${column.sublabel}`}
          />
          {service.type === 'porcentaje' && <span className="rm-bulk-suffix">%</span>}
        </div>
      </td>
    );
  };

  const renderProjectionInput = (service: ServiceListItem, idPrefix: string) => {
    const value = draftProjections[serviceProjectionKey(service.cat, service.id)];
    return (
      <input
        key={`${idPrefix}-${service.cat}-${service.id}`}
        id={`${idPrefix}-${service.cat}-${service.id}`}
        type="number"
        step="1"
        min="0"
        value={value ?? ''}
        placeholder="0"
        className={`rm-bulk-input rm-bulk-projection ${isProjectionChanged(service) ? 'changed' : ''}`}
        onChange={event => updateProjectionValue(service.cat, service.id, event.target.value)}
        onFocus={event => event.currentTarget.select()}
        aria-label={`Proyección mensual de ${service.name}`}
      />
    );
  };

  const renderTotalProjectionCell = (result: ServiceProjectionTotal) => {
    if (result.isPercentage) {
      return (
        <td className="rm-total-projection-cell">
          <span className="rm-total-label">Total Proy.</span>
          <strong>{result.value}%</strong>
          <small>sobre valor decl.</small>
        </td>
      );
    }
    if (!result.hasProjection) {
      return (
        <td className="rm-total-projection-cell empty">
          <span className="rm-total-label">Total Proy.</span>
          <em>Sin proyección</em>
          <small>Marque valores</small>
        </td>
      );
    }
    return (
      <td className="rm-total-projection-cell">
        <span className="rm-total-label">Total Proy.</span>
        <strong>{formatCurrencyValue(result.value, currency.currency)}</strong>
        <small>{result.projection.toLocaleString('es-CO')} env/mes</small>
      </td>
    );
  };

  return (
    <div className="rm-fullscreen rm-bulk-screen" role="dialog" aria-modal="true" aria-labelledby="rm-bulk-title">
      <header className="rm-fullscreen-header rm-bulk-header">
        <div className="rm-fullscreen-title">
          <ModalBrandLogo className="rm-header-logo" />
          <div>
            <h2 id="rm-bulk-title">Actualizar Tarifas</h2>
            <p>Marque los valores a incluir en la proyección</p>
          </div>
        </div>
        <div className="rm-fullscreen-tools">
          <span className={`rm-chip ${totalChanges > 0 ? 'success' : ''}`}>{totalChanges} cambio{totalChanges === 1 ? '' : 's'}</span>
          <span className="rm-chip">✓ {draftChecked.size} marcados</span>
          <button type="button" className={`rm-btn rm-btn-glass ${pivot ? 'active' : ''}`} onClick={() => setPivot(current => !current)}>
            ⇄ <span>Pivotar</span>
          </button>
          <button type="button" className="rm-icon-btn rm-icon-btn-inverse" onClick={requestClose} aria-label="Cerrar">✕</button>
        </div>
        <div className="rm-fullscreen-meta">
          <span>Moneda: <strong>{currency.currency}</strong></span>
          {currency.currency === 'COP' && <span>TRM: <strong>{currency.trm.toLocaleString('es-CO')} COP/USD</strong></span>}
          <span>Vista: <strong>{pivot ? 'Uso/Cuenta en filas' : 'Servicios en filas'}</strong></span>
        </div>
      </header>

      <div className="rm-bulk-content">
        <div className="rm-bulk-table-card">
          <div className="rm-bulk-scroll">
            {pivot ? (
              <table className="rm-bulk-table rm-bulk-table-pivot">
                <thead>
                  <tr>
                    <th className="rm-row-header" rowSpan={2}>Uso / Cuenta</th>
                    {CATEGORY_ORDER.map(category => {
                      const categoryServices = services.filter(service => service.cat === category);
                      if (categoryServices.length === 0) return null;
                      return (
                        <th key={category} className={`rm-col-header rm-cat-${CATEGORY_META[category].color}`} colSpan={categoryServices.length}>
                          {CATEGORY_META[category].icon} {CATEGORY_META[category].short}
                        </th>
                      );
                    })}
                    <th className="rm-projection-header" colSpan={services.length}>
                      📊 Proyección Mes
                    </th>
                    <th className="rm-total-header" rowSpan={2}>Total Fila<br /><small>ingreso/mes</small></th>
                  </tr>
                  <tr>
                    {CATEGORY_ORDER.flatMap(category =>
                      services
                        .filter(service => service.cat === category)
                        .map(service => (
                          <th key={`${category}-${service.id}`} className={`rm-col-header sub rm-cat-${CATEGORY_META[category].color}`}>
                            {service.name}
                            <small>{service.type === 'porcentaje' ? '%' : CHARGE_TYPE_LABELS[service.type]}</small>
                          </th>
                        )),
                    )}
                    {services.map(service => (
                      <th key={`proj-${service.cat}-${service.id}`} className="rm-projection-header sub">
                        {service.name}
                        <small>env/mes</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {USAGE_ACCOUNT_COLUMNS.map(column => {
                    const rowTotal = calculateRowTotal(column);
                    return (
                      <tr key={`${column.usage}-${column.account}`}>
                        <td className="rm-row-label">
                          <span className={`rm-dot rm-dot-${column.account}`} />
                          <div>
                            <strong>{column.label}</strong>
                            <small>{column.sublabel}</small>
                          </div>
                        </td>
                        {CATEGORY_ORDER.flatMap(category =>
                          services
                            .filter(service => service.cat === category)
                            .map(service => renderTariffCell(column, service)),
                        )}
                        {services.map(service => (
                          <td key={`proj-${column.usage}-${column.account}-${service.cat}-${service.id}`} className="rm-bulk-projection-cell">
                            {renderProjectionInput(service, `bulk-p-${column.usage}-${column.account}`)}
                          </td>
                        ))}
                        <td className={`rm-total-row-cell ${rowTotal.hasProjection ? '' : 'empty'}`}>
                          <span className="rm-total-label">Total fila</span>
                          {rowTotal.hasProjection ? <strong>{formatCurrencyValue(rowTotal.value, currency.currency)}</strong> : <em>Sin proyección</em>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="rm-bulk-table">
                <thead>
                  <tr>
                    <th className="rm-row-header">Servicio</th>
                    {USAGE_ACCOUNT_COLUMNS.map(column => (
                      <th key={`${column.usage}-${column.account}`} className="rm-col-header">
                        <span className={`rm-dot rm-dot-${column.account}`} /> {column.label}
                        <small>{column.sublabel}</small>
                      </th>
                    ))}
                    <th className="rm-projection-header">📊 Proyección Mes<small>envíos / mes</small></th>
                    <th className="rm-total-header">Total Proyección<small>ingreso mensual</small></th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((service, index) => {
                    const previous = services[index - 1];
                    const showCategory = !previous || previous.cat !== service.cat;
                    const totalResult = calculateServiceTotalProjection(service);
                    return (
                      <Fragment key={`${service.cat}-${service.id}`}>
                        {showCategory && (
                          <tr className="rm-category-row">
                            <td colSpan={USAGE_ACCOUNT_COLUMNS.length + 3} className="rm-row-label">
                              <span>{CATEGORY_META[service.cat].icon}</span> {CATEGORY_META[service.cat].label}
                            </td>
                          </tr>
                        )}
                        <tr className="rm-bulk-row">
                          <td className="rm-row-label">
                            <span className="rm-service-icon">{service.icon}</span>
                            <div>
                              <strong>{service.name}</strong>
                              <small>{service.type === 'porcentaje' ? 'Porcentaje' : CHARGE_TYPE_LABELS[service.type]}</small>
                            </div>
                          </td>
                          {USAGE_ACCOUNT_COLUMNS.map(column => renderTariffCell(column, service))}
                          <td className="rm-bulk-projection-cell">{renderProjectionInput(service, 'bulk')}</td>
                          {renderTotalProjectionCell(totalResult)}
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="rm-bulk-mobile">
          {services.map((service, index) => {
            const result = calculateServiceTotalProjection(service);
            const previous = services[index - 1];
            const showCategory = !previous || previous.cat !== service.cat;
            return (
              <Fragment key={`m-${service.cat}-${service.id}`}>
                {showCategory && (
                  <div className="rm-bulk-mobile-category">
                    <span>{CATEGORY_META[service.cat].icon}</span>
                    {CATEGORY_META[service.cat].label}
                  </div>
                )}
                <article className="rm-bulk-mobile-card">
                <header>
                  <span>{service.icon}</span>
                  <div>
                    <strong>{service.name}</strong>
                    <small>{service.type === 'porcentaje' ? 'Porcentaje (%)' : CHARGE_TYPE_LABELS[service.type]}</small>
                  </div>
                </header>
                <div className="rm-bulk-mobile-grid">
                  {USAGE_ACCOUNT_COLUMNS.map(column => {
                    const item = draftData[column.usage][column.account][service.cat].find(candidate => candidate.id === service.id);
                    if (!item) {
                      return (
                        <div key={`${column.usage}-${column.account}`} className="rm-bulk-mobile-field disabled">
                          <span>{column.label} · {column.sublabel}</span>
                          <em>No disponible</em>
                        </div>
                      );
                    }
                    const key = checkedKeyOf(column.usage, column.account, service.cat, service.id);
                    const isChecked = draftChecked.has(key);
                    return (
                      <label key={`${column.usage}-${column.account}`} className={`rm-bulk-mobile-field ${isChecked ? 'is-checked' : ''}`}>
                        <span><span className={`rm-dot rm-dot-${column.account}`} />{column.label} · {column.sublabel}</span>
                        <div>
                          <input
                            type="checkbox"
                            className="rm-bulk-check"
                            checked={isChecked}
                            onChange={() => toggleChecked(column, service.cat, service.id)}
                          />
                          <input
                            type="number"
                            className={`rm-bulk-input ${isCellChanged(column, service.cat, item) ? 'changed' : ''}`}
                            step={service.type === 'porcentaje' ? '0.01' : currency.currency === 'COP' ? '1' : '0.01'}
                            min="0"
                            value={Number(getCellDisplay(item).toFixed(4))}
                            onChange={event => updateCellValue(column, service.cat, service.id, event.target.value)}
                          />
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="rm-bulk-mobile-footer">
                  <label>
                    <span>Proyección mensual (envíos)</span>
                    {renderProjectionInput(service, 'bulk-m')}
                  </label>
                  <div className={`rm-bulk-mobile-total ${result.hasProjection || result.isPercentage ? '' : 'empty'}`}>
                    <span>Total proyección</span>
                    <strong>
                      {result.isPercentage
                        ? `${result.value}%`
                        : result.hasProjection
                          ? formatCurrencyValue(result.value, currency.currency)
                          : 'Sin proyección'}
                    </strong>
                    {result.hasProjection && !result.isPercentage && <small>{result.projection.toLocaleString('es-CO')} env/mes</small>}
                  </div>
                </div>
              </article>
              </Fragment>
            );
          })}
        </div>
      </div>

      <footer className="rm-fullscreen-footer">
        <div className="rm-footer-summary">
          <span>⚠ Los cambios no guardados se perderán al cerrar</span>
          <div className="rm-grand-total">
            <span>Total General:</span>
            <strong>{formatCurrencyValue(grandTotal, currency.currency)}</strong>
          </div>
        </div>
        <div className="rm-footer-actions">
          <button type="button" className="rm-btn rm-btn-ghost" onClick={resetDraft}>↻ Restablecer</button>
          <button type="button" className="rm-btn rm-btn-ghost" onClick={requestClose}>Cancelar</button>
          <button type="button" className="rm-btn rm-btn-primary" onClick={save}>✓ Guardar Todo</button>
        </div>
      </footer>
      <ModalBrandFooter />
    </div>
  );
}

export function buildServiceList(data: RateManagementData): ServiceListItem[] {
  const services: ServiceListItem[] = [];
  const seen = new Set<string>();
  CATEGORY_ORDER.forEach(category => {
    const referenceItems = data.empresarial.freemium[category] ?? [];
    referenceItems.forEach(item => {
      const key = `${category}|${item.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      services.push({ cat: category, id: item.id, name: item.name, type: item.type, icon: CATEGORY_META[category].icon });
    });
  });
  return services;
}
