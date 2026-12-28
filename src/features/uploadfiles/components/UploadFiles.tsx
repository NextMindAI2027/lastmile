import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type { ShipmentAttachmentUpload } from '../../../services/auth';
import {
  MAX_DOCUMENTS_PER_SHIPMENT,
  MAX_UPLOAD_FILE_BYTES,
  UPLOAD_DOCUMENT_TYPES,
  UPLOAD_FILE_EXTENSIONS,
  formatUploadDate,
  generateAssignedName,
  getUploadDocumentType,
  toShipmentAttachmentUpload,
  type UploadDocumentDraft,
  type UploadDocumentTypeId,
} from '../models/uploadfiles.model';
import './upload-files.css';

export type UploadFilesHandle = {
  getAttachments: () => ShipmentAttachmentUpload[];
  getDocuments: () => UploadDocumentDraft[];
};

type UploadFilesProps = {
  shipmentCode?: string;
  onDocumentsChange?: (documents: UploadDocumentDraft[]) => void;
  initialAttachments?: ShipmentAttachmentUpload[];
  floatingLabels?: boolean;
};

type ToastState = {
  message: string;
  type: 'success' | 'error' | 'info';
};

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createDraftId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function attachmentToDraft(attachment: ShipmentAttachmentUpload, index: number): UploadDocumentDraft {
  const type = UPLOAD_DOCUMENT_TYPES.find(item => item.kind === attachment.kind)
    ?? UPLOAD_DOCUMENT_TYPES[UPLOAD_DOCUMENT_TYPES.length - 1];
  return {
    id: `initial-${index}-${createDraftId()}`,
    typeId: type.id,
    typeCode: type.code,
    typeName: type.name,
    className: type.className,
    kind: attachment.kind,
    documentNumber: attachment.document_number || '',
    physicalDocument: Boolean(attachment.physical_document),
    file: attachment.file,
    assignedName: attachment.file?.name || `${type.code}-${index + 1}`,
    uploadedAt: formatUploadDate(),
  };
}

