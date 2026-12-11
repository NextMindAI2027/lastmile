import type { CambioClaveViewModel } from "../models/cambioclave.model";
export const cambioclaveService = { getPage(): Pick<CambioClaveViewModel, "page"> { return { page: "cambioclave" }; } };
