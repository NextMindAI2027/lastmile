import type { MainNavigationViewModel } from "../models/mainnavigation.model";
export const mainnavigationService = { getPage(): Pick<MainNavigationViewModel, "page"> { return { page: "mainnavigation" }; } };
