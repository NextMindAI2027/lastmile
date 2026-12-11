export interface PresentationSlide {
  id: string;
  title: string;
  subtitle?: string;
  body?: string;
  imageUrl?: string;
}

export interface PresentacionViewModel {
  readonly page: 'presentacion';
  currentSlide: number;
  slides: PresentationSlide[];
}
