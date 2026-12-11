import type { NotificacionesViewModel } from "../models/notificaciones.model";
export const notificacionesService = { getPage(): Pick<NotificacionesViewModel, "page"> { return { page: "notificaciones" }; } };
