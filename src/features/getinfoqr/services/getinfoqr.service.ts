import type { GetInfoQRViewModel } from "../models/getinfoqr.model";
export const getinfoqrService = { getPage(): Pick<GetInfoQRViewModel, "page"> { return { page: "getinfoqr" }; } };
