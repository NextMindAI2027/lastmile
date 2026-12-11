import type { PasswordChangeFormData } from '../../../models/domain.model';

export interface CambioClaveViewModel extends PasswordChangeFormData {
  readonly page: 'cambioclave';
}
