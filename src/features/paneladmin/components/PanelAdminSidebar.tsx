import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { PanelAdminNavTarget, PanelAdminView } from '../models/paneladmin.model';
import { formatNumber } from '../utils/paneladmin.helpers';
import PanelAdminIcon from './PanelAdminIcon';

type Props = {
  activeView: PanelAdminView;
  usersCount: number;
  packagesCount: number;
  open: boolean;
  onClose: () => void;
  onNavigate: (target: PanelAdminNavTarget) => void;
};

const activateOnKey = (action: () => void) => (event: ReactKeyboardEvent<HTMLDivElement>) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  action();
};

export default function PanelAdminSidebar({
  activeView,
  usersCount,
  packagesCount,
  open,
  onClose,
  onNavigate,
}: Props) {
  const navItemClass = (view: PanelAdminView) => `nav-item${activeView === view ? ' active' : ''}`;
  const navSubitemClass = (view: PanelAdminView) => `nav-subitem${activeView === view ? ' active' : ''}`;
  const designActive = activeView === 'design-flowchart'
    || activeView === 'design-architecture'
    || activeView === 'design-sequence';

  return (
    <>
      <div
        className={`sidebar-overlay${open ? ' active' : ''}`}
        id="sidebarOverlay"
        onClick={onClose}
      />

      <aside className={`sidebar${open ? ' open' : ''}`} id="sidebar">
        <div className="sidebar-section">
          <div className="sidebar-section-title">Principal</div>
          <div
            className={navItemClass('dashboard')}
            data-nav="dashboard"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('dashboard')}
            onKeyDown={activateOnKey(() => onNavigate('dashboard'))}
          >
            <PanelAdminIcon name="dashboard" />
            <span className="nav-label">Dashboard</span>
          </div>
          <div
            className={navItemClass('users')}
            data-nav="users"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('users')}
            onKeyDown={activateOnKey(() => onNavigate('users'))}
          >
            <PanelAdminIcon name="users" />
            <span className="nav-label">Usuarios</span>
            <span className="nav-badge info" id="adminNavUsers">{formatNumber(usersCount)}</span>
          </div>
          <div
            className={navItemClass('blocked-carriers')}
            data-nav="blocked-carriers"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('blocked-carriers')}
            onKeyDown={activateOnKey(() => onNavigate('blocked-carriers'))}
          >
            <PanelAdminIcon name="unlock" />
            <span className="nav-label">Transportadores bloqueados</span>
          </div>
          <div
            className={navItemClass('packages')}
            data-nav="packages"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('packages')}
            onKeyDown={activateOnKey(() => onNavigate('packages'))}
          >
            <PanelAdminIcon name="packages" />
            <span className="nav-label">Paquetes</span>
            <span className="nav-badge" id="adminNavPackages">{formatNumber(packagesCount)}</span>
          </div>
          <div
            className={navItemClass('charges')}
            data-nav="charges"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('charges')}
            onKeyDown={activateOnKey(() => onNavigate('charges'))}
          >
            <PanelAdminIcon name="charges" />
            <span className="nav-label">Cobros</span>
          </div>
          <div
            className={navItemClass('finance')}
            data-nav="finance"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('finance')}
            onKeyDown={activateOnKey(() => onNavigate('finance'))}
          >
            <PanelAdminIcon name="metrics" />
            <span className="nav-label">Liquidación y Recaudo</span>
          </div>
          <div
            className={navItemClass('routes')}
            data-nav="routes"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('routes')}
            onKeyDown={activateOnKey(() => onNavigate('routes'))}
          >
            <PanelAdminIcon name="routes" />
            <span className="nav-label">Rutas</span>
          </div>
          <div
            className={navItemClass('metrics')}
            data-nav="metrics"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('metrics')}
            onKeyDown={activateOnKey(() => onNavigate('metrics'))}
          >
            <PanelAdminIcon name="metrics" />
            <span className="nav-label">Métricas</span>
          </div>
          <div
            className={navSubitemClass('standard-metrics')}
            data-nav="standard-metrics"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('standard-metrics')}
            onKeyDown={activateOnKey(() => onNavigate('standard-metrics'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Métricas Estándar</span>
          </div>
          <div
            className={navItemClass('incident-support')}
            data-nav="incident-support"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('incident-support')}
            onKeyDown={activateOnKey(() => onNavigate('incident-support'))}
          >
            <PanelAdminIcon name="warning" />
            <span className="nav-label">Apoyo incidente</span>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">Blockchain</div>
          <div
            className={navItemClass('transactions')}
            data-nav="transactions"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('transactions')}
            onKeyDown={activateOnKey(() => onNavigate('transactions'))}
          >
            <PanelAdminIcon name="transactions" />
            <span className="nav-label">Transacciones</span>
          </div>
          <div
            className={navItemClass('nodes')}
            data-nav="nodes"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('nodes')}
            onKeyDown={activateOnKey(() => onNavigate('nodes'))}
          >
            <PanelAdminIcon name="nodes" />
            <span className="nav-label">Nodos</span>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">Sistema</div>
          <div
            className={navItemClass('version-history')}
            data-nav="version-history"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('version-history')}
            onKeyDown={activateOnKey(() => onNavigate('version-history'))}
          >
            <PanelAdminIcon name="history" />
            <span className="nav-label">Historial de versiones</span>
          </div>
          <div
            className={navItemClass('support')}
            data-nav="support"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('support')}
            onKeyDown={activateOnKey(() => onNavigate('support'))}
          >
            <PanelAdminIcon name="support" />
            <span className="nav-label">Soporte</span>
          </div>
          <div
            className={navSubitemClass('geoeasy-test')}
            data-nav="geoeasy-test"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('geoeasy-test')}
            onKeyDown={activateOnKey(() => onNavigate('geoeasy-test'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">GeoEasy</span>
          </div>
          <div
            className={navSubitemClass('alarms')}
            data-nav="alarms"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('alarms')}
            onKeyDown={activateOnKey(() => onNavigate('alarms'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Alarmas</span>
          </div>
          <div
            className={`nav-item${designActive ? ' active' : ''}`}
            data-nav="design"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('design-flowchart')}
            onKeyDown={activateOnKey(() => onNavigate('design-flowchart'))}
          >
            <PanelAdminIcon name="design" />
            <span className="nav-label">Diseño</span>
          </div>
          <div
            className={navSubitemClass('design-flowchart')}
            data-nav="design-flowchart"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('design-flowchart')}
            onKeyDown={activateOnKey(() => onNavigate('design-flowchart'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Flujograma</span>
          </div>
          <div
            className={navSubitemClass('design-architecture')}
            data-nav="design-architecture"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('design-architecture')}
            onKeyDown={activateOnKey(() => onNavigate('design-architecture'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Arquitectura</span>
          </div>
          <div
            className={navSubitemClass('design-sequence')}
            data-nav="design-sequence"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('design-sequence')}
            onKeyDown={activateOnKey(() => onNavigate('design-sequence'))}
          >
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Secuencia</span>
          </div>
          <div
            className={`nav-item${activeView === 'settings' ? ' active' : ''}`}
            data-nav="config"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('config')}
            onKeyDown={activateOnKey(() => onNavigate('config'))}
          >
            <PanelAdminIcon name="config" />
            <span className="nav-label">Configuración</span>
          </div>
          <div className="nav-subitem chatbot-help-group" aria-label="Ayuda">
            <span className="nav-subitem-marker">↳</span>
            <span className="nav-label">Ayuda</span>
          </div>
          <div
            className={`${navSubitemClass('chatbot')} chatbot-help-leaf`}
            data-nav="chatbot"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('chatbot')}
            onKeyDown={activateOnKey(() => onNavigate('chatbot'))}
          >
            <PanelAdminIcon name="chatbot" />
            <span className="nav-label">Proceso de Envío</span>
          </div>
          <div
            className="nav-item"
            data-nav="rate-management"
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('rate-management')}
            onKeyDown={activateOnKey(() => onNavigate('rate-management'))}
          >
            <PanelAdminIcon name="rates" />
            <span className="nav-label">Gestión Tarifas</span>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="system-status">
            <span className="status-dot" />
            <span>Sistema operativo</span>
          </div>
        </div>
      </aside>
    </>
  );
}
