import type { ConfirmacionTransaccionViewModel } from "../models/confirmaciontransaccion.model";
export const confirmaciontransaccionService = { getPage(): Pick<ConfirmacionTransaccionViewModel, "page"> { return { page: "confirmaciontransaccion" }; } };
