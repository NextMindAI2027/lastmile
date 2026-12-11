import { lazy, type ReactElement } from 'react';
import { Navigate, createBrowserRouter, useLocation } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';
import ProtectedRoute from './ProtectedRoute';
import { getSession } from '../services/auth';
import MainNavigationPage from '../features/mainnavigation/pages/MainNavigationPage';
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
const CargoSingleTripPage = lazy(() => import('../features/cargosingletrip/pages/CargoSingleTripPage'));
const MultipleCargoPage = lazy(() => import('../features/multiplecargo/pages/MultipleCargoPage'));
const ChatPage = lazy(() => import('../features/chat/pages/ChatPage'));
import CierreSesionPage from '../features/cierresesion/pages/CierreSesionPage';
const CompartirQRPage = lazy(() => import('../features/compartirqr/pages/CompartirQRPage'));
const ConfirmacionExitosaAccionesPage = lazy(() => import('../features/confirmacionexitosaacciones/pages/ConfirmacionExitosaAccionesPage'));
const ConfirmacionRecepcionPage = lazy(() => import('../features/confirmacionrecepcion/pages/ConfirmacionRecepcionPage'));
const ConfirmacionTransaccionPage = lazy(() => import('../features/confirmaciontransaccion/pages/ConfirmacionTransaccionPage'));
const CreacionSolicitudEntregaPage = lazy(() => import('../features/creacionsolicitudentrega/pages/CreacionSolicitudEntregaPage'));
const DashBoardReceptorPage = lazy(() => import('../features/dashboardreceptor/pages/DashBoardReceptorPage'));
const DashBoardRemitentePage = lazy(() => import('../features/dashboardremitente/pages/DashBoardRemitentePage'));
const DashBoardTransportistaPage = lazy(() => import('../features/dashboardtransportista/pages/DashBoardTransportistaPage'));
const DiagramasecuenciaPage = lazy(() => import('../features/diagramasecuencia/pages/DiagramasecuenciaPage'));
const GetInfoQRPage = lazy(() => import('../features/getinfoqr/pages/GetInfoQRPage'));
const GetPicturePage = lazy(() => import('../features/getpicture/pages/GetPicturePage'));
const GridEnviosPage = lazy(() => import('../features/gridenvios/pages/GridEnviosPage'));
const GuestRegistrationPage = lazy(() => import('../features/guestregistration/pages/GuestRegistrationPage'));
import LoginPage from '../features/login/pages/LoginPage';
const MetricsPage = lazy(() => import('../features/metricas/pages/MetricsPage'));
const MetricasEstandarPage = lazy(() => import('../features/metricas/pages/MetricasEstandarPage'));
const ApoyoIncidentePage = lazy(() => import('../features/apoyoincidente/pages/ApoyoIncidentePage'));
const MonitorCopiaPage = lazy(() => import('../features/monitor-copia/pages/MonitorCopiaPage'));
const MonitorPage = lazy(() => import('../features/monitor/pages/MonitorPage'));
const NavegacionDualDemoPage = lazy(() => import('../features/navegacion-dual-demo/pages/NavegacionDualDemoPage'));
const NotificacionesPage = lazy(() => import('../features/notificaciones/pages/NotificacionesPage'));
const PanelAdminPage = lazy(() => import('../features/paneladmin/pages/PanelAdminPage'));
const PresentacionPage = lazy(() => import('../features/presentacion/pages/PresentacionPage'));
const PujaPage = lazy(() => import('../features/puja/pages/PujaPage'));
const QRAsignacionPage = lazy(() => import('../features/qrasignacion/pages/QRAsignacionPage'));
const QREscaneoPage = lazy(() => import('../features/qrescaneo/pages/QREscaneoPage'));
const QRGeneradoPage = lazy(() => import('../features/qrgenerado/pages/QRGeneradoPage'));
const QRRecogidaPage = lazy(() => import('../features/qrrecogida/pages/QRRecogidaPage'));
import RegistroPage from '../features/registro/pages/RegistroPage';
const RateManagementPage = lazy(() => import('../features/ratemanagement/pages/RateManagementPage'));
const ShippingRoutePage = lazy(() => import('../features/shippingroute/pages/ShippingRoutePage'));
const RouteReceiptPage = lazy(() => import('../features/shippingroute/pages/RouteReceiptPage'));
const RoutesPage = lazy(() => import('../features/shippingroute/pages/RoutesPage'));
const TimeLinePage = lazy(() => import('../features/timeline/pages/TimeLinePage'));
const TomarFotografiasPage = lazy(() => import('../features/tomarfotografias/pages/TomarFotografiasPage'));
const TrakingShipmentPage = lazy(() => import('../features/trackingshipment/pages/TrakingShipmentPage'));
const VrificacionBlockChainPage = lazy(() => import('../features/vrificacionblockchain/pages/VrificacionBlockChainPage'));
const WalletPage = lazy(() => import('../features/wallet/pages/WalletPage'));

function LegacyReceiptRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={`/app/confirmacionexitosa${search}${hash}`} replace />;
}

function StartRedirect() {
  const session = getSession();
  if (!session) return <Navigate to="/login" replace />;
  const isAdmin = Boolean(session.user.is_admin) || session.user.role === 'administrador';
  return <Navigate to={isAdmin ? '/paneladmin' : '/app/home'} replace />;
}

