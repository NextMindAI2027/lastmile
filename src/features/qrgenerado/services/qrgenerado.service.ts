import type { QRGeneradoViewModel } from "../models/qrgenerado.model";
export const qrgeneradoService = { getPage(): Pick<QRGeneradoViewModel, "page"> { return { page: "qrgenerado" }; } };
