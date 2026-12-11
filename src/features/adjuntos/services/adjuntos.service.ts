import type { AdjuntosViewModel } from "../models/adjuntos.model";
export const adjuntosService = { getPage(): Pick<AdjuntosViewModel, "page"> { return { page: "adjuntos" }; } };
