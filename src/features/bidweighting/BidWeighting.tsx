import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import './bidweighting.css';

export type BidWeightingOffer = {
  id: string;
  name: string;
  price: number;
  deliveryHours: number;
  ranking: number;
};

type BidWeightingProps = {
  open: boolean;
  offers: BidWeightingOffer[];
  onClose: () => void;
};

type CriterionKey = 'price' | 'delivery' | 'ranking';
type CriterionType = 'lower_better' | 'higher_better';

type Criterion = {
  key: CriterionKey;
  name: string;
  unit: string;
  icon: string;
  type: CriterionType;
  defaultWeight: number;
};

type CriterionScores = Record<CriterionKey, number>;

type BidWeightingResult = {
  offer: BidWeightingOffer;
  scores: CriterionScores;
  total: number;
};

const CRITERIA: Criterion[] = [
  {
    key: 'price',
    name: 'Precio del Flete',
    unit: '$',
    icon: '💰',
    type: 'lower_better',
    defaultWeight: 55,
  },
  {
    key: 'delivery',
    name: 'Tiempo de Entrega',
    unit: 'horas',
    icon: '⏱️',
    type: 'lower_better',
    defaultWeight: 30,
  },
  {
    key: 'ranking',
    name: 'Ranking del Transportador',
    unit: 'pts',
    icon: '⭐',
    type: 'higher_better',
    defaultWeight: 15,
  },
];

const INITIAL_WEIGHTS: Record<CriterionKey, string> = {
  price: '55',
  delivery: '30',
  ranking: '15',
};

function offerValue(offer: BidWeightingOffer, key: CriterionKey): number {
  if (key === 'price') return offer.price;
  if (key === 'delivery') return offer.deliveryHours;
  return offer.ranking;
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `$ ${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value)}`;
}

function formatHours(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  const rounded = Math.round(value * 10) / 10;
  return `${rounded.toLocaleString('es-CO')} ${rounded === 1 ? 'hora' : 'horas'}`;
}

