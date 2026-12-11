import { useCallback, useEffect, useRef, useState } from 'react';
import MainNavigationToast, { useToast } from '../../mainnavigation/components/Toast';
import AdjuntosDropzone from '../components/AdjuntosDropzone';
import AdjuntosFileList from '../components/AdjuntosFileList';
import type { AdjuntosPendingFile } from '../models/adjuntos.model';
import {
  ADJUNTOS_MAX_FILES,
  ADJUNTOS_MAX_FILE_SIZE,
  ADJUNTOS_MAX_TOTAL_SIZE,
  formatAdjuntosSize,
  getAdjuntosFileCategory,
  getAdjuntosFileExtension,
} from '../utils/adjuntosFiles';

const MAX_OBSERVATIONS = 500;

export default function AdjuntosPage() {
  const [files, setFiles] = useState<AdjuntosPendingFile[]>([]);
  const [observations, setObservations] = useState('');
  const { toast, showToast } = useToast(3000);

  const filesRef = useRef<AdjuntosPendingFile[]>([]);
  const fileIdRef = useRef(0);
  const removalTimersRef = useRef<number[]>([]);
  const actionTimersRef = useRef<number[]>([]);

  const commitFiles = useCallback((next: AdjuntosPendingFile[]) => {
    filesRef.current = next;
    setFiles(next);
  }, []);

  const updateFiles = useCallback((updater: (current: AdjuntosPendingFile[]) => AdjuntosPendingFile[]) => {
    commitFiles(updater(filesRef.current));
  }, [commitFiles]);

  const clearRemovalTimers = useCallback(() => {
    removalTimersRef.current.forEach(timer => window.clearTimeout(timer));
    removalTimersRef.current = [];
  }, []);

  const handleFiles = (newFiles: File[]) => {
    if (newFiles.length === 0) return;

    const currentFiles = filesRef.current;
    if (currentFiles.length >= ADJUNTOS_MAX_FILES) {
      showToast(`Máximo ${ADJUNTOS_MAX_FILES} archivos permitidos`, 'warning');
      return;
    }

    const remaining = ADJUNTOS_MAX_FILES - currentFiles.length;
    const toProcess = newFiles.slice(0, remaining);
    if (newFiles.length > remaining) {
      showToast(`Solo se agregaron ${remaining} archivos (máximo ${ADJUNTOS_MAX_FILES})`, 'warning');
    }

    let runningTotal = currentFiles.reduce((sum, file) => sum + file.size, 0);
    const accepted: AdjuntosPendingFile[] = [];

    toProcess.forEach(file => {
      if (file.size > ADJUNTOS_MAX_FILE_SIZE) {
        showToast(`"${file.name}" supera los 25 MB`, 'error');
        return;
      }
      if (runningTotal + file.size > ADJUNTOS_MAX_TOTAL_SIZE) {
        showToast('Se excedería el límite total de 100 MB', 'error');
        return;
      }

      runningTotal += file.size;
      const category = getAdjuntosFileCategory(file);
      const pendingFile: AdjuntosPendingFile = {
        id: ++fileIdRef.current,
        file,
        name: file.name,
        size: file.size,
        type: file.type,
        category,
        extension: getAdjuntosFileExtension(file.name),
        preview: null,
        progress: 0,
        status: 'uploading',
      };

      if (category === 'image') {
        const reader = new FileReader();
        reader.onload = () => {
          const preview = typeof reader.result === 'string' ? reader.result : null;
          updateFiles(current => current.map(item =>
            item.id === pendingFile.id ? { ...item, preview } : item,
          ));
        };
        reader.readAsDataURL(file);
      }

      accepted.push(pendingFile);
    });

    if (accepted.length === 0) return;
    commitFiles([...currentFiles, ...accepted]);
    showToast(`📎 ${accepted.length} archivo(s) agregado(s)`, 'success');
  };

  const removeFile = (id: number) => {
    const file = filesRef.current.find(item => item.id === id);
    if (!file || file.removing) return;

    updateFiles(current => current.map(item =>
      item.id === id ? { ...item, removing: true } : item,
    ));

    const timer = window.setTimeout(() => {
      updateFiles(current => current.filter(item => item.id !== id));
      showToast('Archivo eliminado', 'info');
    }, 300);
    removalTimersRef.current.push(timer);
  };

  const viewFile = (id: number) => {
    const file = filesRef.current.find(item => item.id === id);
    if (!file) return;
    if (file.category === 'image' && file.preview) {
      showToast(`🖼️ Vista previa: ${file.name}`, 'info');
    } else {
      showToast(`📄 Abriendo: ${file.name}`, 'info');
    }
  };

  const clearAll = () => {
    if (filesRef.current.length === 0) return;
    if (!window.confirm(`¿Eliminar los ${filesRef.current.length} archivos adjuntados?`)) return;
    clearRemovalTimers();
    commitFiles([]);
    showToast('Todos los archivos eliminados', 'info');
  };

  const confirmFiles = () => {
    const currentFiles = filesRef.current;
    if (currentFiles.length === 0) {
      showToast('Debes adjuntar al menos un archivo', 'warning');
      return;
    }

    const pendingUploads = currentFiles.filter(file => file.status !== 'complete').length;
    if (pendingUploads > 0) {
      showToast(`Espera a que terminen de subirse ${pendingUploads} archivo(s)`, 'warning');
      return;
    }

    showToast('📤 Enviando archivos a blockchain...', 'info');
    const firstTimer = window.setTimeout(() => {
      const snapshot = filesRef.current;
      const totalSize = snapshot.reduce((sum, file) => sum + file.size, 0);
      showToast(`✅ ${snapshot.length} archivo(s) (${formatAdjuntosSize(totalSize)}) registrados`, 'success');
      const secondTimer = window.setTimeout(() => {
        showToast('Redirigiendo a confirmación...', 'info');
      }, 1500);
      actionTimersRef.current.push(secondTimer);
    }, 1800);
    actionTimersRef.current.push(firstTimer);
  };

  const cancel = () => {
    if (filesRef.current.length > 0 || observations.trim().length > 0) {
      if (!window.confirm('¿Deseas cancelar? Se perderán los archivos y observaciones.')) return;
      showToast('Cancelado', 'info');
      const timer = window.setTimeout(() => window.history.back(), 800);
      actionTimersRef.current.push(timer);
      return;
    }
    window.history.back();
  };

  const goBack = () => {
    if (filesRef.current.length > 0) {
      if (!window.confirm('¿Salir? Tienes archivos sin confirmar.')) return;
    }
    window.history.back();
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = filesRef.current;
      let changed = false;
      const next = current.map(file => {
        if (file.status !== 'uploading') return file;
        changed = true;
        const progress = file.progress + Math.random() * 15 + 5;
        if (progress >= 100) {
          return { ...file, progress: 100, status: 'complete' as const };
        }
        return { ...file, progress };
      });
      if (changed) commitFiles(next);
    }, 200);
    return () => window.clearInterval(timer);
  }, [commitFiles]);

  useEffect(() => {
    const preventDefaultDrag = (event: DragEvent) => event.preventDefault();
    window.addEventListener('dragover', preventDefaultDrag);
    window.addEventListener('drop', preventDefaultDrag);
    return () => {
      window.removeEventListener('dragover', preventDefaultDrag);
      window.removeEventListener('drop', preventDefaultDrag);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      showToast('📎 Arrastra archivos o haz clic para seleccionarlos', 'info');
    }, 600);
    return () => window.clearTimeout(timer);
  }, [showToast]);

  useEffect(() => () => {
    removalTimersRef.current.forEach(timer => window.clearTimeout(timer));
    actionTimersRef.current.forEach(timer => window.clearTimeout(timer));
  }, []);

  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const storagePercent = Math.min((totalSize / ADJUNTOS_MAX_TOTAL_SIZE) * 100, 100);

  return (
    <div className="legacy-page">
      <div className="bg-blob blob-1" />
      <div className="bg-blob blob-2" />
      <div className="bg-blob blob-3" />

      <MainNavigationToast toast={toast} id="toast" />

      <header className="header">
        <div className="header-content">
          <button className="back-btn" id="backBtn" type="button" onClick={goBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Atrás</span>
          </button>
          <h1 className="header-title">📎 ADJUNTAR ARCHIVOS</h1>
          <span className="counter-badge">
            <span>📁</span>
            <span className="count" id="fileCount">{files.length}</span>
            <span>/10</span>
          </span>
        </div>
      </header>

      <main className="main-container">
        <div className="package-banner">
          <div className="package-banner-icon">📦</div>
          <div className="package-banner-content">
            <div className="package-banner-title">
              Paquete <span className="package-id pkg-id">#002</span>
            </div>
            <div className="package-banner-meta">
              <span className="route-badge">
                <span>Bogotá</span>
                <span className="arrow">→</span>
                <span>Medellín</span>
              </span>
              <span>👤 Juan Pérez</span>
            </div>
          </div>
        </div>

        <div className="glass-card upload-card">
          <div className="card-header">
            <span className="icon">📤</span>
            <h3>SUBIR ARCHIVOS</h3>
            <span className="subtitle">Arrastra o selecciona</span>
          </div>

          <AdjuntosDropzone
            fileCount={files.length}
            maxFiles={ADJUNTOS_MAX_FILES}
            onFiles={handleFiles}
            onLimitReached={() => showToast(`Máximo ${ADJUNTOS_MAX_FILES} archivos permitidos`, 'warning')}
          />

          <div className="storage-indicator">
            <div className="storage-header">
              <span className="storage-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <ellipse cx="12" cy="5" rx="9" ry="3" />
                  <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                  <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                </svg>
                <span>Espacio utilizado</span>
              </span>
              <span className="storage-value" id="storageValue">{formatAdjuntosSize(totalSize)} / 100 MB</span>
            </div>
            <div className="storage-bar">
              <div className="storage-fill" id="storageFill" style={{ width: `${storagePercent}%` }} />
            </div>
          </div>
        </div>

        <div className="glass-card files-card">
          <div className="files-header">
            <div className="files-title">
              <span>📋</span>
              <span>ARCHIVOS ADJUNTADOS</span>
              <span className="files-count" id="filesCount">{files.length}</span>
            </div>
            <button
              className="clear-all-btn"
              id="clearAllBtn"
              type="button"
              style={{ display: files.length > 0 ? 'flex' : 'none' }}
              onClick={clearAll}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              <span>Limpiar todo</span>
            </button>
          </div>

          <AdjuntosFileList files={files} onRemove={removeFile} onView={viewFile} />
        </div>

        <div className="glass-card observations-card">
          <div className="card-header">
            <span className="icon">📝</span>
            <h3>OBSERVACIONES</h3>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="observations">
              <span className="icon">💭</span>
              <span>Comentarios sobre los archivos</span>
              <span className="optional-tag">Opcional</span>
            </label>
            <textarea
              id="observations"
              className="form-textarea"
              placeholder="Describe brevemente el contenido de los archivos adjuntos, instrucciones especiales, etc."
              maxLength={MAX_OBSERVATIONS}
              value={observations}
              onChange={event => setObservations(event.target.value)}
            />
            <div className="char-counter"><span id="charCount">{observations.length}</span>/500</div>
          </div>
        </div>

        <div className="action-buttons">
          <button type="button" className="action-btn cancel" id="cancelBtn" onClick={cancel}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>Cancelar</span>
          </button>
          <button type="button" className="action-btn confirm" id="confirmBtn" disabled={files.length === 0} onClick={confirmFiles}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>Confirmar archivos</span>
          </button>
        </div>
      </main>
    </div>
  );
}
