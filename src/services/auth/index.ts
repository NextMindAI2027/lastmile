import { IsDobleOptIn } from '../../app/parameters';
import { apiFetch } from '../http';
import { SESSION_KEY, clearStoredSession } from '../session';
import { API_BASE_URL, getErrorMessage } from './shared';


export type UserRole = 'remitente' | 'transportista' | 'receptor' | 'administrador';
export type UsageType = 'personal' | 'empresarial';
export type CarrierVehicleType =
  | 'camioneta'
  | 'camion'
  | 'tractomula'
  | 'furgon'
  | 'moto'
  | 'van'
  | 'otro';

export interface CarrierVehicleCrewMember {
  name: string;
  document: string;
  phone: string;
  license?: string | null;
}

export interface CarrierVehicleInput {
  vehicle_type: CarrierVehicleType;
  plate: string;
  capacity_kg: number;
  model: string;
  driver?: CarrierVehicleCrewMember | null;
  helper?: CarrierVehicleCrewMember | null;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  is_admin?: boolean;
  usage_type: UsageType;
  account_type_id?: number;
  account_type?: 'Freemium' | 'Premium';
  is_verified?: boolean;
  islocal?: boolean;
  requires_email_validation?: boolean;
}

export interface AuthSession {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  expires_at?: number;
  user: AuthenticatedUser;
  requires_profile_selection?: false;
  circulo_confianza_message?: string | null;
}

export interface ProfileOption {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  usage_type: UsageType;
  account_type_id?: number;
  account_type?: 'Freemium' | 'Premium';
  company: string;
}

export interface ProfileSelectionChallenge {
  requires_profile_selection: true;
  selection_token: string;
  profiles: ProfileOption[];
  token_type: 'bearer';
  expires_in: number;
}

export type LoginResult = AuthSession | ProfileSelectionChallenge;

export function isProfileSelectionChallenge(result: LoginResult): result is ProfileSelectionChallenge {
  return result.requires_profile_selection === true;
}

export interface RegistrationLocationInput {
  latitude: number;
  longitude: number;
  accuracy_m?: number | null;
  captured_at?: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  role: Exclude<UserRole, 'administrador'>;
  usage_type: UsageType;
  account_type: 'freemium' | 'premium';
  city_id?: string;
  password: string;
  terms_accepted: boolean;
  photo_data_url?: string;
  vehicles?: CarrierVehicleInput[];
  /** Ubicación GPS capturada al momento del registro. */
  registration_location: RegistrationLocationInput;
  /** Correo del usuario que generó el QR de invitación. */
  referral_email?: string;
  /** Confirma el registro cuando la dirección no está dentro de una zona local. */
  confirm_outside_zone?: boolean;
}

export interface RegistrationPolicy {
  is_guest: boolean;
}

export const GUEST_INVITATION_REQUIRED_MESSAGE =
  'El registro está disponible solo mediante una invitación válida.';

export const REGISTRATION_OUTSIDE_ZONE_MESSAGE =
  'La dirección suministrada no esta dentro de una zona local identificada (Círculo de Confianza), Envío Fácil no opera para direcciones que no esten dentro de las zonas locales identificadas. ¿Desea resgistrarse de todos modos?';

export interface ShipmentAddressInput {
  country_code: 'CO';
  department: string;
  city: string;
  address_line: string;
}

export interface CarrierOption {
  id: string;
  name: string;
  company: string;
  city: string;
  rating_avg: number;
  rating_count: number;
}

export type ShipmentServiceType = 'ESTANDAR' | 'LOGISTICA_INVERSA';

