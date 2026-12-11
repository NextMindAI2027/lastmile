import type { AdjuntosFileCategory } from '../models/adjuntos.model';

export const ADJUNTOS_MAX_FILES = 10;
export const ADJUNTOS_MAX_FILE_SIZE = 25 * 1024 * 1024;
export const ADJUNTOS_MAX_TOTAL_SIZE = 100 * 1024 * 1024;
export const ADJUNTOS_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.rar,.txt';

export function getAdjuntosFileCategory(file: File): AdjuntosFileCategory {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (type.includes('word') || name.endsWith('.doc') || name.endsWith('.docx')) return 'doc';
  if (type.includes('sheet') || type.includes('excel') || name.endsWith('.xls') || name.endsWith('.xlsx')) return 'xls';
  if (type.includes('zip') || type.includes('rar') || name.endsWith('.zip') || name.endsWith('.rar')) return 'zip';
  return 'other';
}

export function getAdjuntosFileIcon(category: AdjuntosFileCategory): string {
  const icons: Record<AdjuntosFileCategory, string> = {
    image: '🖼️',
    pdf: '📕',
    doc: '📘',
    xls: '📗',
    zip: '🗜️',
    other: '📄',
  };
  return icons[category];
}

export function getAdjuntosFileExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop()!.toUpperCase() : 'FILE';
}

export function formatAdjuntosSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function adjuntosStatusLabel(status: 'uploading' | 'complete' | 'error'): string {
  if (status === 'uploading') return '⏳ Subiendo...';
  if (status === 'complete') return '✓ Completado';
  return '✗ Error';
}
