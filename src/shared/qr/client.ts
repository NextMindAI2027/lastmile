import jsQR from 'jsqr';
import qrcode from '../../services/qrCode';

export type QrDecodeOptions = {
  /** Lado máximo al que se escala el fotograma antes de decodificar. */
  maxSide?: number;
  inversionAttempts?: 'dontInvert' | 'onlyInvert' | 'attemptBoth' | 'invertFirst';
};

/** Detiene todas las pistas de un stream de cámara sin lanzar errores. */
export function stopMediaStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach(track => {
    try {
      track.stop();
    } catch {
      // El navegador ya pudo haber detenido la pista.
    }
  });
}

/**
 * Decodifica un fotograma del video con jsQR. Devuelve el contenido del QR o
 * null cuando todavía no hay un código legible en la imagen.
 */
export function decodeQrFromVideo(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  options: QrDecodeOptions = {},
): string | null {
  const { maxSide = 720, inversionAttempts = 'dontInvert' } = options;
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;

  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));

  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  return jsQR(image.data, width, height, { inversionAttempts })?.data || null;
}

/**
 * Lee un archivo de imagen y devuelve el contenido del QR. Lanza un error si la
 * imagen no se puede abrir; devuelve null si se abre pero no contiene un QR.
 */
export async function decodeQrFromFile(file: File, maxSide = 1400): Promise<string | null> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('No se pudo leer la imagen'));
      element.src = objectUrl;
    });

    const scale = Math.min(1, maxSide / Math.max(image.width || 1, image.height || 1));
    const width = Math.max(1, Math.round((image.width || 1) * scale));
    const height = Math.max(1, Math.round((image.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No se pudo procesar la imagen');
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height);
    return jsQR(data.data, width, height, { inversionAttempts: 'attemptBoth' })?.data || null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Copia texto al portapapeles con fallback para navegadores sin Clipboard API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Continúa con el fallback.
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    document.body.removeChild(textarea);
    return false;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise(resolve => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob(blob => resolve(blob), 'image/png');
  });
}

/**
 * Descarga un QR real en PNG a partir de su contenido. Sustituye el aviso
 * simulado del prototipo por una descarga verificable.
 */
export async function downloadQrImage(
  value: string,
  fileName = 'codigo-qr.png',
  targetSize = 1024,
): Promise<boolean> {
  if (!value) return false;

  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();

  const moduleCount = qr.getModuleCount();
  const quietZone = 4;
  const cellSize = Math.max(2, Math.floor(targetSize / (moduleCount + quietZone * 2)));
  const dimension = (moduleCount + quietZone * 2) * cellSize;

  const canvas = document.createElement('canvas');
  canvas.width = dimension;
  canvas.height = dimension;
  const context = canvas.getContext('2d');
  if (!context) return false;

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, dimension, dimension);
  context.fillStyle = '#0a0e27';
  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (!qr.isDark(row, column)) continue;
      context.fillRect(
        (column + quietZone) * cellSize,
        (row + quietZone) * cellSize,
        cellSize,
        cellSize,
      );
    }
  }

  const blob = await canvasToBlob(canvas);
  const downloadUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (blob) URL.revokeObjectURL(downloadUrl);
  return true;
}
