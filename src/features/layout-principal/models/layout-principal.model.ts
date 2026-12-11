import type { UserRole, UserSummary } from '../../../models/domain.model';

export interface AppNavigationLink {
  label: string;
  path: string;
  icon?: string;
}

export interface AppNavigationGroup {
  role: UserRole | 'sistema';
  label: string;
  links: AppNavigationLink[];
  expanded: boolean;
}

export interface LayoutPrincipalViewModel {
  readonly page: 'layout-principal';
  user?: UserSummary;
  activePath: string;
  navigationGroups: AppNavigationGroup[];
  sidebarOpen: boolean;
}
