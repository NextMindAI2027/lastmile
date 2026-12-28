import { lazy, type ReactElement } from 'react';
import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';
import ProtectedRoute from './ProtectedRoute';
import { getSession } from '../services/auth';
import MainNavigationPage from '../features/mainnavigation/pages/MainNavigationPage';
import Chatbot from '../features/chatbot/Chatbot';
const ConfirmacionExitosaView = lazy(() => import('../features/mainnavigation/views/ConfirmacionExitosaView'));
const ChatView = lazy(() => import('../features/mainnavigation/views/ChatView'));
const CreateView = lazy(() => import('../features/mainnavigation/views/CreateView'));
import HomeView from '../features/mainnavigation/views/HomeView';
const ProfileView = lazy(() => import('../features/mainnavigation/views/ProfileView'));
const SettingsView = lazy(() => import('../features/mainnavigation/views/SettingsView'));
const PujaView = lazy(() => import('../features/mainnavigation/views/PujaView'));
const PujarFleteView = lazy(() => import('../features/mainnavigation/views/PujarFleteView'));
const SearchView = lazy(() => import('../features/mainnavigation/views/SearchView'));
const AdjuntosPage = lazy(() => import('../features/adjuntos/pages/AdjuntosPage'));
const CambioClavePage = lazy(() => import('../features/cambioclave/pages/CambioClavePage'));
const RecuperarPasswordPage = lazy(() => import('../features/recuperarpassword/pages/RecuperarPasswordPage'));
const CargoSingleTripPage = lazy(() => import('../features/cargosingletrip/pages/CargoSingleTripPage'));
const MultipleCargoPage = lazy(() => import('../features/multiplecargo/pages/MultipleCargoPage'));
import CierreSesionPage from '../features/cierresesion/pages/CierreSesionPage';
const ConfirmacionExitosaAccionesPage = lazy(() => import('../features/confirmacionexitosaacciones/pages/ConfirmacionExitosaAccionesPage'));
const ConfirmacionRecepcionPage = lazy(() => import('../features/confirmacionrecepcion/pages/ConfirmacionRecepcionPage'));
const CreacionSolicitudEntregaPage = lazy(() => import('../features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage'));
const PackagePickupPage = lazy(() => import('../features/packagePickup/pages/PackagePickupPage'));
const DashBoardReceptorPage = lazy(() => import('../features/dashboardreceptor/pages/DashBoardReceptorPage'));
const DashBoardRemitentePage = lazy(() => import('../features/dashboardremitente/pages/DashBoardRemitentePage'));
const DashBoardTransportistaPage = lazy(() => import('../features/dashboardtransportista/pages/DashBoardTransportistaPage'));
const GuestRegistrationPage = lazy(() => import('../features/guestregistration/pages/GuestRegistrationPage'));
const HvPage = lazy(() => import('../features/hv/pages/HvPage'));
const InvestorPage = lazy(() => import('../features/investor/pages/InvestorPage'));
import LoginPage from '../features/login/pages/LoginPage';
const MetricsPage = lazy(() => import('../features/metricas/pages/MetricsPage'));
const MetricasEstandarPage = lazy(() => import('../features/metricas/pages/MetricasEstandarPage'));
const ApoyoIncidentePage = lazy(() => import('../features/apoyoincidente/pages/ApoyoIncidentePage'));
const MonitorCopiaPage = lazy(() => import('../features/monitor-copia/pages/MonitorCopiaPage'));
const MonitorPage = lazy(() => import('../features/monitor/pages/MonitorPage'));
const NotificacionesPage = lazy(() => import('../features/notificaciones/pages/NotificacionesPage'));
const PanelAdminPage = lazy(() => import('../features/paneladmin/pages/PanelAdminPage'));
const PujaPage = lazy(() => import('../features/puja/pages/PujaPage'));
const QREscaneoPage = lazy(() => import('../features/qrescaneo/pages/QREscaneoPage'));
const QRGeneradoPage = lazy(() => import('../features/qrgenerado/pages/QRGeneradoPage'));
import RegistroPage from '../features/registro/pages/RegistroPage';
const RateManagementPage = lazy(() => import('../features/ratemanagement/pages/RateManagementPage'));
const ShippingRoutePage = lazy(() => import('../features/shippingroute/pages/ShippingRoutePage'));
const RouteReceiptPage = lazy(() => import('../features/shippingroute/pages/RouteReceiptPage'));
const RoutesPage = lazy(() => import('../features/shippingroute/pages/RoutesPage'));
const TimeLinePage = lazy(() => import('../features/timeline/pages/TimeLinePage'));
const TrakingShipmentPage = lazy(() => import('../features/trackingshipment/pages/TrakingShipmentPage'));
const TenderosPage = lazy(() => import('../features/tenderos/TenderosPage'));

function LegacyReceiptRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={`/app/confirmacionexitosa${search}${hash}`} replace />;
}

function StartRedirect() {
  const session = getSession();
  if (!session) return <Navigate to="/login" replace />;
  const role = String(session.user.role || '').trim().toLowerCase();
  const isAdminProfile = role === 'administrador' || (!role && Boolean(session.user.is_admin));
  return <Navigate to={isAdminProfile ? '/paneladmin' : '/app/home'} replace />;
}

function privateRoute(element: ReactElement, allowedRoles?: string[]) {
  return <ProtectedRoute allowedRoles={allowedRoles}>{element}</ProtectedRoute>;
}

const PARTICIPANT_ROLES = ['remitente', 'transportista', 'receptor'];
const SENDER_ROLES = ['remitente'];
const CARRIER_ROLES = ['transportista'];
const RECIPIENT_ROLES = ['receptor'];
const ADMIN_ROLES = ['administrador'];

