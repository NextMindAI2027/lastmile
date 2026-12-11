import type { LayoutPrincipalViewModel } from "../models/layout-principal.model";
export const layoutprincipalService = { getPage(): Pick<LayoutPrincipalViewModel, "page"> { return { page: "layout-principal" }; } };
