export type CapturedPictureSource = 'camera' | 'upload';

export interface CapturedPicture {
  dataUrl: string;
  fileName: string;
  mimeType: 'image/jpeg';
  size: number;
  width: number;
  height: number;
  source: CapturedPictureSource;
  capturedAt: string;
}

export interface GetPictureViewModel {
  readonly page: 'getpicture';
  capturedPhoto?: CapturedPicture;
  cameraActive: boolean;
  cameraStatus: string;
}