export function RootChatbotLayout() {
  return (
    <>
      <Outlet />
      <Chatbot />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <RootChatbotLayout />,
    children: [
      { path: '/', element: <StartRedirect /> },
      { path: '/adjuntos', element: privateRoute(<AdjuntosPage />, PARTICIPANT_ROLES) },
      { path: '/cambioclave', element: privateRoute(<CambioClavePage />, PARTICIPANT_ROLES) },
      { path: '/recuperar-password', element: <RecuperarPasswordPage /> },
      { path: '/confirmacionexitosa', element: <LegacyReceiptRedirect /> },
      { path: '/confirmacionexitosa-acciones', element: privateRoute(<ConfirmacionExitosaAccionesPage />, PARTICIPANT_ROLES) },
      { path: '/confirmacionexitosa-original', element: <LegacyReceiptRedirect /> },
      { path: '/confirmacionrecepcion', element: privateRoute(<ConfirmacionRecepcionPage />, RECIPIENT_ROLES) },
      { path: '/dashboardreceptor', element: privateRoute(<DashBoardReceptorPage />, RECIPIENT_ROLES) },
      { path: '/dashboardremitente', element: privateRoute(<DashBoardRemitentePage />, SENDER_ROLES) },
      { path: '/dashboardtransportista', element: privateRoute(<DashBoardTransportistaPage />, CARRIER_ROLES) },
      { path: '/creacionsolicitudentrega', element: privateRoute(<CreacionSolicitudEntregaPage />, SENDER_ROLES) },
      { path: '/guestregistration', element: <GuestRegistrationPage /> },
      { path: '/hv', element: <HvPage /> },
      { path: '/investor', element: <InvestorPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/monitor-copia', element: privateRoute(<MonitorCopiaPage />, ADMIN_ROLES) },
      { path: '/monitor', element: privateRoute(<MonitorPage />, ADMIN_ROLES) },
      { path: '/metricas', element: privateRoute(<MetricsPage />, ADMIN_ROLES) },
      { path: '/metricas-estandar', element: privateRoute(<MetricasEstandarPage />, ADMIN_ROLES) },
      { path: '/apoyo-incidente', element: privateRoute(<ApoyoIncidentePage />, ADMIN_ROLES) },
      { path: '/notificaciones', element: privateRoute(<NotificacionesPage />, PARTICIPANT_ROLES) },
      { path: '/paneladmin', element: privateRoute(<PanelAdminPage />, ADMIN_ROLES) },
      { path: '/ratemanagement', element: privateRoute(<RateManagementPage />, ADMIN_ROLES) },
      { path: '/puja', element: privateRoute(<PujaPage />, SENDER_ROLES) },
      { path: '/qrescaneo', element: privateRoute(<QREscaneoPage />, PARTICIPANT_ROLES) },
      { path: '/qrgenerado', element: privateRoute(<QRGeneradoPage />, SENDER_ROLES) },
      { path: '/registro', element: <RegistroPage /> },
      { path: '/tenderos', element: <TenderosPage /> },
      { path: '/seguimiento', element: privateRoute(<TrakingShipmentPage />, PARTICIPANT_ROLES), errorElement: <ErrorBoundary /> },
      { path: '/timeline', element: privateRoute(<TimeLinePage />, PARTICIPANT_ROLES) },
      { path: '/cierresesion', element: <CierreSesionPage /> },
      { path: '/app', element: <ProtectedRoute allowedRoles={PARTICIPANT_ROLES}><MainNavigationPage /></ProtectedRoute>, errorElement: <ErrorBoundary />, children: [
        { index: true, element: <Navigate to="/app/home" replace /> },
        { path: 'home', element: <HomeView /> },
        { path: 'buscar', element: <SearchView /> },
        { path: 'chat', element: <ChatView /> },
        { path: 'perfil', element: <ProfileView /> },
        { path: 'configuracion', element: <SettingsView /> },
        { path: 'crear', element: <ProtectedRoute allowedRoles={SENDER_ROLES}><CreateView /></ProtectedRoute> },
        { path: 'logistica-inversa', element: <ProtectedRoute allowedRoles={RECIPIENT_ROLES}><PackagePickupPage /></ProtectedRoute> },
        { path: 'carga-un-viaje', element: <ProtectedRoute allowedRoles={SENDER_ROLES}><CargoSingleTripPage embedded /></ProtectedRoute> },
        { path: 'multiplecargo', element: <ProtectedRoute allowedRoles={SENDER_ROLES}><MultipleCargoPage /></ProtectedRoute> },
        { path: 'ruta', element: <ProtectedRoute allowedRoles={SENDER_ROLES}><ShippingRoutePage /></ProtectedRoute> },
        { path: 'rutas', element: <RoutesPage /> },
        { path: 'ruta-recibo', element: <RouteReceiptPage /> },
        { path: 'pujar-flete', element: <ProtectedRoute allowedRoles={CARRIER_ROLES}><PujarFleteView /></ProtectedRoute> },
        { path: 'pujas', element: <ProtectedRoute allowedRoles={[...SENDER_ROLES, ...RECIPIENT_ROLES]}><PujaView /></ProtectedRoute> },
        { path: 'confirmacionexitosa', element: <ConfirmacionExitosaView /> },
        { path: '*', element: <Navigate to="/app/home" replace /> },
      ] },
      { path: '*', element: <StartRedirect />, errorElement: <ErrorBoundary /> },
    ],
  },
]);
