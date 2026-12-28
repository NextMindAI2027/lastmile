import { useId, useRef, useState, type FormEvent } from 'react';
import './address-number.css';

export const ADDRESS_NUMBER_COMPLEMENTS = [
  { code: 'AP', label: 'Apartamento' },
  { code: 'IN', label: 'Interior' },
  { code: 'TO', label: 'Torre' },
  { code: 'BL', label: 'Bloque' },
  { code: 'MZ', label: 'Manzana' },
  { code: 'LT', label: 'Lote' },
  { code: 'LC', label: 'Local' },
  { code: 'OF', label: 'Oficina' },
  { code: 'PI', label: 'Piso' },
] as const;

export type AddressNumberComplementCode = (typeof ADDRESS_NUMBER_COMPLEMENTS)[number]['code'];

export type AddressNumberValue = {
  via: string;
  plate: string;
  complementCode: AddressNumberComplementCode | '';
  complementValue: string;
};

export function sanitizeAddressNumberPart(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6);
}

export function formatAddressNumber({ via, plate, complementCode, complementValue }: AddressNumberValue): string {
  const normalizedVia = sanitizeAddressNumberPart(via);
  const normalizedPlate = sanitizeAddressNumberPart(plate);
  const normalizedComplement = sanitizeAddressNumberPart(complementValue);
  const base = `# ${normalizedVia} - ${normalizedPlate}`;
  if (complementCode && normalizedComplement) {
    return `${base} ${complementCode} ${normalizedComplement}`;
  }
  return base;
}

type AddressNumberProps = {
  onAccept: (value: string) => void;
  onClear?: () => void;
  className?: string;
};

export default function AddressNumber({ onAccept, onClear, className = '' }: AddressNumberProps) {
  const viaId = useId();
  const plateId = useId();
  const complementValueId = useId();
  const viaInputRef = useRef<HTMLInputElement>(null);
  const [via, setVia] = useState('');
  const [plate, setPlate] = useState('');
  const [complementCode, setComplementCode] = useState<AddressNumberComplementCode | ''>('');
  const [complementValue, setComplementValue] = useState('');

  const canAccept = Boolean(via && plate && (!complementCode || complementValue));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canAccept) return;
    onAccept(formatAddressNumber({ via, plate, complementCode, complementValue }));
  };

  const handleClear = () => {
    setVia('');
    setPlate('');
    setComplementCode('');
    setComplementValue('');
    onClear?.();
    viaInputRef.current?.focus();
  };

  return (
    <form className={`address-number-form ${className}`.trim()} onSubmit={handleSubmit}>
      <div className="address-number-main">
        <label htmlFor={viaId} className="address-number-symbol" aria-hidden="true">#</label>
        <input
          id={viaId}
          ref={viaInputRef}
          className="address-number-input"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={6}
          value={via}
          onChange={event => setVia(sanitizeAddressNumberPart(event.target.value))}
          placeholder="Número de vía"
          aria-label="Número de vía generadora"
          required
        />
        <label htmlFor={plateId} className="address-number-symbol" aria-hidden="true">-</label>
        <input
          id={plateId}
          className="address-number-input"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={6}
          value={plate}
          onChange={event => setPlate(sanitizeAddressNumberPart(event.target.value))}
          placeholder="Número de placa"
          aria-label="Número de placa"
          required
        />
      </div>

      <div className="address-number-complement">
        <label className="address-number-field">
          <span>Complemento (opcional)</span>
          <select
            value={complementCode}
            onChange={event => {
              setComplementCode(event.target.value as AddressNumberComplementCode | '');
              if (!event.target.value) setComplementValue('');
            }}
          >
            <option value="">Sin complemento</option>
            {ADDRESS_NUMBER_COMPLEMENTS.map(item => (
              <option key={item.code} value={item.code}>{item.code} - {item.label}</option>
            ))}
          </select>
        </label>
        <label className="address-number-field">
          <span>Número o valor</span>
          <input
            id={complementValueId}
            className="address-number-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={6}
            value={complementValue}
            onChange={event => setComplementValue(sanitizeAddressNumberPart(event.target.value))}
            disabled={!complementCode}
            placeholder={complementCode ? 'Ej: 502' : 'Selecciona complemento'}
            aria-label="Valor del complemento"
            required={Boolean(complementCode)}
          />
        </label>
      </div>

      <p className="address-number-hint">
        Formato: # vía - placa complemento (Ej: # 15 - 20 AP 502). Máximo 6 caracteres por campo.
      </p>

      <div className="address-number-actions">
        <button type="button" className="address-number-button secondary" onClick={handleClear}>
          Limpiar
        </button>
        <button type="submit" className="address-number-button primary" disabled={!canAccept}>
          Aceptar
        </button>
      </div>
    </form>
  );
}
