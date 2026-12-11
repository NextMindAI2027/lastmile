import type { TransactionConfirmation } from '../../../models/domain.model';

export interface ConfirmacionTransaccionViewModel extends TransactionConfirmation {
  readonly page: 'confirmaciontransaccion';
}