const UploadFiles = forwardRef<UploadFilesHandle, UploadFilesProps>(function UploadFiles(
  { shipmentCode, onDocumentsChange, initialAttachments, floatingLabels = false },
  ref,
) {
  const [docType, setDocType] = useState<UploadDocumentTypeId | ''>('');
  const [docNumber, setDocNumber] = useState('');
  const [physicalDocument, setPhysicalDocument] = useState(false);
  const [documents, setDocuments] = useState<UploadDocumentDraft[]>(() => (
    (initialAttachments ?? [])
      .slice(0, MAX_DOCUMENTS_PER_SHIPMENT)
      .map(attachmentToDraft)
  ));
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const namingWrapperRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const docTypeFieldId = useId();
  const docNumberFieldId = useId();
  const validationHintId = useId();

  const selectedType = getUploadDocumentType(docType);
  const trimmedNumber = docNumber.trim();
  const isFormValid = Boolean(selectedType) && trimmedNumber.length >= 3;
  const limitReached = documents.length >= MAX_DOCUMENTS_PER_SHIPMENT;
  const displayShipmentCode = shipmentCode || 'ENV-PENDIENTE';
  const deleteTarget = deleteTargetId ? documents.find(document => document.id === deleteTargetId) ?? null : null;

  const showToast = useCallback((message: string, type: ToastState['type'] = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    onDocumentsChange?.(documents);
  }, [documents, onDocumentsChange]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!namingWrapperRef.current?.contains(event.target as Node)) setTooltipOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  useEffect(() => {
    if (!deleteTarget && !limitOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (deleteTargetId) setDeleteTargetId(null);
      if (limitOpen) setLimitOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteTarget, deleteTargetId, limitOpen]);

  useImperativeHandle(
    ref,
    () => ({
      getAttachments: () => documents.map(toShipmentAttachmentUpload),
      getDocuments: () => documents,
    }),
    [documents],
  );

  const validationMessage = !docType
    ? 'Seleccione un tipo de documento para habilitar el botón.'
    : !trimmedNumber
      ? 'Ingrese el número de documento para habilitar el botón.'
      : trimmedNumber.length < 3
        ? `El número de documento debe tener al menos 3 caracteres (actual: ${trimmedNumber.length}).`
        : '';
  const showValidationHint = !isFormValid && Boolean(docType || trimmedNumber);
  const previewVisible = Boolean(selectedType) && (trimmedNumber.length > 0 || selectedType?.id === 4);
  const previewAssignedName = previewVisible && selectedType
    ? generateAssignedName(displayShipmentCode, selectedType.code, trimmedNumber, 'archivo.pdf')
    : '';

  const openFilePicker = () => {
    if (limitReached) {
      setLimitOpen(true);
      return;
    }
    if (!isFormValid) {
      showToast('Complete los campos requeridos', 'error');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedType) return;

    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      showToast('El archivo excede el tamaño máximo (10 MB)', 'error');
      return;
    }

    const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
    if (!UPLOAD_FILE_EXTENSIONS.includes(extension)) {
      showToast('Solo se permiten PDF, JPG, PNG, DOC, DOCX, XLS o XLSX', 'error');
      return;
    }

    const alreadyAttached = documents.some(document => (
      document.file.name === file.name
      && document.file.size === file.size
      && document.file.lastModified === file.lastModified
    ));
    if (alreadyAttached) {
      showToast('Archivo seleccionado ya se adjunto', 'error');
      return;
    }

    if (documents.length >= MAX_DOCUMENTS_PER_SHIPMENT) {
      setLimitOpen(true);
      return;
    }

    const now = new Date();
    const document: UploadDocumentDraft = {
      id: createDraftId(),
      typeId: selectedType.id,
      typeCode: selectedType.code,
      typeName: selectedType.name,
      className: selectedType.className,
      kind: selectedType.kind,
      documentNumber: trimmedNumber,
      physicalDocument,
      file,
      assignedName: generateAssignedName(displayShipmentCode, selectedType.code, trimmedNumber, file.name, now),
      uploadedAt: formatUploadDate(now),
    };

    setDocuments(previous => [...previous, document]);
    setDocType('');
    setDocNumber('');
    setPhysicalDocument(false);
    setTooltipOpen(false);

    const remaining = MAX_DOCUMENTS_PER_SHIPMENT - documents.length - 1;
    const physicalLabel = physicalDocument ? ' con documento físico' : '';
    showToast(
      remaining > 0
        ? `Documento adicionado${physicalLabel}. Quedan ${remaining} espacio(s).`
        : `Documento adicionado${physicalLabel}. Límite alcanzado.`,
      'success',
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setDocuments(previous => previous.filter(document => document.id !== deleteTarget.id));
    setDeleteTargetId(null);
    showToast(`Documento "${deleteTarget.assignedName}" eliminado`, 'success');
  };

  return (
    <div className="upload-files">
      <div className="uf-header">
        <div className="uf-header-icon">
          <UploadIcon />
        </div>
        <div className="uf-header-copy">
          <h2>Adjuntos del Envío</h2>
          <p>Adjunta facturas, remisiones y otros documentos del envío.</p>
        </div>
        {shipmentCode ? (
          <div className="uf-shipment-badge" title={`Envío ${shipmentCode}`}>
            <span>ID Envío</span>
            <strong>{shipmentCode}</strong>
          </div>
        ) : null}
      </div>

      <div className="uf-attach-row">
        <div className="uf-field">
          <div className={`floating-field${floatingLabels ? ' is-always-floating' : ''}`}>
            <label className={`uf-label${floatingLabels ? ' floating-label' : ''}`} htmlFor={docTypeFieldId}>
              Tipo de Documento <span className="uf-required">*</span>
            </label>
            <select
              id={docTypeFieldId}
              data-chatbot-control="uploadDocType"
              className={`uf-select${docType ? ' valid' : ''}`}
              value={docType}
              onChange={event => setDocType(event.target.value ? Number(event.target.value) as UploadDocumentTypeId : '')}
            >
              <option value="">-- Seleccione --</option>
              {UPLOAD_DOCUMENT_TYPES.map(type => (
                <option key={type.id} value={type.id}>{type.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="uf-field">
          <div className="floating-field">
            <label className={`uf-label${floatingLabels ? ' floating-label' : ''}`} htmlFor={docNumberFieldId}>
              Número de Documento <span className="uf-required">*</span>
            </label>
            <input
              id={docNumberFieldId}
              data-chatbot-control="uploadDocNumber"
              className={`uf-input${trimmedNumber ? (trimmedNumber.length >= 3 ? ' valid' : ' invalid') : ''}`}
              type="text"
              value={docNumber}
              placeholder="Mínimo 3 caracteres"
              minLength={3}
              maxLength={80}
              onChange={event => setDocNumber(event.target.value)}
              aria-describedby={showValidationHint ? validationHintId : undefined}
            />
          </div>
        </div>

        <div className="uf-field">
          <span className="uf-label uf-label-spacer" aria-hidden="true">&nbsp;</span>
          <button
            type="button"
            className={`uf-physical-check${physicalDocument ? ' checked' : ''}`}
            data-chatbot-control="uploadPhysicalDocument"
            onClick={() => setPhysicalDocument(previous => !previous)}
            aria-pressed={physicalDocument}
            title="El archivo adjunto se envía con documento físico"
          >
            <span className="uf-physical-box"><CheckIcon /></span>
            <span className="uf-physical-label"><FileIcon /> Doc. Físico</span>
            <span className="uf-physical-tooltip">El archivo adjunto se envía con documento físico</span>
          </button>
        </div>

        <div className="uf-field">
          <span className="uf-label uf-label-spacer" aria-hidden="true">&nbsp;</span>
          <button
            type="button"
            className="uf-attach-btn"
            data-chatbot-control="uploadAttach"
            onClick={openFilePicker}
            disabled={!isFormValid}
          >
            <UploadIcon />
            <span>Adjuntar</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="uf-file-input"
        accept={UPLOAD_FILE_EXTENSIONS.join(',')}
        onChange={handleFileSelection}
        aria-hidden="true"
        tabIndex={-1}
      />

      {showValidationHint && (
        <div className="uf-validation-hint" id={validationHintId} role="status">
          <AlertIcon />
          <span>{validationMessage}</span>
        </div>
      )}

      {previewVisible && selectedType && (
        <div className="uf-naming-preview">
          <FileIcon />
          <span className="uf-naming-label">{shipmentCode ? 'Nombre asignado:' : 'Nombre preliminar:'}</span>
          <div
            ref={namingWrapperRef}
            className={`uf-naming-wrapper${tooltipOpen ? ' tapped' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => setTooltipOpen(previous => !previous)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setTooltipOpen(previous => !previous);
              }
            }}
          >
            <span className="uf-naming-value">{previewAssignedName}</span>
            <svg className="uf-info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <div className="uf-naming-tooltip" role="tooltip">
              <div className="uf-tooltip-header">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
                <span>Estándar de nombrado</span>
              </div>
              <div className="uf-tooltip-body">
                <strong>Formato:</strong> el archivo se guarda con la siguiente estructura.
                <div className="uf-tooltip-format">
                  <span>ID_Envío</span><b>_</b><span>AbrevTipo</span><b>_</b><span>N°Doc</span><b>_</b><span>DD-MM-AAAA</span><b>.</b><span>ext</span>
                </div>
                <div className="uf-tooltip-example">
                  <span>Ejemplo:</span>
                  A1B2C3D4_FAC_FAC-2026-001_{formatUploadDate()}.pdf
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="uf-divider">
        <div className="uf-divider-icon"><FileIcon /></div>
        <div className="uf-divider-title">Documentos Adicionados</div>
        <span className={`uf-count-badge${limitReached ? ' limit-reached' : ''}`}>{documents.length}</span>
      </div>

      <div className="uf-documents">
        {documents.length === 0 ? (
          <div className="uf-empty">
            <UploadIcon />
            <h3>Aún no hay documentos adicionados</h3>
            <p>Completa los datos y usa <strong>Adjuntar</strong> para agregar archivos al envío.</p>
          </div>
        ) : (
          documents.map(document => (
            <article key={document.id} className="uf-file-card">
              <div className="uf-file-icon"><FileIcon /></div>
              <div className="uf-file-info">
                <div className="uf-file-top">
                  <span className="uf-file-code">{shipmentCode || 'ENV-PENDIENTE'}</span>
                  <span className={`uf-doc-badge ${document.className}`}>{document.typeName}</span>
                  {document.physicalDocument && <span className="uf-physical-badge"><FileIcon /> Doc. Físico</span>}
                </div>
                <div className="uf-file-name" title={document.assignedName}>{document.assignedName}</div>
                <div className="uf-file-meta">
                  <span>N°: {document.documentNumber}</span>
                  <span>{formatFileSize(document.file.size)}</span>
                  <span>{document.uploadedAt}</span>
                  <span title={document.file.name}>{document.file.name}</span>
                </div>
              </div>
              <div className="uf-file-actions">
                <button
                  type="button"
                  className="uf-delete-btn"
                  data-chatbot-control="uploadDeleteDocument"
                  onClick={() => setDeleteTargetId(document.id)}
                  title="Borrar documento"
                >
                  <TrashIcon />
                  <span>Borrar</span>
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      {toast && createPortal(
        <div className={`uf-toast ${toast.type}`} role="status">
          <span>{toast.message}</span>
        </div>,
        document.body,
      )}

      {deleteTarget && createPortal(
        <div className="uf-modal-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && setDeleteTargetId(null)}>
          <div className="uf-modal" role="dialog" aria-modal="true" aria-labelledby="uf-delete-title">
            <div className="uf-modal-header">
              <div className="uf-modal-title danger"><AlertIcon /> Confirmar Eliminación</div>
              <button type="button" className="uf-modal-close" onClick={() => setDeleteTargetId(null)} aria-label="Cerrar">
                <CloseIcon />
              </button>
            </div>
            <div className="uf-modal-body">
              <div className="uf-delete-icon"><TrashIcon /></div>
              <h3 id="uf-delete-title">¿Borrar este documento?</h3>
              <p className="uf-modal-subtitle">Esta acción quitará el archivo de la solicitud. No podrá deshacerse.</p>
              <div className="uf-delete-info">
                <div className="uf-delete-name">
                  <FileIcon />
                  <div>
                    <span>Nombre asignado</span>
                    <strong>{deleteTarget.assignedName}</strong>
                  </div>
                </div>
                <div className="uf-delete-meta">
                  <div><span>ID Envío</span><strong>{shipmentCode || 'Pendiente'}</strong></div>
                  <div><span>Tipo</span><strong>{deleteTarget.typeName}</strong></div>
                  <div><span>N° Doc.</span><strong>{deleteTarget.documentNumber}</strong></div>
                  <div><span>Tamaño</span><strong>{formatFileSize(deleteTarget.file.size)}</strong></div>
                </div>
              </div>
              <div className="uf-delete-warning">
                <AlertIcon />
                <span>El archivo original <strong>{deleteTarget.file.name}</strong> no se adjuntará al envío.</span>
              </div>
            </div>
            <div className="uf-modal-footer">
              <button type="button" className="uf-modal-btn cancel" onClick={() => setDeleteTargetId(null)}>Cancelar</button>
              <button type="button" className="uf-modal-btn danger" onClick={confirmDelete}>Sí, borrar documento</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {limitOpen && createPortal(
        <div className="uf-modal-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && setLimitOpen(false)}>
          <div className="uf-modal uf-modal-small" role="dialog" aria-modal="true" aria-labelledby="uf-limit-title">
            <div className="uf-modal-header">
              <div className="uf-modal-title danger"><AlertIcon /> Atención</div>
              <button type="button" className="uf-modal-close" onClick={() => setLimitOpen(false)} aria-label="Cerrar">
                <CloseIcon />
              </button>
            </div>
            <div className="uf-modal-body">
              <div className="uf-limit-icon"><AlertIcon /></div>
              <h3 id="uf-limit-title" className="uf-limit-title">Límite alcanzado</h3>
              <div className="uf-limit-message">Se alcanzó el número máximo de archivos para adjuntar.</div>
              <div className="uf-limit-info">
                <AlertIcon />
                <span>Este envío permite hasta <strong>{MAX_DOCUMENTS_PER_SHIPMENT}</strong> documentos. Los que superen el tope libre VAS generan cobro por archivo.</span>
              </div>
            </div>
            <div className="uf-modal-footer">
              <button type="button" className="uf-modal-btn primary" onClick={() => setLimitOpen(false)}>Entendido</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
});

export default UploadFiles;
