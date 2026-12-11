import type { RegistroViewModel } from "../models/registro.model";
import { registerAccount, type RegisterRequest } from '../../../services/auth';

export const registroService = {
  getPage(): Pick<RegistroViewModel, "page"> { return { page: "registro" }; },
  register(data: RegisterRequest) { return registerAccount(data); },
};
