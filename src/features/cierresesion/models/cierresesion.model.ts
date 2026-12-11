import type { UserSummary } from '../../../models/domain.model';

export interface CierreSesionViewModel {
  readonly page: 'cierresesion';
  user?: UserSummary;
  signedOutAt?: string;
  returnPath?: string;
}
