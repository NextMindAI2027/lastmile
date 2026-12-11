import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_META,
  CHARGE_TYPE_LABELS,
  USAGE_ACCOUNT_COLUMNS,
  type CategoryKey,
  type CategoryTone,
  type CurrencyCode,
  type TariffItem,
} from '../models/ratemanagement.model';
import { formatCurrencyValue, toDisplayValue } from '../services/ratemanagement.service';
import { ModalBrandFooter, ModalBrandLogo } from './ModalBranding';

export interface ProjectionTarget {
  category: CategoryKey;
  item: TariffItem;
}

interface Props {
  open: boolean;
  target: ProjectionTarget | null;
  currency: CurrencyCode;
  trm: number;
  onClose: () => void;
}

type ProjectionKey = 'emp-fre' | 'emp-pre' | 'per-fre' | 'per-pre';

const PROJECTION_KEYS: ProjectionKey[] = ['emp-fre', 'emp-pre', 'per-fre', 'per-pre'];

const CARD_TONES: Record<ProjectionKey, { usage: string; account: string; tone: CategoryTone }> = {
  'emp-fre': { usage: 'Empresarial', account: 'Freemium', tone: 'indigo' },
  'emp-pre': { usage: 'Empresarial', account: 'Premium', tone: 'amber' },
  'per-fre': { usage: 'Personal', account: 'Freemium', tone: 'purple' },
  'per-pre': { usage: 'Personal', account: 'Premium', tone: 'rose' },
};

const EMPTY_QUANTITIES: Record<ProjectionKey, string> = {
  'emp-fre': '',
  'emp-pre': '',
  'per-fre': '',
  'per-pre': '',
};

export default function ProjectionModal({ open, target, currency, trm, onClose }: Props) {
  const [quantities, setQuantities] = useState<Record<ProjectionKey, string>>(EMPTY_QUANTITIES);

  useEffect(() => {
    if (!open) return;
    setQuantities(EMPTY_QUANTITIES);
  }, [open, target]);

  const summary = useMemo(() => {
    if (!target) return null;
    const item = target.item;
    const unitValue = item.type === 'porcentaje' ? item.value : toDisplayValue(item.value, currency, trm);
    let totalShipments = 0;
    let totalRevenue = 0;
    const subtotals = {} as Record<ProjectionKey, number>;
    PROJECTION_KEYS.forEach(key => {
      const quantity = Number.parseFloat(quantities[key]) || 0;
      const subtotal = quantity * unitValue;
      subtotals[key] = subtotal;
      totalShipments += quantity;
      totalRevenue += subtotal;
    });
    return { unitValue, subtotals, totalShipments, totalRevenue };
  }, [target, quantities, currency, trm]);

  if (!open || !target || !summary) return null;

  const meta = CATEGORY_META[target.category];
  const item = target.item;
  const isPercentage = item.type === 'porcentaje';
  const valueText = isPercentage
    ? `${item.value}%`
    : `${formatCurrencyValue(toDisplayValue(item.value, currency, trm), currency)} ${CHARGE_TYPE_LABELS[item.type] ?? ''}`;

  const renderSubtotal = (key: ProjectionKey) => {
    const quantity = Number.parseFloat(quantities[key]) || 0;
    if (isPercentage) return quantity > 0 ? `${summary.subtotals[key].toFixed(2)}%` : formatCurrencyValue(0, currency);
    return formatCurrencyValue(summary.subtotals[key], currency);
  };

  return (
    <div className="rm-overlay" role="dialog" aria-modal="true" aria-labelledby="rm-projection-title">
      <div className="rm-modal rm-modal-wide">
        <header className="rm-modal-header rm-modal-header-gradient">
          <div className="rm-modal-heading">
            <ModalBrandLogo />
            <div>
              <p className="rm-eyebrow">Proyección de Ingresos</p>
              <h3 id="rm-projection-title">{item.name}</h3>
              <p>{meta.label} · {valueText}</p>
            </div>
          </div>
          <button type="button" className="rm-icon-btn rm-icon-btn-inverse" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div className="rm-modal-body">
          <div className="rm-info-banner">
            💡 Ingrese el número de envíos estimados por cada combinación de tipo de uso y clase de cuenta. Calculado en {currency}.
          </div>
          <div className="rm-projection-grid">
            {PROJECTION_KEYS.map(key => {
              const tone = CARD_TONES[key];
              const hasValue = (Number.parseFloat(quantities[key]) || 0) > 0;
              return (
                <div key={key} className={`rm-projection-card rm-tone-${tone.tone} ${hasValue ? 'has-value' : ''}`}>
                  <div className="rm-projection-card-head">
                    <span className={`rm-dot rm-dot-${tone.account === 'Freemium' ? 'freemium' : 'premium'}`} />
                    <div>
                      <strong>{tone.usage}</strong>
                      <small>{tone.account}</small>
                    </div>
                  </div>
                  <div className="rm-projection-input">
                    <input
                      type="number"
                      min="0"
                      value={quantities[key]}
                      onChange={event => setQuantities(current => ({ ...current, [key]: event.target.value }))}
                      placeholder="0"
                    />
                    <span>envíos</span>
                  </div>
                  <div className="rm-projection-subtotal">
                    <span>Subtotal</span>
                    <strong>{renderSubtotal(key)}</strong>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rm-projection-total">
            <div>
              <span>Total de envíos proyectados</span>
              <strong>{summary.totalShipments.toLocaleString('es-CO')}</strong>
            </div>
            <div className="rm-projection-total-revenue">
              <span>Ingreso total proyectado</span>
              <small>Calculado en {currency}</small>
              <strong>{isPercentage ? `${summary.totalRevenue.toFixed(2)}%` : formatCurrencyValue(summary.totalRevenue, currency)}</strong>
            </div>
          </div>
          <div className="rm-modal-actions">
            <button type="button" className="rm-btn rm-btn-ghost" onClick={() => setQuantities(EMPTY_QUANTITIES)}>Limpiar</button>
            <button type="button" className="rm-btn rm-btn-primary rm-btn-grow" onClick={onClose}>Cerrar</button>
          </div>
        </div>
        <ModalBrandFooter />
      </div>
    </div>
  );
}