export interface ShipmentCreatePayload {
  service_type?: ShipmentServiceType;
  description: string;
  cargo_nature?: 'Paquetería' | 'Carga Pesada';
  weight_kg: number;
  distancia_km?: number | null;
  declared_value?: number | null;
  declared_value_currency?: string;
  origin_address: string;
  origin_address_data?: ShipmentAddressInput;
  origin_contact?: string;
  origin_phone?: string;
  destination_address: string;
  destination_address_data?: ShipmentAddressInput;
  destination_contact?: string;
  destination_phone?: string;
  destination_email?: string;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  destination_accuracy_m?: number | null;
  dimension_length_cm?: number | null;
  dimension_width_cm?: number | null;
  dimension_height_cm?: number | null;
  delivery_date?: string | null;
  delivery_datetime?: string | null;
  payment_timing?: 'contra_entrega' | 'pago_recogida';
  payment_method?: 'efectivo' | 'transferencia';
  payment_provider?: 'nequi' | 'daviplata' | 'otros' | null;
  payment_observation?: string;
  preferred_carrier_id?: string | null;
  confirm_outside_trust_circle?: boolean;
}

export type ShipmentAttachmentKind = 'remision' | 'factura' | 'nota_credito' | 'otro' | 'firma' | 'firma_recogida' | 'foto' | 'foto_recogida';
export type ShipmentUploadKind = 'remision' | 'factura' | 'nota_credito' | 'otro';

export interface ShipmentAttachmentUpload {
  kind: ShipmentUploadKind;
  file: File;
  document_number?: string;
  physical_document?: boolean;
}

export interface ShipmentAttachment {
  id: string;
  shipment_id: string;
  kind: ShipmentAttachmentKind;
  original_name: string;
  stored_name: string;
  file_path: string;
  content_type: string;
  document_number: string;
  physical_document: boolean;
  size_bytes: number;
  created_at: string;
}

export interface VisibleShipment {
  id: string;
  code: string;
  status: string;
  service_type?: ShipmentServiceType;
  origin: string;
  destination: string;
  sender_id: string;
  recipient_id: string | null;
  carrier_id: string | null;
  carrier_name?: string | null;
  preferred_carrier_id?: string | null;
  sender_name: string;
  sender_email?: string | null;
  recipient_name: string;
  recipient_email?: string | null;
  recipient_not_registered?: boolean;
  cargo_nature?: 'Paquetería' | 'Carga Pesada' | null;
  third_party_recipient_name?: string | null;
  third_party_recipient_document?: string | null;
  third_party_recipient_phone?: string | null;
  third_party_recipient_relationship?: string | null;
  description: string;
  weight_kg: number;
  distancia_km?: string | null;
  declared_value?: string | null;
  declared_value_currency?: string | null;
  accepted_value?: string | number | null;
  suggested_delivery_at?: string | null;
  estimated_delivery_at?: string | null;
  estimated_route_seconds?: number | null;
  actual_delivery_at?: string | null;
  pickup_delivery_seconds?: number | null;
  delivery_delay_seconds?: number | null;
  picked_up_at?: string | null;
  pickup_note?: string | null;
  pickup_latitude?: string | number | null;
  pickup_longitude?: string | number | null;
  pickup_accuracy_m?: string | number | null;
  pickup_evidence_at?: string | null;
  pickup_validated_at?: string | null;
  payment_timing?: string | null;
  payment_method?: string | null;
  payment_provider?: string | null;
  my_rating?: number | null;
  created_at: string;
  idempotent_replay?: boolean;
}

export interface MyBid {
  id: string;
  shipment_id: string;
  shipment_code: string;
  service_type?: ShipmentServiceType;
  origin: string;
  destination: string;
  sender_name: string;
  sender_email?: string | null;
  amount: string;
  currency: string;
  status: string;
  shipment_status: string;
  tiempo_entrega: string;
  shipment_suggested_delivery_at?: string | null;
  note: string;
  created_at: string;
  shipment_created_at: string;
}

export interface BidCreatePayload {
  shipment_id: string;
  monto: number;
  moneda: string;
  tiempo_entrega: string;
  nota: string;
  servicios: string[];
}

export interface BidOut {
  id: string;
  shipment_id: string;
  shipment_code: string | null;
  monto: string;
  moneda: string;
  estado: string;
  tiempo_entrega: string;
  servicios: string[];
  nota: string;
  created_at: string;
}


