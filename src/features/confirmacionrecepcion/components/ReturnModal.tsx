import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

type ReturnModalProps = {
  packageLabel: string;
  uncheckedLabels: string[];
  isGroup: boolean;
  onCancel: () => void;
  onConfirm: (comment: string) => Promise<void>;
};

export default function ReturnModal({
  packageLabel,
  uncheckedLabels,
  isGroup,
  onCancel,
  onConfirm,
}: ReturnModalProps) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const commentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    commentRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isSubmitting, onCancel]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = comment.trim();
    if (!normalized) {
      setError('Escribe el motivo de la devolución.');
      commentRef.current?.focus();
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onConfirm(normalized);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No fue posible registrar la devolución.');
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      id="returnModal"
      className="reception-modal-overlay active"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <div
        className="reception-modal reception-return-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reception-return-title"
        aria-describedby="reception-return-description"
      >
        <div className="reception-modal-icon is-reject" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </div>
        <h3 id="reception-return-title">Registrar devolución</h3>
        <p id="reception-return-description">
          {isGroup
            ? `Vas a rechazar ${packageLabel}. La devolución quedará registrada y el remitente será notificado.`
            : `Vas a rechazar el paquete ${packageLabel}. La devolución quedará registrada y el remitente será notificado.`}
        </p>

        <form className="reception-return-form" onSubmit={submit} noValidate>
          <section className="reception-return-checks" aria-labelledby="reception-return-checks-title">
            <h4 id="reception-return-checks-title">Puntos de verificación no marcados</h4>
            {uncheckedLabels.length ? (
              <ul>
                {uncheckedLabels.map(label => (
                  <li key={label}>
                    <span aria-hidden="true">×</span>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="reception-return-empty">Todos los puntos de verificación están marcados.</p>
            )}
          </section>

          <div className="reception-field reception-return-field">
            <label className="reception-label" htmlFor="returnComment">
              <span aria-hidden="true">✍️</span>
              <span>Comentario de la devolución</span>
              <span className="reception-required">Obligatorio</span>
            </label>
            <textarea
              ref={commentRef}
              id="returnComment"
              className="reception-textarea"
              value={comment}
              onChange={event => setComment(event.target.value.slice(0, 1000))}
              placeholder="Explica por qué rechazas el paquete..."
              maxLength={1000}
              disabled={isSubmitting}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'returnCommentError' : undefined}
            />
            <div className="reception-counter"><span>{comment.length}</span>/1000</div>
          </div>

          {error && (
            <p className="reception-return-error" id="returnCommentError" role="alert">
              {error}
            </p>
          )}

          <p className="reception-return-warning" role="alert">
            ¿Estás seguro que deseas rechazar {isGroup ? 'estos paquetes' : 'este paquete'}? Esta acción quedará registrada.
          </p>

          <div className="reception-return-actions">
            <button
              type="button"
              className="reception-return-button is-cancel"
              id="returnCancelBtn"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="reception-return-button is-confirm"
              id="returnConfirmBtn"
              disabled={isSubmitting}
            >
              {isSubmitting ? <span className="reception-spinner" aria-hidden="true" /> : null}
              <span>{isSubmitting ? 'Registrando…' : 'Aceptar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