function privateRoute(element: ReactElement, allowedRoles?: string[]) {
  return <ProtectedRoute allowedRoles={allowedRoles}>{element}</ProtectedRoute>;
}

export const router = createBrowserRouter([
  { path: '/', element: <StartRedirect /> },
  { path: '/layout-principal', element: <Navigate to="/dashboardremitente" replace /> },
  { path: '/adjuntos', element: privateRoute(<AdjuntosPage />) },
  { path: '/cambioclave', element: privateRoute(<CambioClavePage />) },
  { path: '/chat', element: privateRoute(<ChatPage />) },
  { path: '/compartirqr', element: <CompartirQRPage /> },
  { path: '/confirmacionexitosa', element: <LegacyReceiptRedirect /> },
  { path: '/confirmacionexitosa-acciones', element: privateRoute(<ConfirmacionExitosaAccionesPage />) },
  { path: '/confirmacionexitosa-original', element: <LegacyReceiptRedirect /> },
  { path: '/confirmacionrecepcion', element: privateRoute(<ConfirmacionRecepcionPage />) },
  { path: '/confirmaciontransaccion', element: <ConfirmacionTransaccionPage /> },
  { path: '/dashboardreceptor', element: privateRoute(<DashBoardReceptorPage />) },
  { path: '/dashboardremitente', element: privateRoute(<DashBoardRemitentePage />) },
  { path: '/dashboardtransportista', element: privateRoute(<DashBoardTransportistaPage />) },
  { path: '/creacionsolicitudentrega', element: privateRoute(<CreacionSolicitudEntregaPage />, ['remitente']) },
  { path: '/diagramasecuencia', element: <DiagramasecuenciaPage /> },
  { path: '/getinfoqr', element: <GetInfoQRPage /> },
  { path: '/getpicture', element: privateRoute(<GetPicturePage />) },
  { path: '/gridenvios', element: privateRoute(<GridEnviosPage />) },
  { path: '/guestregistration', element: <GuestRegistrationPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/monitor-copia', element: privateRoute(<MonitorCopiaPage />, ['administrador']) },
  { path: '/monitor', element: privateRoute(<MonitorPage />, ['administrador']) },
  { path: '/metricas', element: privateRoute(<MetricsPage />, ['administrador']) },
  { path: '/metricas-estandar', element: privateRoute(<MetricasEstandarPage />, ['administrador']) },
  { path: '/apoyo-incidente', element: privateRoute(<ApoyoIncidentePage />) },
  { path: '/navegacion-dual-demo', element: <NavegacionDualDemoPage /> },
  { path: '/notificaciones', element: privateRoute(<NotificacionesPage />) },
  { path: '/paneladmin', element: privateRoute(<PanelAdminPage />, ['administrador']) },
  { path: '/ratemanagement', element: privateRoute(<RateManagementPage />, ['administrador']) },
  { path: '/presentacion', element: <PresentacionPage /> },
  { path: '/puja', element: privateRoute(<PujaPage />) },
  { path: '/pujarflete', element: <Navigate to="/app/home" replace /> },
  { path: '/qrasignacion', element: <QRAsignacionPage /> },
  { path: '/qrescaneo', element: privateRoute(<QREscaneoPage />) },
  { path: '/qrgenerado', element: privateRoute(<QRGeneradoPage />) },
  { path: '/qrrecogida', element: privateRoute(<QRRecogidaPage />) },
  { path: '/registro', element: <RegistroPage /> },
  { path: '/seguimiento', element: <TrakingShipmentPage />, errorElement: <ErrorBoundary /> },
  { path: '/timeline', element: privateRoute(<TimeLinePage />) },
  { path: '/tomarfotografias', element: privateRoute(<TomarFotografiasPage />) },
  { path: '/vrificacionblockchain', element: <VrificacionBlockChainPage /> },
  { path: '/wallet', element: privateRoute(<WalletPage />) },
  { path: '/cierresesion', element: <CierreSesionPage /> },
  { path: '/app', element: <ProtectedRoute><MainNavigationPage /></ProtectedRoute>, errorElement: <ErrorBoundary />, children: [
    { index: true, element: <Navigate to="/app/home" replace /> },
    { path: 'home', element: <HomeView /> },
    { path: 'buscar', element: <SearchView /> },
    { path: 'chat', element: <ChatView /> },
    { path: 'perfil', element: <ProfileView /> },
    { path: 'configuracion', element: <SettingsView /> },
    { path: 'crear', element: <ProtectedRoute allowedRoles={['remitente']}><CreateView /></ProtectedRoute> },
    { path: 'carga-un-viaje', element: <CargoSingleTripPage embedded /> },
    { path: 'multiplecargo', element: <MultipleCargoPage /> },
    { path: 'ruta', element: <ShippingRoutePage /> },
    { path: 'rutas', element: <RoutesPage /> },
    { path: 'ruta-recibo', element: <RouteReceiptPage /> },
    { path: 'pujar-flete', element: <PujarFleteView /> },
    { path: 'pujas', element: <PujaView /> },
    { path: 'confirmacionexitosa', element: <ConfirmacionExitosaView /> },
    { path: '*', element: <Navigate to="/app/home" replace /> },
  ] },
  { path: '*', element: <StartRedirect />, errorElement: <ErrorBoundary /> },
]);
