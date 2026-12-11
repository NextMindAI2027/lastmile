export type NavegacionDualTab = 'home' | 'explore';

export interface NavegacionDualPin {
  id: string;
  title: string;
  category: string;
  height: number;
  color: string;
}

export interface NavegacionDualDemoViewModel {
  readonly page: 'navegacion-dual-demo';
  activeTab: NavegacionDualTab;
  homePins: NavegacionDualPin[];
  explorePins: NavegacionDualPin[];
}
