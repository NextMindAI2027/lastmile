import { useRef, useState, type DragEvent } from 'react';
import { ADJUNTOS_ACCEPT } from '../utils/adjuntosFiles';

type Props = {
  fileCount: number;
  maxFiles: number;
  onFiles: (files: File[]) => void;
  onLimitReached: () => void;
};

export default function AdjuntosDropzone({ fileCount, maxFiles, onFiles, onLimitReached }: Props) {
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    if (fileCount >= maxFiles) {
      onLimitReached();
      return;
    }
    inputRef.current?.click();
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    onFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <>
      <div
        className={`dropzone${dragging ? ' dragover' : ''}`}
        id="dropzone"
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openPicker();
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="dropzone-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <div className="dropzone-title">Arrastra tus archivos aquí</div>
        <div className="dropzone-subtitle">
          o <strong>haz clic para explorar</strong> tus archivos
        </div>
        <div className="dropzone-formats">
          <span className="format-chip">JPG</span>
          <span className="format-chip">PNG</span>
          <span className="format-chip">PDF</span>
          <span className="format-chip">DOC</span>
          <span className="format-chip">XLS</span>
          <span className="format-chip">ZIP</span>
        </div>
        <div className="dropzone-limit">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <span>Máx. 10 archivos • 25 MB por archivo • 100 MB total</span>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        id="fileInput"
        multiple
        style={{ display: 'none' }}
        accept={ADJUNTOS_ACCEPT}
        onChange={event => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
    </>
  );
}
