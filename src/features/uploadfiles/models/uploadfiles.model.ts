import type { ShipmentAttachmentUpload, ShipmentUploadKind } from '../../../services/auth';

export type UploadDocumentTypeId = 1 | 2 | 3 | 4;

export interface UploadDocumentType {
  id: UploadDocumentTypeId;
  code: string;
  name: string;
  kind: ShipmentUploadKind;
  className: string;
}

export interface UploadDocumentDraft {
  id: string;
  typeId: UploadDocumentTypeId;
  typeCode: string;
  typeName: string;
  className: string;
  kind: ShipmentUploadKind;
  documentNumber: string;
  physicalDocument: boolean;
  file: File;
  assignedName: string;
  uploadedAt: string;
}

export const UPLOAD_DOCUMENT_TYPES: UploadDocumentType[] = [
  { id: 1, code: 'FAC', name: 'Factura', kind: 'factura', className: 'factura' },
  { id: 2, code: 'REM', name: 'Remisión', kind: 'remision', className: 'remision' },
  { id: 3, code: 'NC', name: 'Nota Crédito', kind: 'nota_credito', className: 'nota-credito' },
  { id: 4, code: 'OTR', name: 'Otro', kind: 'otro', className: 'otro' },
];

export const MAX_DOCUMENTS_PER_SHIPMENT = 50;
export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;
export const UPLOAD_FILE_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx'];

export function formatUploadDate(date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

export function generateAssignedName(
  shipmentCode: string,
  docTypeCode: string,
  docNumber: string,
  originalFileName: string,
  date = new Date(),
): string {
  const extension = originalFileName.split('.').pop()?.toLowerCase() || 'pdf';
  const safeNumber = docNumber.trim() ? docNumber.trim().replace(/[^\w-]/g, '_') : 'SIN_NUMERO';
  return `${shipmentCode}_${docTypeCode}_${safeNumber}_${formatUploadDate(date)}.${extension}`;
}

export function toShipmentAttachmentUpload(document: UploadDocumentDraft): ShipmentAttachmentUpload {
  return {
    kind: document.kind,
    file: document.file,
    document_number: document.documentNumber,
    physical_document: document.physicalDocument,
  };
}

export function getUploadDocumentType(typeId: UploadDocumentTypeId | ''): UploadDocumentType | undefined {
  return UPLOAD_DOCUMENT_TYPES.find(type => type.id === typeId);
}