export default function BidWeighting({ open, offers, onClose }: BidWeightingProps) {
  const [weights, setWeights] = useState<Record<CriterionKey, string>>(INITIAL_WEIGHTS);
  const [results, setResults] = useState<BidWeightingResult[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const resultsRef = useRef<HTMLDivElement>(null);

  const weightValue = (key: CriterionKey) => {
    const parsed = Number.parseFloat(weights[key]);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const rankingAvailable =
    offers.length > 0 &&
    offers.every(offer => Number.isFinite(offer.ranking) && offer.ranking > 0);

  const activeCriteria = useMemo(
    () => (rankingAvailable ? CRITERIA : CRITERIA.filter(criterion => criterion.key !== 'ranking')),
    [rankingAvailable],
  );

  const activeWeightTotal = activeCriteria.reduce(
    (sum, criterion) => sum + weightValue(criterion.key),
    0,
  );

  const effectiveWeight = (key: CriterionKey) => {
    if (activeWeightTotal <= 0) return 0;
    return (weightValue(key) / activeWeightTotal) * 100;
  };

  const totalWeight = useMemo(
    () => CRITERIA.reduce((sum, criterion) => sum + weightValue(criterion.key), 0),
    [weights],
  );
  const weightIsValid = Math.abs(totalWeight - 100) < 0.01;

  useEffect(() => {
    if (!results || !resultsRef.current) return;
    resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [results]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  const updateWeight = (key: CriterionKey, rawValue: string) => {
    setWeights(previous => ({
      ...previous,
      [key]: rawValue,
    }));
    setResults(null);
    setError('');
    setNotice('');
  };

  const calculate = () => {
    setError('');
    setNotice('');
    if (offers.length === 0) {
      setError('No hay ofertas de transportadores para ponderar.');
      setResults(null);
      return;
    }
    if (!weightIsValid) {
      setError(`La suma de los pesos debe ser 100%. Actualmente es ${totalWeight.toFixed(1)}%.`);
      setResults(null);
      return;
    }
    if (activeWeightTotal <= 0) {
      setError('Los criterios de Precio del flete y Tiempo de Entrega deben tener un peso mayor a 0.');
      setResults(null);
      return;
    }
    for (const offer of offers) {
      for (const criterion of activeCriteria) {
        const value = offerValue(offer, criterion.key);
        if (!Number.isFinite(value) || value <= 0) {
          setError(
            `Falta "${criterion.name}" para "${offer.name}" (debe ser mayor a 0).`,
          );
          setResults(null);
          return;
        }
      }
    }

    if (!rankingAvailable) {
      setNotice(
        'El criterio del ranking no puede ser tenido en cuenta, se calculará la ponderación con los criterios de Precio del flete y Tiempo de Entrega.',
      );
    }

    const nextResults = offers
      .map(offer => {
        const scores = { price: 0, delivery: 0, ranking: 0 } as CriterionScores;
        let total = 0;
        for (const criterion of activeCriteria) {
          const allValues = offers.map(item => offerValue(item, criterion.key));
          const bestValue =
            criterion.type === 'lower_better' ? Math.min(...allValues) : Math.max(...allValues);
          const value = offerValue(offer, criterion.key);
          const weight = effectiveWeight(criterion.key);
          const score =
            bestValue > 0
              ? weight *
                (criterion.type === 'lower_better' ? bestValue / value : value / bestValue)
              : 0;
          scores[criterion.key] = score;
          total += score;
        }
        return { offer, scores, total };
      })
      .sort((a, b) => b.total - a.total);

    setResults(nextResults);
  };

  return createPortal(
    <div
      className={`bid-weighting-overlay${open ? ' active' : ''}`}
      onClick={handleBackdrop}
    >
      <div
        className="bid-weighting-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bidWeightingTitle"
      >
        <header className="bw-header">
          <div className="bw-heading">
            <span className="bw-eyebrow">Ponderación de subasta</span>
            <h3 id="bidWeightingTitle">Preferencias de evaluación</h3>
            <p>Puntúa y compara las ofertas de los transportadores según tus prioridades.</p>
          </div>
          <button className="bw-close" type="button" aria-label="Cerrar" onClick={onClose}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="bw-body">
          <section className="bw-card">
            <h4>
              <span className="bw-section-icon">🚚</span>
              Ofertas de transportadores
            </h4>
            {offers.length === 0 ? (
              <p className="bw-empty">No hay ofertas de transportadores para este envío.</p>
            ) : (
              <div className="bw-offers-list">
                <div className="bw-offers-head" aria-hidden="true">
                  <span>Transportador</span>
                  <span>Precio</span>
                  <span>Tiempo</span>
                  <span>Ranking</span>
                </div>
                {offers.map(offer => (
                  <div className="bw-offers-row" key={offer.id}>
                    <span className="bw-offer-name">{offer.name}</span>
                    <span className="bw-offer-price" data-label="Precio">
                      {formatPrice(offer.price)}
                    </span>
                    <span data-label="Tiempo">{formatHours(offer.deliveryHours)}</span>
                    <span data-label="Ranking">
                      {offer.ranking > 0 ? offer.ranking.toFixed(1) : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bw-card">
            <h4>
              <span className="bw-section-icon">⚖️</span>
              Criterios de evaluación
            </h4>
            <div className="bw-criteria-list">
              {CRITERIA.map(criterion => (
                <div className="bw-criteria-item" key={criterion.key}>
                  <span className="bw-criteria-name">
                    <span className="bw-criteria-icon">{criterion.icon}</span>
                    <span>
                      {criterion.name}{' '}
                      <small>
                        ({criterion.unit})
                      </small>
                    </span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={weights[criterion.key]}
                    aria-label={`Peso de ${criterion.name}`}
                    onChange={event => updateWeight(criterion.key, event.target.value)}
                  />
                  <span className={`bw-criteria-type ${criterion.type}`}>
                    {criterion.type === 'lower_better' ? 'Menor es mejor' : 'Mayor es mejor'}
                  </span>
                </div>
              ))}
            </div>

            <div className="bw-weight-summary">
              <span>Suma de pesos:</span>
              <strong className={weightIsValid ? 'valid' : 'invalid'}>
                {totalWeight.toFixed(1)}%
              </strong>
            </div>

            <button className="bw-calculate-btn" id="btnCalculate" type="button" onClick={calculate}>
              Calcular Puntuación y Ganador
            </button>

            {notice && (
              <p className="bw-warning" role="status">
                {notice}
              </p>
            )}

            {error && (
              <p className="bw-error" role="alert">
                {error}
              </p>
            )}

            {results && (
              <div className="bw-results" id="resultsSection" ref={resultsRef}>
                <div className="bw-winner-banner">
                  <span className="bw-trophy">🏆</span>
                  <div className="bw-winner-info">
                    <h5>Ganador: {results[0].offer.name}</h5>
                    <p>
                      Puntuación total: <strong>{results[0].total.toFixed(2)}</strong> puntos —
                      mejor evaluación ponderada combinada.
                    </p>
                  </div>
                </div>

                <div className="bw-results-list">
                  <div className={`bw-results-head bw-cols-${activeCriteria.length}`}>
                    <span>Transportador</span>
                    {activeCriteria.map(criterion => (
                      <span key={criterion.key}>
                        {criterion.icon} {criterion.name}
                        <small>({effectiveWeight(criterion.key).toFixed(1)}%)</small>
                      </span>
                    ))}
                    <span>Total</span>
                  </div>
                  {results.map((result, index) => (
                    <div
                      className={`bw-result-row bw-cols-${activeCriteria.length}${index === 0 ? ' winner' : ''}`}
                      key={result.offer.id}
                    >
                      <span className="bw-result-name">
                        <strong>{result.offer.name}</strong>
                        {index === 0 && <span className="bw-winner-badge">🏆 Ganador</span>}
                      </span>
                      {activeCriteria.map(criterion => (
                        <span
                          className="bw-score"
                          data-label={criterion.name}
                          key={criterion.key}
                        >
                          {result.scores[criterion.key].toFixed(2)}
                        </span>
                      ))}
                      <span className="bw-total" data-label="Total">
                        {result.total.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bw-formula">
              <strong>Fórmula aplicada:</strong>
              <p>
                • Para <strong>Precio del Flete</strong> y <strong>Tiempo de Entrega</strong> (menor
                es mejor): <code>Puntos = Peso × (Mejor oferta / Oferta evaluada)</code>
              </p>
              {rankingAvailable && (
                <p>
                  • Para <strong>Ranking del Transportador</strong> (mayor es mejor):{' '}
                  <code>Puntos = Peso × (Oferta evaluada / Mejor oferta)</code>
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
