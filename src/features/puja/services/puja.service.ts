import type { PujaViewModel } from "../models/puja.model";
export const pujaService = { getPage(): Pick<PujaViewModel, "page"> { return { page: "puja" }; } };
