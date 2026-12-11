import type { RegistrationFormData } from '../../../models/domain.model';

export const REGISTRATION_LOCATION_REQUIRED_MESSAGE =
  'Es necesario activar la ubicación para registrarse en la aplicación.';

export interface RegistroViewModel extends RegistrationFormData {
  readonly page: 'registro';
}
