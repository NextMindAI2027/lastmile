import type { PresentacionViewModel } from "../models/presentacion.model";
export const presentacionService = { getPage(): Pick<PresentacionViewModel, "page"> { return { page: "presentacion" }; } };
