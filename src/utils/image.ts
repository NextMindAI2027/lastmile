/**
 * Utilidades compartidas de captura y compresión de imágenes para las
 * pantallas de evidencia fotográfica.
 */

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_IMAGE_SIDE = 1280;
export const DEFAULT_JPEG_QUALITY = 0.82;

export interface CompressedImage {
  dataUrl: string;
  fileName: string;
  mimeType: 'image/jpeg';
  size: number;
  width: number;
  height: number;
}

interface CompressOptions {
  maxSide?: number;
  quality?: number;
  fileNamePrefix?: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function buildJpegFileName(prefix = 'foto', date = new Date()): string {
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
  return `${prefix}-${stamp}.jpg`;
}

function jpegFileName(sourceName: string | undefined, prefix: string): string {
  const base = (sourceName || '').trim().replace(/\.[^.]+$/, '');
  return base ? `${base}.jpg` : buildJpegFileName(prefix);
}

export function dataUrlByteSize(dataUrl: string): number {
  const content = dataUrl.split(',')[1] || '';
  return Math.max(0, Math.round((content.length * 3) / 4));
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No fue posible leer la imagen seleccionada.'));
    image.src = source;
  });
}

function compressDrawable(
  drawable: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  fileName: string,
  maxSide: number,
  quality: number,
): CompressedImage {
  const safeWidth = Math.max(1, Math.round(sourceWidth || 1));
  const safeHeight = Math.max(1, Math.round(sourceHeight || 1));
  const scale = Math.min(1, maxSide / Math.max(safeWidth, safeHeight));
  const width = Math.max(1, Math.round(safeWidth * scale));
  const height = Math.max(1, Math.round(safeHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No fue posible procesar la imagen.');

  // JPEG no conserva transparencia; se usa fondo blanco para evitar halos.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(drawable, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl,
    fileName,
    mimeType: 'image/jpeg',
    size: dataUrlByteSize(dataUrl),
    width,
    height,
  };
}

export async function compressImageFile(
  file: File,
  options: CompressOptions = {},
): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona una imagen válida (JPG, PNG o WEBP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    return compressDrawable(
      image,
      image.naturalWidth || image.width,
      image.naturalHeight || image.height,
      jpegFileName(file.name, options.fileNamePrefix || 'foto'),
      options.maxSide ?? DEFAULT_MAX_IMAGE_SIDE,
      options.quality ?? DEFAULT_JPEG_QUALITY,
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function captureVideoFrame(
  video: HTMLVideoElement,
  options: CompressOptions = {},
): CompressedImage {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('La cámara todavía no está lista. Espera la vista previa e inténtalo de nuevo.');
  }
  return compressDrawable(
    video,
    video.videoWidth,
    video.videoHeight,
    buildJpegFileName(options.fileNamePrefix || 'foto'),
    options.maxSide ?? DEFAULT_MAX_IMAGE_SIDE,
    options.quality ?? DEFAULT_JPEG_QUALITY,
  );
}
