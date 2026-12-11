import type { QRAsignacionViewModel } from "../models/qrasignacion.model";
export const qrasignacionService = { getPage(): Pick<QRAsignacionViewModel, "page"> { return { page: "qrasignacion" }; } };
