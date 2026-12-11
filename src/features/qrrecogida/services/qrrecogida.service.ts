import type { QRRecogidaViewModel } from "../models/qrrecogida.model";
export const qrrecogidaService = { getPage(): Pick<QRRecogidaViewModel, "page"> { return { page: "qrrecogida" }; } };
