import type { ShipmentSearchFilters } from '../../../models/domain.model';
import type { MyBid, VisibleShipment } from '../../../services/auth';

export type MainNavigationSection = 'home' | 'search' | 'create' | 'chat' | 'profile' | 'routes';

export interface MainNavigationViewModel {
  readonly page: 'mainnavigation';
  activeSection: MainNavigationSection;
  shipmentFilters: ShipmentSearchFilters;
  unreadMessageCount: number;
}

export type ShellNavMode = 'sender-home' | 'receptor-home' | 'generic';

export type ShellNavPill = {
  key: string;
  label: string;
  emoji: string;
};

export type ShellShipmentCategory = 'puja' | 'pendiente' | 'transito' | 'entregado' | 'alerta';

export type ShellChatShipment = {
  id: string;
  code: string;
  route: [string, string];
  status: string;
  rawStatus: string;
  category: ShellShipmentCategory;
  senderId: string;
  recipientId: string | null;
  carrierId: string | null;
  receptor: string;
  receptorInitials: string;
  remitente: string;
  remitenteInitials: string;
  transportista: string;
  transportistaInitials: string;
};

export type ShellShipmentContext = {
  shipmentId?: string;
  canClose?: boolean;
  code?: string;
  origin?: string;
  destination?: string;
  transport?: string;
  weight?: string;
  description?: string;
  declaredValue?: string;
  currency?: string;
  deliveryAt?: string | null;
  mode?: 'pickup' | 'delivery' | 'return' | 'return-delivery';
  readOnly?: boolean;
  recipientName?: string;
  carrierName?: string;
  status?: string;
  createdAt?: string;
  suggestedDeliveryAt?: string | null;
  actualDeliveryAt?: string | null;
  pickupDeliverySeconds?: number | null;
  deliveryDelaySeconds?: number | null;
  timelineEvents?: import('../../../services/auth').ShipmentStatusHistoryItem[];
};

export type ShellBidsPanelState =
  | { kind: 'qr'; title: string; shipment: ShellShipmentContext }
  | { kind: 'scan'; title: string; shipment: ShellShipmentContext }
  | { kind: 'reverse-pickup'; title: string; shipment: ShellShipmentContext }
  | { kind: 'incident'; title: string; shipment: ShellShipmentContext };

export type ShellPickupModalState =
  | { profile: 'receptor'; status: 'loading' | 'error' | 'ready'; shipments: VisibleShipment[] }
  | { profile: 'transportista'; status: 'loading' | 'error' | 'ready'; bids: MyBid[] };
