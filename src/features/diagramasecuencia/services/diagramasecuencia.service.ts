import type { DiagramasecuenciaViewModel } from "../models/diagramasecuencia.model";
export const diagramasecuenciaService = { getPage(): Pick<DiagramasecuenciaViewModel, "page"> { return { page: "diagramasecuencia" }; } };
