type Preview = {
  id: string;
  type: string;
  severity: string;
  shipment: string;
  recipient: string;
  location: string;
};

type Props = {
  open: boolean;
  editing: boolean;
  preview: Preview;
  emailRecipients: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export default function IncidentAlertModal({
  open,
  editing,
  preview,
  emailRecipients,
  submitting,
  onClose,
  onConfirm,
}: Props) {
  return (
    <div
      className={`modal-overlay${open ? ' active' : ''}`}
      id="alertModal"
      aria-hidden={!open}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="alertModalTitleText">
        <div className="modal-header">
          <div className="modal-title" style={{ color: '#fbbf24' }}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span id="alertModalTitleText">
              {editing ? 'Confirmar Actualización de Incidente' : 'Confirmar Generación de Alerta'}
            </span>
          </div>
          <button
            type="button"
            className="modal-close"
            data-close-modal="alertModal"
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="modal-body">
          <p
            id="alertModalDescription"
            style={{
              fontSize: '0.9rem',
              color: 'var(--text-muted)',
              lineHeight: 1.5,
              marginBottom: 16,
            }}
          >
            {editing
              ? 'Se actualizarán la descripción y las acciones tomadas del incidente.'
              : 'Se enviará un correo al remitente y al destinatario del envío, se registrará el incidente y se publicará un mensaje en el chat del envío.'}
          </p>

          <div className="alert-preview">
            <div className="alert-preview-title">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
              Resumen de la Alerta
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">ID Incidente</span>
              <span className="alert-preview-value" id="alertIncidentId">
                {preview.id}
              </span>
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">Tipo</span>
              <span className="alert-preview-value" id="alertType">
                {preview.type || '-'}
              </span>
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">Severidad</span>
              <span className="alert-preview-value" id="alertSeverity">
                {preview.severity || '-'}
              </span>
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">Envío Afectado</span>
              <span className="alert-preview-value" id="alertShipment">
                {preview.shipment}
              </span>
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">Destinatario</span>
              <span className="alert-preview-value" id="alertRecipient">
                {preview.recipient}
              </span>
            </div>
            <div className="alert-preview-item">
              <span className="alert-preview-label">Ubicación GPS</span>
              <span className="alert-preview-value" id="alertLocation">
                {preview.location}
              </span>
            </div>
          </div>

          {editing ? null : (
            <div
              id="alertEmailNotice"
              style={{
                padding: 12,
                background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: 10,
                fontSize: '0.82rem',
                color: 'var(--primary-light)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ width: 16, height: 16, flexShrink: 0, marginTop: 2 }}
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <div>
                <strong>Destinatarios del email:</strong>
                <br />
                <span id="alertEmailRecipients">{emailRecipients}</span>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="modal-btn modal-btn-cancel"
            data-close-modal="alertModal"
            onClick={onClose}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>Cancelar</span>
          </button>
          <button
            type="button"
            className={`modal-btn modal-btn-warning${submitting ? ' loading' : ''}`}
            id="confirmAlertBtn"
            disabled={submitting}
            onClick={onConfirm}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 2L11 13" />
              <path d="M22 2l-7 20-4-9-9-4 20-7z" />
            </svg>
            <span id="confirmAlertBtnLabel">{editing ? 'Guardar Cambios' : 'Enviar Alerta'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
