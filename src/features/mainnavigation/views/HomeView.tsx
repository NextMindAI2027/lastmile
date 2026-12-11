import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getSession } from '../../../services/auth';
import DashBoardReceptorPage from '../../dashboardreceptor/pages/DashBoardReceptorPage';
import DashBoardRemitentePage from '../../dashboardremitente/pages/DashBoardRemitentePage';
import DashBoardTransportistaPage from '../../dashboardtransportista/pages/DashBoardTransportistaPage';
import ShipmentFeed from '../components/ShipmentFeed';

export default function HomeView() {
  const session = getSession();

  if (!session) {
    return (
      <div className="view active" id="view-home">
        <ShipmentFeed variant="home" />
      </div>
    );
  }

  const role = String(session.user.role || '').trim().toLowerCase();
  if (session.user.is_admin || role === 'administrador') {
    return <Navigate to="/paneladmin" replace />;
  }

  const dashboards: Record<string, ReactNode> = {
    remitente: <DashBoardRemitentePage embedded />,
    receptor: <DashBoardReceptorPage embedded />,
    transportista: <DashBoardTransportistaPage embedded />,
  };
  const dashboard = dashboards[role];

  return (
    <div className="view active" id="view-home">
      {dashboard ?? <ShipmentFeed variant="home" />}
    </div>
  );
}
