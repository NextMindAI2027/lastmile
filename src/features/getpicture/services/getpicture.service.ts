import type { GetPictureViewModel } from "../models/getpicture.model";
export const getpictureService = { getPage(): Pick<GetPictureViewModel, "page"> { return { page: "getpicture" }; } };
