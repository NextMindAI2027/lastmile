import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_META,
  CHARGE_TYPE_LABELS,
  CURRENCY_CONFIG,
  type CategoryKey,
  type ChargeType,
  type CurrencyCode,
  type TariffItem,
} from '../models/ratemanagement.model';
import { toDisplayValue } from '../services/ratemanagement.service';
import { ModalBrandFooter, ModalBrandLogo } from './ModalBranding';

export interface TariffFormPayload {
  id?: string;
  category: CategoryKey;
  name: string;
  /** Valor tal como lo escribe el usuario en la moneda activa (o % si es porcentaje). */
  displayValue: number;
  type: ChargeType;
  desc: string;
  active: boolean;
  freeLimit: number;
}

interface Props {
  open: boolean;
  category: CategoryKey;
  editingItem: TariffItem | null;
  currency: CurrencyCode;
  trm: number;
  onClose: () => void;
  onSubmit: (payload: TariffFormPayload) => void;
}

const CHARGE_TYPES: ChargeType[] = ['fijo', 'porcentaje', 'mensual', 'por_envio'];

const CHARGE_TYPE_OPTIONS: Record<ChargeType, string> = {
  fijo: 'Fijo',
  porcentaje: 'Porcentaje (%)',
  mensual: 'Mensual',
  por_envio: 'Por envío',
};

export default function TariffFormModal({ open, category, editingItem, currency, trm, onClose, onSubmit }: Props) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [type, setType] = useState<ChargeType>('fijo');
  const [desc, setDesc] = useState('');
  const [active, setActive] = useState(true);
  const [freeLimit, setFreeLimit] = useState('2');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setType(editingItem.type);
      setDesc(editingItem.desc);
      setActive(editingItem.active);
      setFreeLimit(String(editingItem.freeLimit ?? 2));
      setValue(
        String(
          editingItem.type === 'porcentaje'
            ? editingItem.value
            : Number(toDisplayValue(editingItem.value, currency, trm).toFixed(2)),
        ),
      );
    } else {
      setName('');
      setValue('');
      setType('fijo');
      setDesc('');
      setActive(true);
      setFreeLimit(category === 'vas' ? '2' : '0');
    }
  }, [open, editingItem, category, currency, trm]);

  const meta = useMemo(() => CATEGORY_META[category], [category]);
  const currencyMeta = CURRENCY_CONFIG[currency];

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseFloat(value);
    const parsedFreeLimit = Number.parseInt(freeLimit, 10);
    if (!name.trim() || !Number.isFinite(parsed) || parsed < 0) return;
    if (!Number.isInteger(parsedFreeLimit) || parsedFreeLimit < 0) return;
    onSubmit({
      id: editingItem?.id,
      category,
      name: name.trim(),
      displayValue: parsed,
      type,
      desc: desc.trim(),
      active,
      freeLimit: Math.min(10000, parsedFreeLimit),
    });
  };

  return (
    <div className="rm-overlay" role="dialog" aria-modal="true" aria-labelledby="rm-tariff-modal-title">
      <div className="rm-modal rm-modal-narrow app-form-modal">
        <header className="rm-modal-header">
          <div className="rm-modal-heading">
            <ModalBrandLogo />
            <div>
              <h3 id="rm-tariff-modal-title">{editingItem ? 'Editar Tarifa' : 'Nueva Tarifa'}</h3>
              <p>{editingItem ? `Modificando: ${editingItem.name}` : `Complete los datos · ${meta.label}`}</p>
            </div>
          </div>
          <button type="button" className="rm-icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <form className="rm-form app-form" onSubmit={handleSubmit}>
          <div className="rm-field">
            <label htmlFor="rm-form-name">Nombre del servicio <span className="required">*</span></label>
            <input
              id="rm-form-name"
              type="text"
              required
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="Ej: Envío estándar nacional"
            />
          </div>
          <div className="rm-form-grid">
            <div className="rm-field">
              <label htmlFor="rm-form-value">Valor ({type === 'porcentaje' ? '%' : currencyMeta.label}) <span className="required">*</span></label>
              <div className="rm-input-prefix">
                <span>{type === 'porcentaje' ? '%' : currencyMeta.symbol}</span>
                <input
                  id="rm-form-value"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={value}
                  onChange={event => setValue(event.target.value)}
                  placeholder="0.00"
                />
              </div>
            </div>
            <div className="rm-field">
              <label htmlFor="rm-form-type">Tipo de cobro</label>
              <select id="rm-form-type" value={type} onChange={event => setType(event.target.value as ChargeType)}>
                {CHARGE_TYPES.map(option => (
                  <option key={option} value={option}>{CHARGE_TYPE_OPTIONS[option]}</option>
                ))}
              </select>
            </div>
            <div className="rm-field">
              <label htmlFor="rm-form-free-limit">Tope libre (usos sin cobro)</label>
              <input
                id="rm-form-free-limit"
                type="number"
                step="1"
                min="0"
                max="10000"
                required
                value={freeLimit}
                onChange={event => setFreeLimit(event.target.value)}
                placeholder="2"
              />
              <small>Consultas, archivos o fotos incluidas antes de liquidar la tarifa VAS.</small>
            </div>
          </div>
          <div className="rm-field">
            <label htmlFor="rm-form-desc">Descripción</label>
            <textarea
              id="rm-form-desc"
              rows={2}
              value={desc}
              onChange={event => setDesc(event.target.value)}
              placeholder="Descripción breve del servicio..."
            />
          </div>
          <label className="rm-checkbox-card">
            <input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} />
            <span>Tarifa activa</span>
          </label>
          <div className="rm-modal-actions">
            <button type="button" className="rm-btn rm-btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="rm-btn rm-btn-primary">Guardar</button>
          </div>
        </form>
        <ModalBrandFooter />
      </div>
    </div>
  );
}
