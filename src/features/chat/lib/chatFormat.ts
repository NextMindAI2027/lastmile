import type { ChatFileCategory } from '../models/chatDemo.model';

export const CHAT_MAX_FILE_SIZE = 25 * 1024 * 1024;

export function formatChatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getChatFileCategory(file: File): ChatFileCategory {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (type.includes('word') || name.endsWith('.doc') || name.endsWith('.docx')) return 'doc';
  if (type.includes('zip') || type.includes('rar') || name.endsWith('.zip') || name.endsWith('.rar')) return 'zip';
  return 'other';
}

export const CHAT_FILE_ICONS: Record<ChatFileCategory, string> = {
  image: '🖼️',
  pdf: '📕',
  doc: '📘',
  zip: '🗜️',
  other: '📄',
};

export function chatClock(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
