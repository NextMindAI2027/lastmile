import type { ConfirmacionExitosaViewModel } from "../models/confirmacionexitosa.model";
export const confirmacionexitosaService = { getPage(): Pick<ConfirmacionExitosaViewModel, "page"> { return { page: "confirmacionexitosa" }; } };
