import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  rateShipment,
  type AuthSession,
  type ReceiptActor,
  type ShipmentRatingResult,
} from '../../../services/auth';
import '../../confirmacionexitosa/pages/confirmacion-exitosa.css';

type Props = {
  session: AuthSession;
  shipmentId: string;
  code: string;
  actor: ReceiptActor | null;
  dismissible?: boolean;
  onClose: () => void;
  onRated: (result: ShipmentRatingResult) => void;
};

type Criterion = 'punctuality' | 'package_condition' | 'communication';

const CRITERIA: Array<{ key: Criterion; label: string; hint: string }> = [
  { key: 'punctuality', label: 'Puntualidad', hint: '¿Cumplió con el tiempo acordado?' },
  { key: 'package_condition', label: 'Estado del paquete', hint: '¿Llegó en buenas condiciones?' },
  { key: 'communication', label: 'Comunicación', hint: '¿Mantuvo informado del trayecto?' },
];

const ROLE_LABELS: Record<ReceiptActor['role'], string> = {
  remitente: 'Remitente',
  transportista: 'Transportista',
  receptor: 'Receptor',
};

const EMPTY_VALUES: Record<Criterion, number> = {
  punctuality: 0,
  package_condition: 0,
  communication: 0,
};

export default function ActorRatingModal({ session, shipmentId, code, actor, dismissible = true, onClose, onRated }: Props) {
  const [values, setValues] = useState<Record<Criterion, number>>(EMPTY_VALUES);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShipmentRatingResult | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!actor) return;
    setValues(EMPTY_VALUES);
    setComment('');
    setError('');
    setResult(null);
    setSending(false);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (closeRef.current ?? modalRef.current)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [actor, dismissible]);

  if (!actor) return null;

  const complete = Object.values(values).every(value => value > 0);

  const submit = async () => {
    if (!complete || sending) return;
    setSending(true);
    setError('');
    try {
      const rating = await rateShipment(
        session,
        shipmentId,
        {
          punctuality: values.punctuality,
          package_condition: values.package_condition,
          communication: values.communication,
          comment: comment.trim(),
        },
        actor.id,
      );
      setResult(rating);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible enviar la calificación.');
    } finally {
      setSending(false);
    }
  };

  const closeSuccess = () => {
    if (result) onRated(result);
    onClose();
  };

  return createPortal(
    <div
      className="actor-rating-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (!dismissible && !result) return;
        closeSuccess();
      }}
    >
      <div ref={modalRef} className="actor-rating-modal" role="dialog" aria-modal="true" aria-labelledby="actor-rating-title" tabIndex={-1}>
        <div className="actor-rating-header">
          <div className="actor-rating-heading">
            <span className="actor-rating-icon" aria-hidden="true">★</span>
            <div>
              <h2 id="actor-rating-title">Calificar {ROLE_LABELS[actor.role].toLowerCase()}</h2>
              <p>{actor.name} · Paquete #{code}</p>
            </div>
          </div>
          {(dismissible || result) && (
            <button ref={closeRef} type="button" className="actor-rating-close" onClick={closeSuccess} aria-label="Cerrar calificación">
              ×
            </button>
          )}
        </div>

        {result ? (
          <div className="actor-rating-success">
            <span aria-hidden="true">✓</span>
            <h3>¡Calificación enviada!</h3>
            <p>
              {actor.name} tiene ahora {result.rating_avg.toFixed(1)} / 5.0 con {result.rating_count}{' '}
              {result.rating_count === 1 ? 'calificación' : 'calificaciones'}.
            </p>
            <button type="button" className="actor-rating-submit" onClick={closeSuccess}>Cerrar</button>
          </div>
        ) : (
          <>
            <div className="actor-rating-body">
              {!dismissible && (
                <p className="actor-rating-requirement" role="note">
                  Este paso es obligatorio para completar la confirmación de recepción.
                </p>
              )}
              {CRITERIA.map(criterion => (
                <div className="actor-rating-criterion" key={criterion.key}>
                  <div className="actor-rating-copy">
                    <strong>{criterion.label}</strong>
                    <span>{criterion.hint}</span>
                  </div>
                  <div className="actor-rating-stars" role="group" aria-label={criterion.label}>
                    {[1, 2, 3, 4, 5].map(value => (
                      <button
                        key={value}
                        type="button"
                        className={`actor-rating-star${value <= values[criterion.key] ? ' active' : ''}`}
                        aria-label={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                        aria-pressed={value <= values[criterion.key]}
                        onClick={() => setValues(current => ({ ...current, [criterion.key]: value }))}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <label className="actor-rating-comment-label" htmlFor="actor-rating-comment">Comentario (opcional)</label>
              <textarea
                id="actor-rating-comment"
                className="actor-rating-comment"
                rows={3}
                maxLength={1000}
                value={comment}
                onChange={event => setComment(event.target.value)}
                placeholder={`Cuéntanos cómo fue tu experiencia con ${actor.name}…`}
              />
              {error && <p className="actor-rating-error" role="alert">{error}</p>}
            </div>
            <div className="actor-rating-footer">
              {dismissible && (
                <button type="button" className="actor-rating-cancel" onClick={onClose}>Cancelar</button>
              )}
              <button type="button" className="actor-rating-submit" disabled={!complete || sending} onClick={() => void submit()}>
                {sending ? 'Enviando…' : 'Enviar calificación'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
