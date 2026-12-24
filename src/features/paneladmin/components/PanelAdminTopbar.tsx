import PanelAdminIcon from './PanelAdminIcon';
import BrandLogoWithVersion from '../../../shared/brand/BrandLogoWithVersion';
import BrandNameWithTooltip from '../../../shared/brand/BrandNameWithTooltip';

type Props = {
  userName: string;
  initials: string;
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
  onNotifications: () => void;
  onProfile: () => void;
  onLogout: () => void;
};

export default function PanelAdminTopbar({
  userName,
  initials,
  sidebarHidden,
  onToggleSidebar,
  onNotifications,
  onProfile,
  onLogout,
}: Props) {
  const sidebarToggleLabel = sidebarHidden ? 'Mostrar menú' : 'Ocultar menú';
  return (
    <header className="topbar">
      <div className="topbar-content">
        <div className="topbar-left">
          <button
            className="menu-toggle"
            id="menuToggle"
            type="button"
            aria-label={sidebarToggleLabel}
            aria-expanded={!sidebarHidden}
            title={sidebarToggleLabel}
            onClick={onToggleSidebar}
          >
            <PanelAdminIcon name="menu" />
          </button>
          <div className="brand">
            <BrandLogoWithVersion wrapperClassName="brand-logo corporate-brand" width={32} height={32} />
            <div className="brand-text">
              <BrandNameWithTooltip className="brand-title">
                <span className="brand-envio">Envío</span> <span className="brand-facil">Fácil</span>
              </BrandNameWithTooltip>
              <span className="brand-subtitle">Panel Admin</span>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button className="icon-btn" id="notifBtn" type="button" aria-label="Notificaciones" onClick={onNotifications}>
            <PanelAdminIcon name="bell" />
            <span className="notif-badge">3</span>
          </button>
          <button className="icon-btn" type="button" aria-label="Configuración">
            <PanelAdminIcon name="settings" />
          </button>
          <div className="user-chip" id="userChip" onClick={onProfile}>
            <div className="user-avatar" id="adminUserAvatar">{initials}</div>
            <div className="user-info">
              <span className="user-name" id="adminUserName">{userName}</span>
              <span className="user-role" id="adminUserRole">Administrador</span>
            </div>
          </div>
          <button className="icon-btn" id="logoutBtn" type="button" aria-label="Cerrar sesión" onClick={onLogout}>
            <PanelAdminIcon name="logout" />
          </button>
        </div>
      </div>
    </header>
  );
}
