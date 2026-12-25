import { apiFetch } from '../http';
import { API_BASE_URL, getErrorMessage } from './shared';
import type { AuthSession } from './index';

export interface GeoConfig {
  validate_delivery_location: boolean;
  radius_m: number;
}

export interface GeoGeocodeResult {
  address: string;
  display_name: string;
  latitude: number;
  longitude: number;
}

export interface GeoGeofenceResult {
  latitude: number;
  longitude: number;
  radius_m: number;
  address: string | null;
  display_name: string | null;
  polygon: Record<string, unknown>;
}

export interface GeoValidationResult {
  shipment_id: string | null;
  latitude: number;
  longitude: number;
  has_geofence: boolean;
  inside: boolean;
  matching_shipments: string[];
}

export interface ShipmentGeofenceResult {
  shipment_id: string;
  code: string;
  has_geofence: boolean;
  polygon: Record<string, unknown> | null;
}

export interface GeoZoneValidationResult {
  inside: boolean;
  zone_names: string[];
}

export interface GeolocationZoneUser {
  id: string;
  name: string;
  email: string;
  role: string;
  latitude: number | null;
  longitude: number | null;
}

export interface GeolocationZone {
  id: string;
  name: string;
  filename: string;
  department: string;
  city: string;
  geometry_type: string;
  geojson: Record<string, unknown>;
  created_by_id: string | null;
  created_at: string;
  assigned_count: number;
  assigned_users: GeolocationZoneUser[];
}

function authHeaders(session: AuthSession): Record<string, string> {
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function getGeoConfig(session: AuthSession): Promise<GeoConfig> {
  const response = await apiFetch(`${API_BASE_URL}/geo/config`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoConfig;
}

export async function geocodeAddress(
  session: AuthSession,
  address: string,
): Promise<GeoGeocodeResult> {
  const response = await apiFetch(`${API_BASE_URL}/geo/geocode`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoGeocodeResult;
}

export async function validateGeolocationZone(
  session: AuthSession,
  payload: { address: string; department: string; city: string },
): Promise<GeoZoneValidationResult> {
  const response = await apiFetch(`${API_BASE_URL}/geo/validate-zone`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoZoneValidationResult;
}

export async function createGeoGeofence(
  session: AuthSession,
  payload: { address?: string; latitude?: number; longitude?: number; radius_m?: number },
): Promise<GeoGeofenceResult> {
  const response = await apiFetch(`${API_BASE_URL}/geo/geofence`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoGeofenceResult;
}

export async function validateShipmentGeoLocation(
  session: AuthSession,
  shipmentId: string,
  latitude: number,
  longitude: number,
): Promise<GeoValidationResult> {
  return validateGeoLocation(session, { shipment_id: shipmentId, latitude, longitude });
}

export async function validateGeoLocation(
  session: AuthSession,
  payload: { shipment_id?: string | null; latitude: number; longitude: number },
): Promise<GeoValidationResult> {
  const response = await apiFetch(`${API_BASE_URL}/geo/validate`, {
    method: 'POST',
    headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoValidationResult;
}

export async function getShipmentGeofence(
  session: AuthSession,
  shipmentId: string,
): Promise<ShipmentGeofenceResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/geo/shipments/${encodeURIComponent(shipmentId)}/geofence`,
    { headers: authHeaders(session) },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as ShipmentGeofenceResult;
}

export async function createShipmentGeofence(
  session: AuthSession,
  shipmentId: string,
  payload: { address?: string; latitude?: number; longitude?: number; radius_m?: number },
): Promise<GeoGeofenceResult> {
  const response = await apiFetch(
    `${API_BASE_URL}/geo/shipments/${encodeURIComponent(shipmentId)}/geofence`,
    {
      method: 'POST',
      headers: { ...authHeaders(session), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeoGeofenceResult;
}

export async function getGeolocationZones(session: AuthSession): Promise<GeolocationZone[]> {
  const response = await apiFetch(`${API_BASE_URL}/geo/geolocation-zones`, {
    headers: authHeaders(session),
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeolocationZone[];
}

export async function createGeolocationZone(
  session: AuthSession,
  file: File,
  name: string | undefined,
  department: string,
  city: string,
): Promise<GeolocationZone> {
  const form = new FormData();
  form.append('file', file, file.name);
  if (name?.trim()) form.append('name', name.trim());
  form.append('department', department.trim());
  form.append('city', city.trim());
  const response = await apiFetch(`${API_BASE_URL}/geo/geolocation-zones`, {
    method: 'POST',
    headers: authHeaders(session),
    body: form,
  });
  if (!response.ok) throw new Error(await getErrorMessage(response));
  return (await response.json()) as GeolocationZone;
}
