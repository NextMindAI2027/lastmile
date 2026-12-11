import type { CompartirQRViewModel } from "../models/compartirqr.model";
export const compartirqrService = { getPage(): Pick<CompartirQRViewModel, "page"> { return { page: "compartirqr" }; } };