export const SESSION_STARTED_AT_KEY = 'entrega-chain.session-started-at';
export const LOGOUT_SUMMARY_KEY = 'entrega-chain.logout-summary';

function markSessionStarted(): void {
  sessionStorage.setItem(SESSION_STARTED_AT_KEY, new Date().toISOString());
}

function storeSession(session: AuthSession): void {
  const expiresAt = Date.now() + Math.max(0, Number(session.expires_in) || 0) * 1000;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at: expiresAt }));
  markSessionStarted();
}

export async function login(email: string, password: string): Promise<LoginResult> {
  const response = await apiFetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const result = (await response.json()) as LoginResult;
  if (!isProfileSelectionChallenge(result)) {
    storeSession(result);
  }
  return result;
}

export async function selectProfile(selectionToken: string, profileId: string): Promise<AuthSession> {
  const response = await apiFetch(`${API_BASE_URL}/auth/select-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selection_token: selectionToken, profile_id: profileId }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const session = (await response.json()) as AuthSession;
  storeSession(session);
  return session;
}

export async function changePassword(
  session: AuthSession,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  const response = await apiFetch(`${API_BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as { message: string };
}

export async function validatePasswordResetToken(token: string): Promise<boolean> {
  const params = new URLSearchParams({ token });
  const response = await apiFetch(
    `${API_BASE_URL}/auth/reset-password/validate?${params.toString()}`,
  );
  if (!response.ok) return false;
  const body = (await response.json()) as { valid?: boolean };
  return body.valid === true;
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
}

export async function logout(session: AuthSession): Promise<void> {
  try {
    await apiFetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
  } catch {
    // El cierre local debe continuar aunque el servidor no responda.
  }
}

export async function getRegistrationPolicy(): Promise<RegistrationPolicy> {
  const response = await apiFetch(`${API_BASE_URL}/auth/registration-policy`);
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as RegistrationPolicy;
}

export async function registerAccount(data: RegisterRequest): Promise<AuthSession> {
  const response = await apiFetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const session = (await response.json()) as AuthSession;
  const requiresValidation = session.user.requires_email_validation ?? IsDobleOptIn;
  if (requiresValidation) clearStoredSession();
  else storeSession(session);
  return session;
}

export function getSession(): AuthSession | null {
  const serialized = sessionStorage.getItem(SESSION_KEY);
  if (!serialized) return null;
  try {
    const session = JSON.parse(serialized) as AuthSession;
    const expiresAt = Number(session.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      clearStoredSession();
      return null;
    }
    return session;
  } catch {
    clearStoredSession();
    return null;
  }
}

export function clearSession(): void {
  clearStoredSession();
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone: string;
  company: string;
  address: string;
  city: string;
  country: string;
  city_id: string;
  usage_type: UsageType;
  islocal?: boolean;
  account_type_id: number;
  account_type: 'Freemium' | 'Premium';
  role: UserRole;
  rating_avg: number;
  rating_count: number;
  photo_url?: string | null;
  created_at: string;
  shipments_count: number;
}

export async function getMyProfile(session: AuthSession): Promise<UserProfile> {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as UserProfile;
}

export async function getMyProfilePhoto(session: AuthSession): Promise<string | null> {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile/photo`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function updateMyProfile(
  session: AuthSession,
  changes: {
    name?: string;
    phone?: string;
    company?: string;
    address?: string;
    city_id?: string;
    photo_data_url?: string;
  },
): Promise<UserProfile> {
  const response = await apiFetch(`${API_BASE_URL}/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(changes),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  const profile = (await response.json()) as UserProfile;
  // Refleja el nuevo nombre en la sesión para el encabezado del menú.
  const current = getSession();
  if (current) {
    current.user.name = profile.name;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(current));
  }
  return profile;
}


export * from './shipments';
export * from './admin';
export * from './charges';
export * from './adminSettings';
export * from './shippingRoutes';
export * from './support';
export * from './chatbot';
export * from './userRates';
export * from './geo';
