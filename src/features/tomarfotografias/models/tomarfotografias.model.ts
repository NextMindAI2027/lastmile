import type { CapturedPhotoType } from '../../../models/domain.model';

export const MAX_PHOTOS = 6;
export const MAX_OBSERVATIONS_LENGTH = 500;

export interface TomarFotografia {
  id: number;
  src: string;
  type: CapturedPhotoType;
  time: string;
  date: string;
  fileName: string;
  size: number;
}

export interface TomarFotografiasViewModel {
  readonly page: 'tomarfotografias';
  photos: TomarFotografia[];
  selectedPhotoType: CapturedPhotoType;
  observations: string;
}
