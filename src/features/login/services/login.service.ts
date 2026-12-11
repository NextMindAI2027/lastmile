import type { LoginViewModel } from "../models/login.model";
import { login as authenticate, selectProfile } from '../../../services/auth';

export const loginService = {
  getPage(): Pick<LoginViewModel, "page"> { return { page: "login" }; },
  authenticate(email: string, password: string) { return authenticate(email, password); },
  selectProfile,
};
