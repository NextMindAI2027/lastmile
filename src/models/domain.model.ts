/**
 * Tipos de datos derivados de las pantallas y formularios existentes.
 * Los formularios conservan los valores como texto cuando pueden contener
 * formato de presentación (por ejemplo, el valor monetario escrito en pantalla).
 */

export type EntityId = string | number;
export type UserRole = 'remitente' | 'transportista' | 'receptor' | 'administrador';
export type ShipmentCategory = 'transito' | 'pendiente' | 'puja' | 'entregado' | 'alerta';
export type ShipmentStatus =
  | 'creado'
  | 'asignado'
  | 'en_puja'
  | 'en_transito'
  | 'entregado'
  | 'retrasado'
  | 'cancelado';
export type CurrencyCode = 'COP';

export interface Money {
  amount: number;
  currency: CurrencyCode;
}

export interface UserSummary {
  id: EntityId;
  fullName: string;
  role: UserRole;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  initials?: string;
  verified?: boolean;
  rating?: number;
  completedTrips?: number;
}

export interface UserProfile extends UserSummary {
  address?: string;
  city?: string;
  country?: string;
  shipmentCount?: number;
  activeMonths?: number;
}

export interface ProfileFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
}

export interface LoginFormData {
  email: string;
  password: string;
  remember: boolean;
}

export interface RegistrationFormData {
  role: UserRole;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
}

