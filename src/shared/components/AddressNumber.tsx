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

export function sanitizeAddressNumberPart(value: string, allowSpaces = false): string {
  const cleaned = value.toUpperCase().replace(allowSpaces ? /[^0-9A-Z\s]/g : /[^0-9A-Z]/g, '');
  const normalized = allowSpaces ? cleaned.replace(/\s+/g, ' ') : cleaned;
  return normalized.slice(0, 6);
}

function normalizeAddressNumberPart(value: string, allowSpaces = false): string {
  return sanitizeAddressNumberPart(value, allowSpaces).trim();
}

export function formatAddressNumber({ via, plate, complementCode, complementValue }: AddressNumberValue): string {
  const normalizedVia = normalizeAddressNumberPart(via, true);
  const normalizedPlate = normalizeAddressNumberPart(plate, true);
  const normalizedComplement = normalizeAddressNumberPart(complementValue);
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

  const normalizedVia = normalizeAddressNumberPart(via, true);
  const normalizedPlate = normalizeAddressNumberPart(plate, true);
  const normalizedComplement = normalizeAddressNumberPart(complementValue);
  const canAccept = Boolean(normalizedVia && normalizedPlate && (!complementCode || normalizedComplement));
  const previewValue = (() => {
    const previewVia = normalizedVia || 'vía';
    const previewPlate = normalizedPlate || 'placa';
    const base = `# ${previewVia} - ${previewPlate}`;
    if (!complementCode) return base;
    return normalizedComplement ? `${base} ${complementCode} ${normalizedComplement}` : `${base} ${complementCode}`;
  })();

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
        <span className="address-number-symbol" aria-hidden="true">#</span>
        <label className={`address-number-floating-field${normalizedVia ? ' has-value' : ''}`} htmlFor={viaId}>
          <span className="address-number-floating-label">Número de vía</span>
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
            onChange={event => setVia(sanitizeAddressNumberPart(event.target.value, true))}
            placeholder=" "
            required
          />
        </label>
        <span className="address-number-symbol" aria-hidden="true">-</span>
        <label className={`address-number-floating-field${normalizedPlate ? ' has-value' : ''}`} htmlFor={plateId}>
          <span className="address-number-floating-label">Número de placa</span>
          <input
            id={plateId}
            className="address-number-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={6}
            value={plate}
            onChange={event => setPlate(sanitizeAddressNumberPart(event.target.value, true))}
            placeholder=" "
            required
          />
        </label>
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
        <label className={`address-number-floating-field${normalizedComplement ? ' has-value' : ''}`} htmlFor={complementValueId}>
          <span className="address-number-floating-label">Número o valor del complemento</span>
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
            placeholder=" "
            required={Boolean(complementCode)}
          />
        </label>
      </div>

      <p className="address-number-hint">
        Formato: # vía - placa complemento (Ej: # 15 - 20 AP 502). Máximo 6 caracteres por campo.
      </p>
      <div className="address-number-preview" role="status" aria-live="polite">
        <span className="address-number-preview-label">Número completo</span>
        <span className="address-number-preview-value">{previewValue}</span>
      </div>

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
