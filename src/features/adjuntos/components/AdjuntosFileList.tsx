import type { AdjuntosPendingFile } from '../models/adjuntos.model';
import {
  adjuntosStatusLabel,
  formatAdjuntosSize,
  getAdjuntosFileIcon,
} from '../utils/adjuntosFiles';

type Props = {
  files: AdjuntosPendingFile[];
  onRemove: (id: number) => void;
  onView: (id: number) => void;
};

export default function AdjuntosFileList({ files, onRemove, onView }: Props) {
  return (
    <div id="filesContainer">
      <div className="files-empty" id="filesEmpty" style={{ display: files.length === 0 ? 'block' : 'none' }}>
        <div className="files-empty-icon">📂</div>
        <div className="files-empty-title">Sin archivos aún</div>
        <div className="files-empty-text">
          Arrastra archivos a la zona superior o haz clic para seleccionarlos desde tu dispositivo
        </div>
      </div>
      <div className="files-list" id="filesList">
        {files.map(file => (
          <div
            className={`file-item${file.removing ? ' removing' : ''}`}
            data-file-id={file.id}
            key={file.id}
          >
            <div className="file-preview" data-preview-id={file.id}>
              {file.category === 'image' && file.preview ? (
                <img src={file.preview} alt={file.name} />
              ) : (
                <span className="file-preview-icon">{getAdjuntosFileIcon(file.category)}</span>
              )}
              <span className={`file-type-badge ${file.category}`}>{file.extension}</span>
            </div>
            <div className="file-info">
              <div className="file-name" title={file.name}>{file.name}</div>
              <div className="file-meta">
                <span className="file-meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>{formatAdjuntosSize(file.size)}</span>
                </span>
                <span className="file-meta-separator" />
                <span className="file-meta-item">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Ahora</span>
                </span>
              </div>
              <div className="file-progress">
                <div
                  className={`file-progress-fill ${file.status}`}
                  data-progress-id={file.id}
                  style={{ width: `${file.progress}%` }}
                />
              </div>
              <span className={`file-status ${file.status}`} data-status-id={file.id}>
                {adjuntosStatusLabel(file.status)}
              </span>
            </div>
            <div className="file-actions">
              <button
                className="file-action-btn"
                data-action="view"
                data-file-id={file.id}
                type="button"
                title="Ver"
                aria-label={`Ver ${file.name}`}
                onClick={() => onView(file.id)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
              <button
                className="file-action-btn remove"
                data-action="remove"
                data-file-id={file.id}
                type="button"
                title="Eliminar"
                aria-label={`Eliminar ${file.name}`}
                onClick={() => onRemove(file.id)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
