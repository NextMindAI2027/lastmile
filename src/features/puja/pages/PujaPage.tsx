import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AuctionBidCard from '../components/AuctionBidCard';
import { AuctionToast, useAuctionToast } from '../components/AuctionToast';
import BidAcceptModal from '../components/BidAcceptModal';
import BidRankingModal from '../components/BidRankingModal';
import VehicleModal from '../components/VehicleModal';
import BidWeighting, { type BidWeightingOffer } from '../../bidweighting/BidWeighting';
import type { CarrierVehicleDetails, PujaBid, PujaPageProps, VehicleLoadState } from '../models/puja.model';
import {
  MOCK_PUJA_BIDS,
  bidFromShipmentBid,
  deliveryPromiseMatchesDesiredDate,
  formatEstimatedDuration,
  formatPackageDateTime,
  parseEstimatedDurationMs,
} from '../utils/puja.utils';
import './puja.css';

const INITIAL_TIMER_SECONDS = 2 * 60 * 60 + 15 * 60;
const pad = (value: number) => String(value).padStart(2, '0');
type BidSortMode = 'price' | 'delivery' | 'ranking';

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

function acceptedDeliveryTime(accepted: unknown): string {
  if (!accepted || typeof accepted !== 'object' || !('tiempo_entrega' in accepted)) return '';
  const value = (accepted as { tiempo_entrega?: unknown }).tiempo_entrega;
  return value === null || value === undefined ? '' : String(value);
}

