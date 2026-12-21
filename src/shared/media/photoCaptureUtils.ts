export const MAX_EVIDENCE_PHOTOS = 5;

export type LocalPhoto = {
  url: string;
  name: string;
  file: File;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer la fotografía'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No fue posible procesar la fotografía'));
    image.src = source;
  });
}

export async function preparePhotoDataUrl(file: File): Promise<string> {
  const original = await readFileAsDataUrl(file);
  try {
    const image = await loadImageElement(original);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    if (scale === 1 && original.length <= 1_500_000) return original;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return original;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && original.length <= 7_000_000) {
      return original;
    }
    throw new Error('La fotografía debe estar en formato PNG, JPG o WEBP');
  }
}

export function capturePhotoFileFromVideo(video: HTMLVideoElement, fileNamePrefix = 'foto'): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!video.videoWidth || !video.videoHeight) {
      reject(new Error('La cámara todavía no está lista.'));
      return;
    }
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      reject(new Error('No fue posible capturar la fotografía.'));
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        reject(new Error('No fue posible capturar la fotografía.'));
        return;
      }
      resolve(new File([blob], `${fileNamePrefix}-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.85);
  });
}

export function createLocalPhoto(file: File): LocalPhoto {
  return { url: URL.createObjectURL(file), name: file.name, file };
}

export function releaseLocalPhotos(photos: LocalPhoto[]): void {
  photos.forEach(photo => URL.revokeObjectURL(photo.url));
}
