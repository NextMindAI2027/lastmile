import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { COLOMBIA_DEPARTMENTS, COLOMBIAN_STREET_TYPES } from '../../address/data/colombia';
import {
  getAddressAbbreviationSuggestions,
  hasAddressTokenSeparator,
  insertAbbreviationAtCursor,
  replaceFirstTokenWithAbbreviation,
} from '../../address/utils/addressAbbreviations';
import { ADDRESS_FORMAT_HINT, MAX_ADDRESS_LINE_LENGTH, validateAddress } from '../../../utils/address';
import AddressNumber from '../../../shared/components/AddressNumber';
import { LOCALIDADES_DATA } from '../data/localidades';
import type { LocationValue } from '../models/location.model';
import './location.css';

type LocationProps = {
  open: boolean;
  targetLabel?: string;
  initialValue?: Partial<LocationValue>;
  onClose: () => void;
  onAccept: (value: LocationValue) => void;
};

const streetTypeFilters = ['all', 'vía principal', 'vía arterial', 'vía diagonal', 'vía regional', 'vía especial', 'vía rural', 'referencia', 'complemento'];

export default function Location({ open, targetLabel, initialValue, onClose, onAccept }: LocationProps) {
  const [departamento, setDepartamento] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [indicacion, setIndicacion] = useState('');
  const [localidad, setLocalidad] = useState<string | null>(null);
  const [barrio, setBarrio] = useState<string | null>(null);
  const [validated, setValidated] = useState(false);
  const [validating, setValidating] = useState(false);
  const [normalizedAddress, setNormalizedAddress] = useState('');
  const [error, setError] = useState('');
  const [localidadModalOpen, setLocalidadModalOpen] = useState(false);
  const [draftLocalidad, setDraftLocalidad] = useState('');
  const [draftBarrio, setDraftBarrio] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [addressNumberOpen, setAddressNumberOpen] = useState(false);
  const [helpSearch, setHelpSearch] = useState('');
  const [helpCategory, setHelpCategory] = useState('all');
  const [insertedAbbr, setInsertedAbbr] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const direccionInputRef = useRef<HTMLInputElement>(null);
  const direccionCursorRef = useRef({ start: 0, end: 0 });
  const validationTimer = useRef<number | null>(null);

  const departments = useMemo(
    () => Object.keys(COLOMBIA_DEPARTMENTS).sort((left, right) => left.localeCompare(right, 'es')),
    [],
  );

  const cities = useMemo(() => {
    if (!departamento) return [];
    return [...(COLOMBIA_DEPARTMENTS[departamento] ?? [])].sort((left, right) => left.localeCompare(right, 'es'));
  }, [departamento]);

  const addressValidation = useMemo(() => validateAddress(direccion), [direccion]);
  const direccionValid = addressValidation.isValid;
  const hasAddressSeparator = hasAddressTokenSeparator(direccion);
  const addressSuggestions = useMemo(() => getAddressAbbreviationSuggestions(direccion), [direccion]);
  const showSuggestions = suggestionsOpen && !hasAddressSeparator && addressSuggestions.length > 0;
  const localidades = ciudad ? Object.keys(LOCALIDADES_DATA[ciudad] ?? {}).sort((left, right) => left.localeCompare(right, 'es')) : [];
  const barrios = ciudad && draftLocalidad ? (LOCALIDADES_DATA[ciudad]?.[draftLocalidad] ?? []) : [];
  const canValidate = Boolean(departamento && ciudad && direccionValid);
  const cityOptions = useMemo(
    () => (ciudad && !cities.includes(ciudad) ? [ciudad, ...cities] : cities),
    [cities, ciudad],
  );

  const helpRows = useMemo(() => {
    const query = helpSearch.toLowerCase().trim();
    return COLOMBIAN_STREET_TYPES.filter(item => {
      if (helpCategory !== 'all' && item.category !== helpCategory) return false;
      if (!query) return true;
      return `${item.abbr} ${item.name} ${item.plural} ${item.description}`.toLowerCase().includes(query);
    });
  }, [helpSearch, helpCategory]);

  useEffect(() => {
    if (!open) return;
    if (validationTimer.current) {
      window.clearTimeout(validationTimer.current);
      validationTimer.current = null;
    }
    const initialDepartment = initialValue?.departamento ?? '';
    const initialCity = initialValue?.ciudad ?? '';
    const availableCities = COLOMBIA_DEPARTMENTS[initialDepartment] ?? [];
    const resolvedCity = availableCities.includes(initialCity)
      ? initialCity
      : initialCity === 'Bogotá' && availableCities.includes('Bogotá D.C.')
        ? 'Bogotá D.C.'
        : initialCity;
    const initialAddress = initialValue?.direccion ?? '';
    setDepartamento(initialDepartment);
    setCiudad(resolvedCity);
    setDireccion(initialAddress);
    setIndicacion(initialValue?.indicacion ?? '');
    setLocalidad(initialValue?.localidad ?? null);
    setBarrio(initialValue?.barrio ?? null);
    setValidated(false);
    setValidating(false);
    setNormalizedAddress('');
    setError('');
    setLocalidadModalOpen(false);
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    direccionCursorRef.current = { start: initialAddress.length, end: initialAddress.length };
    setHelpOpen(false);
    setAddressNumberOpen(false);
    setHelpSearch('');
    setHelpCategory('all');
    setInsertedAbbr('');
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      if (validationTimer.current) window.clearTimeout(validationTimer.current);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (addressNumberOpen) {
        setAddressNumberOpen(false);
        return;
      }
      if (suggestionsOpen) {
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
        return;
      }
      if (helpOpen) {
        setHelpOpen(false);
        return;
      }
      if (localidadModalOpen) {
        setLocalidadModalOpen(false);
        return;
      }
      onClose();
    };
    // Fase de captura: si Location se abre sobre otro modal, Escape solo
    // debe cerrar la validación de dirección.
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, helpOpen, addressNumberOpen, localidadModalOpen, suggestionsOpen, onClose]);

  if (!open) return null;

  const resetValidated = () => {
    if (validationTimer.current) {
      window.clearTimeout(validationTimer.current);
      validationTimer.current = null;
    }
    setValidated(false);
    setValidating(false);
    setNormalizedAddress('');
    setError('');
  };

  const rememberAddressCursor = (input: HTMLInputElement | null = direccionInputRef.current) => {
    if (!input) return;
    direccionCursorRef.current = {
      start: input.selectionStart ?? input.value.length,
      end: input.selectionEnd ?? input.value.length,
    };
  };

  const handleAddressChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setDireccion(value);
    resetValidated();
    setActiveSuggestionIndex(-1);
    direccionCursorRef.current = {
      start: event.target.selectionStart ?? value.length,
      end: event.target.selectionEnd ?? value.length,
    };
    const hasSeparator = /^\s*\S+\s/.test(value);
    setSuggestionsOpen(Boolean(value.trim()) && !hasSeparator);
  };

  const handleAddressFocus = (event: ReactFocusEvent<HTMLInputElement>) => {
    rememberAddressCursor(event.currentTarget);
    const value = event.currentTarget.value;
    setSuggestionsOpen(Boolean(value.trim()) && !/^\s*\S+\s/.test(value));
  };

  const handleAddressBlur = (event: ReactFocusEvent<HTMLInputElement>) => {
    rememberAddressCursor(event.currentTarget);
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
  };

  const selectAddressSuggestion = (abbr: string) => {
    const { value: nextValue, cursor } = replaceFirstTokenWithAbbreviation(direccion, abbr);
    setDireccion(nextValue);
    resetValidated();
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    direccionCursorRef.current = { start: cursor, end: cursor };
    window.requestAnimationFrame(() => {
      const input = direccionInputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(cursor, cursor);
    });
  };

  const handleAddressKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIndex(index => (index + 1) % addressSuggestions.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIndex(index => (index <= 0 ? addressSuggestions.length - 1 : index - 1));
      return;
    }
    if (event.key === 'Enter' && activeSuggestionIndex >= 0 && activeSuggestionIndex < addressSuggestions.length) {
      event.preventDefault();
      selectAddressSuggestion(addressSuggestions[activeSuggestionIndex].abbr);
    }
  };

  const openHelpModal = () => {
    rememberAddressCursor();
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    setAddressNumberOpen(false);
    setInsertedAbbr('');
    setHelpOpen(true);
  };

  const openAddressNumberModal = () => {
    rememberAddressCursor();
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    setHelpOpen(false);
    setAddressNumberOpen(true);
  };

  const handleAddressNumberAccept = (value: string) => {
    const cursor = direccionCursorRef.current;
    const result = insertAbbreviationAtCursor(direccion, value, cursor.start, cursor.end);
    setDireccion(result.value);
    direccionCursorRef.current = { start: result.cursor, end: result.cursor };
    resetValidated();
    setAddressNumberOpen(false);
    window.requestAnimationFrame(() => {
      const input = direccionInputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(result.cursor, result.cursor);
    });
  };

  const handleAbbreviationClick = (abbr: string) => {
    const cursor = direccionCursorRef.current;
    const result = insertAbbreviationAtCursor(direccion, abbr, cursor.start, cursor.end);
    setDireccion(result.value);
    direccionCursorRef.current = { start: result.cursor, end: result.cursor };
    resetValidated();
    setInsertedAbbr(abbr);
    setHelpOpen(false);
    window.requestAnimationFrame(() => {
      const input = direccionInputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(result.cursor, result.cursor);
    });
  };

  const handleDepartmentChange = (value: string) => {
    setDepartamento(value);
    setCiudad('');
    setLocalidad(null);
    setBarrio(null);
    resetValidated();
  };

  const handleCityChange = (value: string) => {
    setCiudad(value);
    setLocalidad(null);
    setBarrio(null);
    resetValidated();
  };

  const openLocalidadModal = () => {
    if (!ciudad) return;
    setDraftLocalidad(localidad ?? '');
    setDraftBarrio(barrio ?? '');
    setLocalidadModalOpen(true);
  };

  const saveLocalidad = () => {
    setLocalidad(draftLocalidad || null);
    setBarrio(draftBarrio || null);
    setLocalidadModalOpen(false);
    resetValidated();
  };

  const handleValidateAddress = () => {
    if (!canValidate) return;
    setValidating(true);
    setError('');
    setValidated(false);
    if (validationTimer.current) window.clearTimeout(validationTimer.current);
    validationTimer.current = window.setTimeout(() => {
      const result = validateAddress(direccion);
      setValidating(false);
      if (!result.isValid) {
        setValidated(false);
        setNormalizedAddress('');
        setError(result.message ?? '');
        return;
      }
      setNormalizedAddress(result.normalized);
      setValidated(true);
      setError('');
    }, 450);
  };

  const acceptAddress = () => {
    const result = validateAddress(direccion);
    if (!validated || !result.isValid) {
      setValidated(false);
      setError(result.message ?? '');
      return;
    }
    onAccept({
      departamento,
      ciudad,
      direccion: result.normalized,
      indicacion: indicacion.trim() || undefined,
      localidad,
      barrio,
    });
  };

  const clearForm = () => {
    resetValidated();
    setDepartamento('');
    setCiudad('');
    setDireccion('');
    setIndicacion('');
    setLocalidad(null);
    setBarrio(null);
    setInsertedAbbr('');
    setAddressNumberOpen(false);
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    direccionCursorRef.current = { start: 0, end: 0 };
  };

  return createPortal(
    <div className="location-overlay" role="dialog" aria-modal="true" aria-labelledby="location-title">
      <header className="location-header">
        <button ref={closeButtonRef} type="button" className="location-back" onClick={onClose} aria-label="Volver">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </button>
        <div className="location-title">
          <h1 id="location-title">Validación de Dirección</h1>
          <p>{targetLabel ? `Ingrese y valide la dirección de ${targetLabel}` : 'Ingrese y valide la dirección de entrega'}</p>
        </div>
      </header>

      <main className="location-main">
        <section className="location-card">
          <div className="location-section-header">
            <div className="location-section-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </div>
            <div>
              <h2>Datos de la Dirección</h2>
              <p>Selecciona la ubicación y valida el formato de la dirección.</p>
            </div>
          </div>

          <form className="location-form" onSubmit={event => { event.preventDefault(); handleValidateAddress(); }}>
            <div className="location-row location-row-three">
              <label className="location-field">
                <span>Departamento <b>*</b></span>
                <select value={departamento} onChange={event => handleDepartmentChange(event.target.value)} required>
                  <option value="">-- Seleccione --</option>
                  {departments.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="location-field">
                <span>Ciudad <b>*</b></span>
                <select value={ciudad} onChange={event => handleCityChange(event.target.value)} disabled={!departamento} required>
                  <option value="">{departamento ? '-- Seleccione --' : '-- Primero seleccione departamento --'}</option>
                  {cityOptions.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <div className="location-field">
                <span>Localidad <small>(opcional)</small></span>
                <button type="button" className={`location-locality-button${localidad ? ' has-value' : ''}`} onClick={openLocalidadModal} disabled={!ciudad}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <polyline points="9 22 9 12 15 12 15 22" />
                  </svg>
                  {localidad ? `${localidad}${barrio ? ` · ${barrio}` : ''}` : 'Seleccionar localidad'}
                </button>
              </div>
            </div>

            <div className="location-row location-row-two">
              <div className="location-field location-address-field">
                <span className="location-address-label">
                  <label htmlFor="location-address">Dirección <b>*</b></label>
                  <span className="location-address-actions">
                    <button type="button" className="location-help-button" onClick={openHelpModal} aria-label="Ver tipos de vía colombianas">Tipos de vía</button>
                    <button type="button" className="location-help-button" onClick={openAddressNumberModal} aria-label="Capturar número de placa">Número Placa</button>
                  </span>
                </span>
                <div className="location-address-control">
                  <input
                    id="location-address"
                    ref={direccionInputRef}
                    type="text"
                    value={direccion}
                    onChange={handleAddressChange}
                    onFocus={handleAddressFocus}
                    onBlur={handleAddressBlur}
                    onSelect={event => rememberAddressCursor(event.currentTarget)}
                    onClick={event => rememberAddressCursor(event.currentTarget)}
                    onKeyUp={event => rememberAddressCursor(event.currentTarget)}
                    onKeyDown={handleAddressKeyDown}
                    placeholder={ADDRESS_FORMAT_HINT}
                    className={direccion.trim() ? (direccionValid ? 'is-valid' : 'is-invalid') : ''}
                    maxLength={MAX_ADDRESS_LINE_LENGTH}
                    autoComplete="street-address"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showSuggestions}
                    aria-controls="location-address-suggestions"
                    aria-activedescendant={showSuggestions && activeSuggestionIndex >= 0
                      ? `location-address-option-${addressSuggestions[activeSuggestionIndex]?.abbr}`
                      : undefined}
                    aria-invalid={Boolean(direccion.trim()) && !direccionValid}
                    aria-describedby={direccion.trim() ? 'location-address-feedback' : undefined}
                    required
                  />
                  {showSuggestions && (
                    <ul id="location-address-suggestions" className="location-suggestions" role="listbox" aria-label="Tipos de vía">
                      {addressSuggestions.map((item, index) => (
                        <li key={item.abbr} role="presentation">
                          <button
                            id={`location-address-option-${item.abbr}`}
                            type="button"
                            role="option"
                            aria-selected={activeSuggestionIndex === index}
                            className={`location-suggestion${activeSuggestionIndex === index ? ' is-active' : ''}`}
                            onMouseDown={event => event.preventDefault()}
                            onMouseEnter={() => setActiveSuggestionIndex(index)}
                            onClick={() => selectAddressSuggestion(item.abbr)}
                          >
                            <span className="location-suggestion-abbr">{item.abbr}</span>
                            <span className="location-suggestion-name">{item.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <label className="location-field">
                <span>Indicación <small>(opcional)</small></span>
                <input
                  type="text"
                  value={indicacion}
                  onChange={event => { setIndicacion(event.target.value); resetValidated(); }}
                  placeholder="Ej: Frente al éxito"
                />
              </label>
            </div>

            {direccion.trim() && (
              <p id="location-address-feedback" className={`location-feedback ${direccionValid ? 'success' : 'error'}`} role="status">
                {direccionValid ? '✓ Formato de dirección válido' : `✗ Formato inválido. ${ADDRESS_FORMAT_HINT}`}
              </p>
            )}
            {error && <p className="location-feedback error" role="alert">{error}</p>}

            {validated && (
              <div className="location-complete">
                <div className="location-complete-header">
                  <span className="location-complete-icon">✓</span>
                  <strong>Dirección Validada Exitosamente</strong>
                </div>
                <div className="location-complete-body">
                  <p><strong>Dirección:</strong> {normalizedAddress}</p>
                  <p><strong>Ciudad:</strong> {ciudad}</p>
                  <p><strong>Departamento:</strong> {departamento}</p>
                  {indicacion.trim() && <p><strong>Indicación:</strong> {indicacion.trim()}</p>}
                  {localidad && <p><strong>Localidad:</strong> {localidad}{barrio ? ` · ${barrio}` : ''}</p>}
                </div>
              </div>
            )}

            <div className="location-form-actions">
              <button type="button" className="location-button secondary" onClick={clearForm}>
                Limpiar
              </button>
              <button type="submit" className="location-button primary" disabled={!canValidate || validating}>
                {validating ? 'Validando...' : 'Validar Dirección'}
              </button>
              {validated && (
                <button type="button" className="location-button success" onClick={acceptAddress}>
                  ✓ Aceptar Dirección
                </button>
              )}
            </div>
          </form>
        </section>
      </main>

      {localidadModalOpen && (
        <div className="location-submodal" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setLocalidadModalOpen(false); }}>
          <div className="location-submodal-card" role="dialog" aria-modal="true" aria-labelledby="location-locality-title">
            <div className="location-submodal-header">
              <div>
                <h2 id="location-locality-title">Localidad y barrio</h2>
                <p>Selecciona la localidad y barrio para {ciudad}.</p>
              </div>
              <button type="button" className="location-icon-button" onClick={() => setLocalidadModalOpen(false)} aria-label="Cerrar">✕</button>
            </div>
            {localidades.length === 0 ? (
              <p className="location-empty">No hay localidades disponibles para esta ciudad.</p>
            ) : (
              <div className="location-submodal-fields">
                <label className="location-field">
                  <span>Localidad</span>
                  <select value={draftLocalidad} onChange={event => { setDraftLocalidad(event.target.value); setDraftBarrio(''); }}>
                    <option value="">-- Seleccione una localidad --</option>
                    {localidades.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="location-field">
                  <span>Barrio</span>
                  <select value={draftBarrio} onChange={event => setDraftBarrio(event.target.value)} disabled={!draftLocalidad}>
                    <option value="">-- Seleccione un barrio --</option>
                    {barrios.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="location-form-actions">
              <button type="button" className="location-button secondary" onClick={() => setLocalidadModalOpen(false)}>Cancelar</button>
              <button type="button" className="location-button primary" onClick={saveLocalidad}>Guardar localidad</button>
            </div>
          </div>
        </div>
      )}

      {helpOpen && (
        <div className="location-submodal" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
          <div className="location-submodal-card location-help-card" role="dialog" aria-modal="true" aria-labelledby="location-help-title">
            <div className="location-submodal-header">
              <div>
                <h2 id="location-help-title">Tipos de vía</h2>
                <p>Guía de abreviaturas para direcciones colombianas. Haz clic en una abreviatura para insertarla en Dirección.</p>
              </div>
              <button type="button" className="location-icon-button" onClick={() => setHelpOpen(false)} aria-label="Cerrar">✕</button>
            </div>
            <div className="location-help-toolbar">
              <input type="search" value={helpSearch} onChange={event => setHelpSearch(event.target.value)} placeholder="Buscar por nombre, abreviatura o descripción..." autoFocus />
              <select value={helpCategory} onChange={event => setHelpCategory(event.target.value)}>
                {streetTypeFilters.map(category => <option key={category} value={category}>{category === 'all' ? 'Todas las categorías' : category}</option>)}
              </select>
            </div>
            {insertedAbbr && (
              <p className="location-help-status" role="status">
                Abreviatura <strong>{insertedAbbr}</strong> insertada en Dirección.
              </p>
            )}
            <div className="location-help-table-wrap">
              <table className="location-help-table">
                <thead><tr><th>Abreviatura</th><th>Tipo</th><th>Descripción</th><th>Ejemplo</th></tr></thead>
                <tbody>
                  {helpRows.map(item => (
                    <tr
                      key={item.abbr}
                      className="location-help-row"
                      onClick={() => handleAbbreviationClick(item.abbr)}
                      title={`Insertar ${item.abbr} en Dirección`}
                    >
                      <td>
                        <button
                          type="button"
                          className="location-abbr-button"
                          onClick={event => {
                            event.stopPropagation();
                            handleAbbreviationClick(item.abbr);
                          }}
                          aria-label={`Insertar abreviatura ${item.abbr} en Dirección`}
                        >
                          {item.abbr}
                        </button>
                      </td>
                      <td>{item.name}</td>
                      <td>{item.description}</td>
                      <td><code>{item.example}</code></td>
                    </tr>
                  ))}
                  {helpRows.length === 0 && <tr><td colSpan={4} className="location-empty">Sin resultados.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="location-form-actions">
              <button type="button" className="location-button primary" onClick={() => setHelpOpen(false)}>Entendido</button>
            </div>
          </div>
        </div>
      )}

      {addressNumberOpen && (
        <div className="location-submodal" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAddressNumberOpen(false); }}>
          <div className="location-submodal-card location-number-card" role="dialog" aria-modal="true" aria-labelledby="location-number-title">
            <div className="location-submodal-header">
              <div>
                <h2 id="location-number-title">Número de placa</h2>
                <p>Captura el número de vía y placa de la dirección.</p>
              </div>
              <button type="button" className="location-icon-button" onClick={() => setAddressNumberOpen(false)} aria-label="Cerrar">✕</button>
            </div>
            <AddressNumber onAccept={handleAddressNumberAccept} />
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