export interface PasswordChangeFormData {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface UserSession {
  accessToken: string;
  user: UserProfile;
  expiresAt: string;
  remember: boolean;
}

export interface PackageDimensionsCm {
  length: number;
  width: number;
  height: number;
}

export interface ShipmentEndpoint {
  address: string;
  contactName?: string;
  contactPhone?: string;
}

/** Solicitud normalizada para lectura y persistencia de un envío. */
export interface ShipmentRequest {
  description: string;
  weightKg: number;
  dimensions?: PackageDimensionsCm;
  declaredValue: Money;
  origin: ShipmentEndpoint;
  destination: ShipmentEndpoint;
  deliveryDate?: string;
}

/** Valores capturados por CreacionSolicitudEntregaPage. */
export interface ShipmentRequestFormData {
  description: string;
  weightKg: string;
  dimensions?: { length: string; width: string; height: string };
  declaredValue: string;
  originAddress: string;
  originContact?: string;
  originPhone?: string;
  destinationAddress: string;
  destinationContact?: string;
  destinationPhone?: string;
  deliveryDate?: string;
}

export interface Shipment {
  id: EntityId;
  code: string;
  request: ShipmentRequest;
  status: ShipmentStatus;
  category: ShipmentCategory;
  sender: UserSummary;
  recipient?: UserSummary;
  carrier?: UserSummary;
  assignedAt?: string;
  createdAt: string;
  updatedAt?: string;
  progressPercent?: number;
  price?: Money;
  bidCount?: number;
  favorite?: boolean;
}

/** Campos usados por las tarjetas de envíos y paneles de seguimiento. */
export interface ShipmentListItemViewModel {
  id: EntityId;
  code: string;
  category: ShipmentCategory;
  route: [originCity: string, destinationCity: string];
  statusLabel: string;
  description: string;
  progressPercent: number;
  progressLabel: string;
  lastActivityLabel: string;
  transportLabel: string;
  priceLabel: string;
  recipientName?: string;
  recipientInitials?: string;
  carrierName?: string;
  carrierInitials?: string;
  actions: ShipmentCardAction[];
}

export type ShipmentCardActionIcon =
  | 'timeline' | 'map' | 'file' | 'star' | 'eye' | 'info'
  | 'chat' | 'phone' | 'alert' | 'edit' | 'qr';

export interface ShipmentCardAction {
  label: string;
  icon: ShipmentCardActionIcon;
  primary: boolean;
}

export interface ShipmentSearchFilters {
  query: string;
  category?: ShipmentCategory | 'all';
  sort?: 'default' | 'title-asc' | 'title-desc' | 'progress-desc' | 'progress-asc';
  favoritesOnly?: boolean;
}

export type BidStatus = 'pendiente' | 'aceptada' | 'rechazada' | 'retirada';

export interface FreightBidFormData {
  freightValue: string;
  deliveryTime: string;
  deliveryDate: string;
  insurance: boolean;
  gpsTracking: boolean;
  expressDelivery: boolean;
  message?: string;
}

export interface FreightBid extends FreightBidFormData {
  id: EntityId;
  shipmentId: EntityId;
  carrier: UserSummary;
  amount: Money;
  status: BidStatus;
  createdAt: string;
}

export type AttachmentKind = 'image' | 'document' | 'video' | 'other';

export interface ShipmentAttachment {
  id: EntityId;
  shipmentId?: EntityId;
  messageId?: EntityId;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  url?: string;
  uploadedAt: string;
}

export interface AttachmentFormData {
  files: File[];
  observations?: string;
}

export type MessageSender = UserRole | 'sistema' | 'own';

export interface ChatMessage {
  id: EntityId;
  conversationId: EntityId;
  senderId?: EntityId;
  senderRole: MessageSender;
  senderName: string;
  text: string;
  sentAt: string;
  readAt?: string;
  attachments: ShipmentAttachment[];
}

export interface ChatConversation {
  id: EntityId;
  shipmentId: EntityId;
  shipmentCode: string;
  participants: UserSummary[];
  messages: ChatMessage[];
  unreadCount: number;
  lastMessageAt?: string;
  searchQuery?: string;
}

export interface DeliveryChecklist {
  packagingIntact: boolean;
  declaredWeightMatches: boolean;
  securitySealsIntact: boolean;
  contentsMatchRequest: boolean;
}

export interface DeliveryReceiptFormData {
  shipmentId: EntityId;
  checklist: DeliveryChecklist;
  observations?: string;
  packagePhoto?: File;
  recipientSignatureDataUrl?: string;
}

export interface DeliveryReceipt {
  id: EntityId;
  shipmentId: EntityId;
  recipientId: EntityId;
  checklist: DeliveryChecklist;
  observations?: string;
  photo?: ShipmentAttachment;
  signatureDataUrl?: string;
  receivedAt: string;
  blockchainTransactionId?: string;
}

export interface ShipmentRatingFormData {
  shipmentId: EntityId;
  carrierId: EntityId;
  punctuality: number;
  packageCondition: number;
  communication: number;
  comment: string;
}

export type NotificationType = 'package' | 'bid' | 'blockchain' | 'signature' | 'system';

export interface AppNotification {
  id: EntityId;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  shipmentId?: EntityId;
}

export type QrCodePurpose = 'assignment' | 'pickup' | 'delivery' | 'sharing' | 'lookup';

export interface ShipmentQrCode {
  id: EntityId;
  shipmentId?: EntityId;
  purpose: QrCodePurpose;
  payload: string;
  url?: string;
  createdAt: string;
  expiresAt?: string;
  scannedAt?: string;
}

export interface QrScanHistoryEntry {
  id: EntityId;
  qrCodeId: EntityId;
  shipmentId?: EntityId;
  shipmentCode?: string;
  purpose: QrCodePurpose;
  scannedAt: string;
  scannedBy?: UserSummary;
  location?: string;
  result: 'valid' | 'invalid' | 'expired';
}

export interface WalletTransaction {
  id: EntityId;
  type: 'deposit' | 'withdrawal' | 'shipment_payment' | 'refund';
  amount: Money;
  status: 'pending' | 'confirmed' | 'failed';
  description: string;
  createdAt: string;
  shipmentId?: EntityId;
  blockchainTransactionId?: string;
}

export interface WalletAccount {
  id: EntityId;
  ownerId: EntityId;
  address?: string;
  balance: Money;
  transactions: WalletTransaction[];
}

export interface TransactionConfirmation {
  id: EntityId;
  shipmentId: EntityId;
  payerId: EntityId;
  payeeId: EntityId;
  amount: Money;
  fee?: Money;
  status: 'pending' | 'confirmed' | 'rejected';
  authenticationMethod?: 'fingerprint' | 'face' | 'wallet';
  createdAt: string;
  confirmedAt?: string;
  blockchainTransactionId?: string;
}

export interface ShipmentTimelineEvent {
  id: EntityId;
  shipmentId: EntityId;
  status: ShipmentStatus;
  title: string;
  description?: string;
  observation?: string;
  location?: string;
  actor?: UserSummary;
  occurredAt: string;
  blockchainTransactionId?: string;
}

export type CapturedPhotoType = 'general' | 'damage' | 'label' | 'seal';

export interface ShipmentPhotoFormData {
  shipmentId: EntityId;
  type: CapturedPhotoType;
  file: File;
  observations?: string;
  capturedAt: string;
  location?: string;
}

export interface DashboardSummary {
  totalShipments: number;
  shipmentsInTransit: number;
  shipmentsDelivered: number;
  shipmentsPending: number;
  activeBids: number;
  unreadNotifications: number;
  unreadMessages: number;
}

export interface AdminDashboardSummary extends DashboardSummary {
  totalUsers: number;
  activeTransporters: number;
  totalTransactions: number;
  latestBlockNumber?: number;
  chartSeries?: Array<{ label: string; value: number }>;
}

/** Agregado de entidades que consumen las pantallas actuales. */
export interface ApplicationDataModel {
  users: UserProfile[];
  session?: UserSession;
  currentUser?: UserProfile;
  shipments: Shipment[];
  bids: FreightBid[];
  conversations: ChatConversation[];
  attachments: ShipmentAttachment[];
  deliveryReceipts: DeliveryReceipt[];
  ratings: ShipmentRatingFormData[];
  notifications: AppNotification[];
  qrCodes: ShipmentQrCode[];
  qrScanHistory: QrScanHistoryEntry[];
  wallets: WalletAccount[];
  transactions: TransactionConfirmation[];
  timelineEvents: ShipmentTimelineEvent[];
}
