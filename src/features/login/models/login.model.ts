import type { LoginFormData, UserProfile } from '../../../models/domain.model';

export interface LoginViewModel extends LoginFormData {
  readonly page: 'login';
  authenticatedUser?: UserProfile;
}
