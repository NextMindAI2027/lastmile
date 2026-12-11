import type { AppNotification } from '../../../models/domain.model';

export interface NotificacionesViewModel {
  readonly page: 'notificaciones';
  notifications: AppNotification[];
  searchQuery: string;
  selectedType: AppNotification['type'] | 'all';
}
