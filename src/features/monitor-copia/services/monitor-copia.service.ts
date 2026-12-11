import type { MonitorCopiaViewModel } from "../models/monitor-copia.model";
export const monitorcopiaService = { getPage(): Pick<MonitorCopiaViewModel, "page"> { return { page: "monitor-copia" }; } };
