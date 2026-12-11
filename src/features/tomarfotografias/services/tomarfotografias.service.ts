import type { TomarFotografiasViewModel } from "../models/tomarfotografias.model";
export const tomarfotografiasService = { getPage(): Pick<TomarFotografiasViewModel, "page"> { return { page: "tomarfotografias" }; } };