export default function PujaPage({
  embedded = false,
  shipment,
  onLoadBids,
  onLoadVehicles,
  onAcceptBid,
}: PujaPageProps) {
  const [searchParams] = useSearchParams();
  const isEmbeddedAuction = embedded || searchParams.has('embed');
  const shipmentId = shipment?.shipmentId;

  const onLoadBidsRef = useRef(onLoadBids);
  onLoadBidsRef.current = onLoadBids;
  const onLoadVehiclesRef = useRef(onLoadVehicles);
  onLoadVehiclesRef.current = onLoadVehicles;
  const onAcceptBidRef = useRef(onAcceptBid);
  onAcceptBidRef.current = onAcceptBid;

  const [bids, setBids] = useState<PujaBid[]>(MOCK_PUJA_BIDS);
  const [bidsState, setBidsState] = useState<'demo' | 'loading' | 'ready' | 'empty' | 'error'>('demo');
  const [sortMode, setSortMode] = useState<BidSortMode>('price');
  const [sortAsc, setSortAsc] = useState(true);
  const [timeLeft, setTimeLeft] = useState(INITIAL_TIMER_SECONDS);
  const { toast, showToast } = useAuctionToast();

  const [acceptOpen, setAcceptOpen] = useState(false);
  const [activeBid, setActiveBid] = useState<PujaBid | null>(null);
  const [promiseMismatch, setPromiseMismatch] = useState(false);
  const [promiseAccepted, setPromiseAccepted] = useState(false);
  const [acceptedBidId, setAcceptedBidId] = useState<string | null>(null);
  const acceptRedirectRef = useRef<number | undefined>(undefined);

  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [vehicleBid, setVehicleBid] = useState<PujaBid | null>(null);
  const [vehicleState, setVehicleState] = useState<VehicleLoadState>('idle');
  const [vehicles, setVehicles] = useState<CarrierVehicleDetails[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const vehicleRequestRef = useRef(0);

  const [rankingBid, setRankingBid] = useState<PujaBid | null>(null);
  const [weightingOpen, setWeightingOpen] = useState(false);

  useEffect(() => {
    const demoMode = !isEmbeddedAuction;
    if (!shipmentId) {
      setBids(demoMode ? MOCK_PUJA_BIDS : []);
      setBidsState(demoMode ? 'demo' : 'empty');
      return;
    }
    const loader = onLoadBidsRef.current;
    if (!loader) {
      setBids(demoMode ? MOCK_PUJA_BIDS : []);
      setBidsState(demoMode ? 'demo' : 'empty');
      return;
    }

    let cancelled = false;
    setAcceptedBidId(null);
    setBidsState('loading');
    void loader(shipmentId)
      .then(result => {
        if (cancelled) return;
        if (!Array.isArray(result) || result.length === 0) {
          setBids([]);
          setBidsState('empty');
          return;
        }
        setBids(result.map((bid, index) => bidFromShipmentBid(bid, index)));
        setBidsState('ready');
      })
      .catch(error => {
        if (cancelled) return;
        setBidsState('error');
        showToast(errorMessage(error, 'No se pudieron cargar las pujas'), 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [isEmbeddedAuction, shipmentId, showToast]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeLeft(current => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    document.body.classList.add('auction-page-standalone');
    return () => document.body.classList.remove('auction-page-standalone');
  }, [embedded]);

  useEffect(
    () => () => {
      if (acceptRedirectRef.current !== undefined) window.clearTimeout(acceptRedirectRef.current);
    },
    [],
  );

  useEffect(() => {
    if (embedded) return undefined;
    const previousTitle = document.title;
    const titleCode =
      shipment?.code || (isEmbeddedAuction ? searchParams.get('code') : null) || '—';
    document.title = `Pujas recibidas - Paquete ${titleCode} | Envío Fácil`;
    return () => {
      document.title = previousTitle;
    };
  }, [embedded, isEmbeddedAuction, searchParams, shipment?.code]);

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (vehicleOpen) {
        setVehicleOpen(false);
      } else if (acceptOpen) {
        setAcceptOpen(false);
        setActiveBid(null);
        setPromiseMismatch(false);
        setPromiseAccepted(false);
      }
    };
    window.addEventListener('keydown', onKeydown);
    return () => window.removeEventListener('keydown', onKeydown);
  }, [acceptOpen, vehicleOpen]);

  const code = shipment?.code || searchParams.get('code') || '—';
  const origin = shipment?.origin || '—';
  const destination = shipment?.destination || '—';
  const weight = shipment?.weight ? `${shipment.weight} kg` : '—';
  const declaredValue = shipment?.declaredValue || '—';
  const deliveryDate = shipment?.deliveryAt
    ? formatPackageDateTime(shipment.deliveryAt) ?? '—'
    : '—';

  const { visibleBids, bestBidId } = useMemo(() => {
    if (bidsState !== 'demo' && bidsState !== 'ready') return { visibleBids: [], bestBidId: null };
    if (bids.length === 0) return { visibleBids: [], bestBidId: null };

    const durationOf = (bid: PujaBid) =>
      parseEstimatedDurationMs(bid.deliveryRaw || bid.deliveryLabel) ?? Number.POSITIVE_INFINITY;

    const sorted = [...bids].sort((a, b) => {
      if (sortMode === 'delivery') {
        const diff = durationOf(a) - durationOf(b);
        return sortAsc ? diff : -diff;
      }
      if (sortMode === 'ranking') {
        const diff = (b.rankingAvg ?? 0) - (a.rankingAvg ?? 0);
        return sortAsc ? diff : -diff;
      }
      return sortAsc ? a.price - b.price : b.price - a.price;
    });

    const best = bids.reduce((current, bid) => {
      if (sortMode === 'delivery') {
        return durationOf(bid) < durationOf(current) ? bid : current;
      }
      if (sortMode === 'ranking') {
        return (bid.rankingAvg ?? 0) > (current.rankingAvg ?? 0) ? bid : current;
      }
      return bid.price < current.price ? bid : current;
    }, bids[0]);

    return { visibleBids: sorted, bestBidId: best.id };
  }, [bids, bidsState, sortMode, sortAsc]);

  const weightingOffers = useMemo<BidWeightingOffer[]>(
    () =>
      bids.map(bid => ({
        id: bid.id,
        name: bid.name,
        price: bid.price,
        deliveryHours:
          (parseEstimatedDurationMs(bid.deliveryRaw || bid.deliveryLabel) ?? 0) / 3_600_000,
        ranking: bid.rankingAvg ?? 0,
      })),
    [bids],
  );

  const timerUrgent = timeLeft <= 600;
  const timerText =
    timeLeft <= 0
      ? 'Tiempo agotado'
      : Math.floor(timeLeft / 3600) > 0
        ? `${Math.floor(timeLeft / 3600)}h ${pad(Math.floor((timeLeft % 3600) / 60))}min`
        : `${Math.floor((timeLeft % 3600) / 60)}min ${pad(timeLeft % 60)}s`;

  const handleSort = (mode: BidSortMode) => {
    const nextAsc = sortMode === mode ? !sortAsc : true;
    setSortMode(mode);
    setSortAsc(nextAsc);
    const direction = mode === 'ranking' ? (nextAsc ? 'mejor' : 'peor') : nextAsc ? 'menor' : 'mayor';
    const label = mode === 'delivery' ? 'tiempo de entrega' : mode === 'ranking' ? 'ranking' : 'precio';
    showToast(`Ordenado por ${direction} ${label}`, 'info');
  };

  const openAcceptModal = (bid: PujaBid) => {
    const mismatch = Boolean(
      embedded &&
        shipment?.deliveryAt &&
        !deliveryPromiseMatchesDesiredDate(bid.deliveryRaw || bid.deliveryLabel, shipment.deliveryAt),
    );
    setActiveBid(bid);
    setPromiseMismatch(mismatch);
    setPromiseAccepted(false);
    setAcceptOpen(true);
  };

  const closeAcceptModal = () => {
    setAcceptOpen(false);
    setActiveBid(null);
    setPromiseMismatch(false);
    setPromiseAccepted(false);
  };

  const handleConfirmAccept = async () => {
    if (!activeBid) return;
    if (promiseMismatch && !promiseAccepted) return;
    const bid = activeBid;
    closeAcceptModal();

    const accept = onAcceptBidRef.current;
    if (!bid.id || !accept) {
      showToast('No se pudo aceptar la puja', 'error');
      return;
    }

    try {
      const accepted = await accept(bid.id);
      const estimated = formatEstimatedDuration(
        acceptedDeliveryTime(accepted) || bid.deliveryRaw || bid.deliveryLabel,
      );
      setAcceptedBidId(bid.id);
      showToast(
        `¡Puja aceptada! Entrega estimada: ${estimated}. El envío quedó pendiente de recogida.`,
        'success',
      );
      acceptRedirectRef.current = window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('refresh-sender-shipments', { bubbles: true }));
        window.dispatchEvent(new CustomEvent('close-shipment-bids', { bubbles: true }));
      }, 1500);
    } catch (error) {
      showToast(errorMessage(error, 'No se pudo aceptar la puja'), 'error');
    }
  };

  const openVehicleModal = (bid: PujaBid) => {
    setVehicleBid(bid);
    setVehicles([]);
    setSelectedVehicleId(null);
    setVehicleOpen(true);

    const loader = onLoadVehiclesRef.current;
    if (!bid.id || !loader) {
      setVehicleState('error');
      return;
    }

    const requestId = vehicleRequestRef.current + 1;
    vehicleRequestRef.current = requestId;
    setVehicleState('loading');
    void loader(bid.id)
      .then(result => {
        if (vehicleRequestRef.current !== requestId) return;
        if (!Array.isArray(result) || result.length === 0) {
          setVehicles([]);
          setVehicleState('empty');
          return;
        }
        setVehicles(result);
        setVehicleState('ready');
      })
      .catch(error => {
        if (vehicleRequestRef.current !== requestId) return;
        setVehicleState('error');
        showToast(errorMessage(error, 'No se pudieron cargar los vehículos'), 'error');
      });
  };

  const closeVehicleModal = () => {
    vehicleRequestRef.current += 1;
    setVehicleOpen(false);
  };

  const openRankingModal = (bid: PujaBid) => {
    setRankingBid(bid);
  };

  const closeRankingModal = () => {
    setRankingBid(null);
  };

  const handleBack = () => {
    if (isEmbeddedAuction) window.dispatchEvent(new CustomEvent('close-shipment-bids'));
    else window.history.back();
  };

  const bidCount = bidsState === 'empty' ? 0 : bids.length;
  const preferredBidId = useMemo(() => {
    if (bidsState !== 'ready' && bidsState !== 'demo') return null;
    if (bids.length !== 1) return null;
    const preferredCarrierId = shipment?.preferredCarrierId;
    if (!preferredCarrierId) return null;
    return bids[0].carrierId && bids[0].carrierId === preferredCarrierId ? bids[0].id : null;
  }, [bids, bidsState, shipment?.preferredCarrierId]);

  return (
    <div className={`legacy-page auction-page${embedded ? ' embedded' : ''}`}>
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <AuctionToast toast={toast} />

      <BidAcceptModal
        open={acceptOpen}
        bid={activeBid}
        promiseMismatch={promiseMismatch}
        promiseAccepted={promiseAccepted}
        onAcceptPromise={() => setPromiseAccepted(true)}
        onConfirm={() => void handleConfirmAccept()}
        onCancel={closeAcceptModal}
      />

      <VehicleModal
        open={vehicleOpen}
        transporterName={vehicleBid?.name ?? ''}
        state={vehicleState}
        vehicles={vehicles}
        selectedId={selectedVehicleId}
        onSelect={setSelectedVehicleId}
        onClose={closeVehicleModal}
      />

      <BidRankingModal open={rankingBid !== null} bid={rankingBid} onClose={closeRankingModal} />

      <BidWeighting
        open={weightingOpen}
        offers={weightingOffers}
        onClose={() => setWeightingOpen(false)}
      />

      <header className="header">
        <div className="header-content">
          <button className="back-btn" id="backBtn" type="button" onClick={handleBack}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">PUJAS RECIBIDAS - PAQUETE {code}</h1>
          <span className="header-badge">🟡 EN PUJA</span>
        </div>
      </header>

      <main className="main-container">
        <div className="glass-card package-card">
          <button
            className="auction-close-btn"
            id="closePujasBtn"
            type="button"
            aria-label="Cerrar pujas"
            title="Cerrar pujas"
            onClick={handleBack}
          >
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

          <div className="package-header">
            <div className="package-title">
              <span className="icon">📦</span>
              <span>
                PAQUETE <span className="package-id">{code}</span>
                <span className="package-description" title={shipment?.description || 'Sin descripción'}>
                  {' · '}
                  {shipment?.description || 'Sin descripción'}
                </span>
              </span>
            </div>
          </div>

          <div className="route-badge route-badge-stack">
            <div className="route-leg">
              <span className="route-leg-label">Remitente</span>
              <span className="city">{origin}</span>
              <span className="route-leg-contact">
                <span className="route-contact-name">{shipment?.senderName || '—'}</span>
                <span className="route-contact-email">{shipment?.senderEmail || '—'}</span>
              </span>
            </div>
            <div className="route-leg">
              <span className="route-leg-label">Destinatario</span>
              <span className="city">{destination}</span>
              <span className="route-leg-contact">
                <span className="route-contact-name">{shipment?.recipientName || '—'}</span>
                <span className="route-contact-email">{shipment?.recipientEmail || '—'}</span>
              </span>
            </div>
          </div>

          <div className="package-meta">
            <div className="meta-item">
              <span className="meta-icon">⚖️</span>
              <span className="meta-label">Peso</span>
              <span className="meta-value">{weight}</span>
            </div>
            <div className="meta-item">
              <span className="meta-icon">💎</span>
              <span className="meta-label">Valor</span>
              <span className="meta-value">{declaredValue}</span>
            </div>
            <div className="meta-item">
              <span className="meta-icon">📏</span>
              <span className="meta-label">Dimensiones</span>
              <span className="meta-value">—</span>
            </div>
            <div className="meta-item">
              <span className="meta-icon">📅</span>
              <span className="meta-label">Entrega deseada</span>
              <span className="meta-value">{deliveryDate}</span>
            </div>
          </div>

          <div className="package-status">
            <div className="status-indicator">
              <span className="status-dot" />
              <span>EN PUJA — Esperando ofertas</span>
            </div>
            <div className={`timer-badge${timerUrgent ? ' urgent' : ''}`} id="timerBadge">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span id="timerText">{timerText}</span>
            </div>
          </div>
        </div>

        <div className="glass-card bids-card">
          <div className="bids-header">
            <div className="bids-title">
              <span>💰</span>
              <span>PUJAS</span>
              <span className="bids-count" id="bidsCount">
                {bidCount}
              </span>
              <button
                className="bids-preferences-btn"
                type="button"
                onClick={() => setWeightingOpen(true)}
              >
                Preferencias
              </button>
            </div>
            <div className="bids-sort-actions">
              <button
                className={`sort-btn${sortMode === 'price' ? ' active' : ''}`}
                id="sortBtn"
                type="button"
                aria-pressed={sortMode === 'price'}
                onClick={() => handleSort('price')}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <polyline points="19 12 12 19 5 12" />
                </svg>
                <span id="sortLabel">
                  {sortMode === 'price' ? (sortAsc ? 'Menor precio' : 'Mayor precio') : 'Precio'}
                </span>
              </button>
              <button
                className={`sort-btn${sortMode === 'delivery' ? ' active' : ''}`}
                id="sortDeliveryBtn"
                type="button"
                aria-pressed={sortMode === 'delivery'}
                onClick={() => handleSort('delivery')}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>
                  {sortMode === 'delivery' ? (sortAsc ? 'Menor tiempo' : 'Mayor tiempo') : 'Tiempo'}
                </span>
              </button>
              <button
                className={`sort-btn${sortMode === 'ranking' ? ' active' : ''}`}
                id="sortRankingBtn"
                type="button"
                aria-pressed={sortMode === 'ranking'}
                onClick={() => handleSort('ranking')}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <span>
                  {sortMode === 'ranking' ? (sortAsc ? 'Mejor ranking' : 'Peor ranking') : 'Ranking'}
                </span>
              </button>
            </div>
          </div>

          <div className="bids-list" id="bidsList">
            {bidsState === 'loading' && <p className="packages-empty-mobile">Cargando pujas...</p>}
            {bidsState === 'empty' && <p className="packages-empty-mobile">Aún no hay pujas para este envío.</p>}
            {bidsState === 'error' && <p className="packages-empty-mobile">No se pudieron cargar las pujas.</p>}
            {visibleBids.map(bid => (
              <AuctionBidCard
                key={bid.id}
                bid={bid}
                best={bid.id === bestBidId}
                preferred={bid.id === preferredBidId}
                accepted={acceptedBidId === bid.id}
                acceptDisabled={acceptedBidId !== null}
                onAccept={openAcceptModal}
                onOpenVehicles={openVehicleModal}
                onOpenRanking={openRankingModal}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
