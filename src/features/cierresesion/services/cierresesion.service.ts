import type { CierreSesionViewModel } from "../models/cierresesion.model";
export const cierresesionService = { getPage(): Pick<CierreSesionViewModel, "page"> { return { page: "cierresesion" }; } };
