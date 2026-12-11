import { useEffect, useRef, useState } from 'react';
import { getSession } from '../../../services/auth';
import {
  CARGO_NATURE_ORDER,
  CARGO_NATURES,
  DEFAULT_CARGO_NATURE,
  canSelectCargoNature,
  getVehicleTypesForNature,
  type CargoNatureId,
} from '../models/naturecargo.model';
import {
  clearNatureCargoSelection,
  createDefaultNatureCargoSelection,
  loadNatureCargoSelection,
  saveNatureCargoSelection,
  type PersistedNatureCargoSelection,
} from '../services/naturecargo.service';
import '../styles/naturecargo.css';

type ToastState = {
  message: string;
  icon: string;
  visible: boolean;
};

export type NatureCargoProps = {
  embedded?: boolean;
  onConfirmed?: (selection: PersistedNatureCargoSelection) => void;
};

export default function NatureCargo({ embedded = false, onConfirmed }: NatureCargoProps) {
  const session = getSession();
  const canCustomizeNature = canSelectCargoNature(session?.user);
  const availableNatures: readonly CargoNatureId[] = canCustomizeNature
    ? CARGO_NATURE_ORDER
    : [DEFAULT_CARGO_NATURE];
  const [selectedNature, setSelectedNature] = useState<CargoNatureId | null>(
    canCustomizeNature ? null : DEFAULT_CARGO_NATURE,
  );
  const [toast, setToast] = useState<ToastState>({ message: 'Selección confirmada', icon: '✓', visible: false });
  const toastTimer = useRef<number | null>(null);

  const showToast = (message: string, icon: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ message, icon, visible: true });
    toastTimer.current = window.setTimeout(() => {
      setToast(previous => ({ ...previous, visible: false }));
      toastTimer.current = null;
    }, 2500);
  };

  useEffect(() => {
    if (!canCustomizeNature) {
      const defaultSelection = createDefaultNatureCargoSelection();
      setSelectedNature(defaultSelection.nature);
      try {
        saveNatureCargoSelection(defaultSelection);
      } catch {
        /* almacenamiento no disponible */
      }
      return;
    }

    const stored = loadNatureCargoSelection();
    if (!stored || !CARGO_NATURE_ORDER.includes(stored.nature)) return;
    setSelectedNature(stored.nature);
    showToast(`Selección restaurada: ${CARGO_NATURES[stored.nature].name}`, '💾');
    // La restauración solo debe ejecutarse al montar el componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCustomizeNature]);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  const toggleNature = (nature: CargoNatureId) => {
    if (!canCustomizeNature) return;
    setSelectedNature(current => (current === nature ? null : nature));
  };

  const confirmSelection = () => {
    if (!selectedNature) {
      showToast('Seleccione un tipo de naturaleza de carga', '⚠️');
      return;
    }

    try {
      const saved = saveNatureCargoSelection({
        nature: selectedNature,
        vehicleTypes: getVehicleTypesForNature(selectedNature),
      });
      showToast(`Selección confirmada: ${CARGO_NATURES[saved.nature].name}`, '✓');
      onConfirmed?.(saved);
      window.dispatchEvent(
        new CustomEvent<PersistedNatureCargoSelection>('naturecargo-confirmed', { detail: saved }),
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar la selección', '⚠️');
    }
  };

  const resetSelection = () => {
    if (!canCustomizeNature) return;
    setSelectedNature(null);
    clearNatureCargoSelection();
    showToast('Selección limpiada', '🗑️');
  };

  const selectedDefinition = selectedNature ? CARGO_NATURES[selectedNature] : null;

  return (
    <div className={`naturecargo-page${embedded ? ' embedded' : ''}`}>
      <div className="naturecargo-shell">
        <header className="naturecargo-header">
          <div className="naturecargo-brand">
            <span className="naturecargo-logo" aria-hidden="true">📦</span>
            <div className="naturecargo-brand-copy">
              <h1 className="naturecargo-title">Naturaleza de la Carga</h1>
              <p className="naturecargo-subtitle">Sistema de entregas de última milla</p>
            </div>
          </div>

        </header>

        <p className="naturecargo-intro" hidden>
          Seleccione el tipo de naturaleza de carga. La selección es mutuamente excluyente.
          Se mostrarán los modos de transporte recomendados según su elección.
        </p>

        <div className="naturecargo-layout">
          <section className="naturecargo-main" aria-label="Tipos de naturaleza de carga">
            <div className="naturecargo-cards">
              {availableNatures.map(natureId => {
                const nature = CARGO_NATURES[natureId];
                const isSelected = selectedNature === natureId;
                return (
                  <div
                    key={nature.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    className={`naturecargo-card naturecargo-accent-${nature.accent}${isSelected ? ' is-selected' : ''}`}
                    onClick={() => toggleNature(nature.id)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleNature(nature.id);
                      }
                    }}
                  >
                    <div className="naturecargo-card-top">
                      <span className="naturecargo-card-icon" aria-hidden="true">{nature.icon}</span>
                      <h2 className="naturecargo-card-title">{nature.name}</h2>
                      <span className="naturecargo-check" aria-hidden="true">
                        {isSelected && (
                          <svg viewBox="0 0 20 20" fill="currentColor">
                            <path
                              fillRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                              clipRule="evenodd"
                            />
                          </svg>
                        )}
                      </span>
                    </div>

                    <p className="naturecargo-card-desc">{nature.description}</p>

                    {nature.tags && nature.tags.length > 0 && (
                      <div className="naturecargo-tags">
                        {nature.tags.map(tag => (
                          <span key={tag} className="naturecargo-tag">{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="naturecargo-sidebar">
            <div className="naturecargo-sidebar-card">
              <header className="naturecargo-sidebar-header">
                <span className="naturecargo-pulse" aria-hidden="true" />
                Selección Actual
              </header>

              <div className="naturecargo-sidebar-body">
                {!selectedDefinition ? (
                  <div className="naturecargo-empty">
                    <span className="naturecargo-empty-icon" aria-hidden="true">📋</span>
                    <p>No hay naturaleza seleccionada</p>
                    <small>Haga clic en una tarjeta para seleccionar</small>
                  </div>
                ) : (
                  <div className="naturecargo-selected">
                    <span className="naturecargo-selected-icon" aria-hidden="true">{selectedDefinition.icon}</span>
                    <div className="naturecargo-selected-copy">
                      <strong>{selectedDefinition.name}</strong>
                      <span>{selectedDefinition.description}</span>
                    </div>
                  </div>
                )}
              </div>

              <footer className="naturecargo-sidebar-actions">
                <button type="button" className="naturecargo-confirm" onClick={confirmSelection}>
                  Confirmar Selección
                </button>
                {canCustomizeNature && (
                  <button type="button" className="naturecargo-reset" onClick={resetSelection}>
                    Limpiar Selección
                  </button>
                )}
              </footer>
            </div>
          </aside>
        </div>
      </div>

      <div className={`naturecargo-toast${toast.visible ? ' is-visible' : ''}`} role="status" aria-live="polite">
        <span className="naturecargo-toast-icon" aria-hidden="true">{toast.icon}</span>
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
