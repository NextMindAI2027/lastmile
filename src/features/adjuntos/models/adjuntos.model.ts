import type { AttachmentFormData, ShipmentAttachment } from '../../../models/domain.model';

export interface AdjuntosViewModel extends AttachmentFormData {
  readonly page: 'adjuntos';
  existingAttachments?: ShipmentAttachment[];
  storageLimitBytes?: number;
}

export type AdjuntosFileCategory = 'image' | 'pdf' | 'doc' | 'xls' | 'zip' | 'other';
export type AdjuntosFileStatus = 'uploading' | 'complete' | 'error';

export interface AdjuntosPendingFile {
  id: number;
  file: File;
  name: string;
  size: number;
  type: string;
  category: AdjuntosFileCategory;
  extension: string;
  preview: string | null;
  progress: number;
  status: AdjuntosFileStatus;
  removing?: boolean;
}
