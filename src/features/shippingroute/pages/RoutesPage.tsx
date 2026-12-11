import { getSession } from '../../../services/auth';
import CarrierRoutesPage from './CarrierRoutesPage';
import ReceiverRoutesPage from './ReceiverRoutesPage';
import ShippingRouteListPage from './ShippingRouteListPage';

export default function RoutesPage() {
  const role = String(getSession()?.user?.role || '').trim().toLowerCase();
  if (role === 'transportista') return <CarrierRoutesPage />;
  if (role === 'receptor' || role === 'destinatario') return <ReceiverRoutesPage />;
  return <ShippingRouteListPage />;
}
