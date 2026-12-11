import type { QREscaneoViewModel } from "../models/qrescaneo.model";
export const qrescaneoService = { getPage(): Pick<QREscaneoViewModel, "page"> { return { page: "qrescaneo" }; } };
