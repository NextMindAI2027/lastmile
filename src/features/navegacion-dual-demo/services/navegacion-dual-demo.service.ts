import type { NavegacionDualDemoViewModel } from "../models/navegacion-dual-demo.model";
export const navegaciondualdemoService = { getPage(): Pick<NavegacionDualDemoViewModel, "page"> { return { page: "navegacion-dual-demo" }; } };
