import { expect, type APIRequestContext } from '@playwright/test';

export const PASSWORD = 'Actual1!Segura';
export const NEW_PASSWORD = 'Nueva2#Segura';
const AUTH_RATE_LIMIT_WAIT_MS = 61_000;

async function postRegistration(
  request: APIRequestContext,
  data: Record<string, unknown>,
) {
  let response = await request.post('/api/v1/auth/register', { data });
  if (response.status() === 429) {
    await new Promise(resolve => setTimeout(resolve, AUTH_RATE_LIMIT_WAIT_MS));
    response = await request.post('/api/v1/auth/register', { data });
  }
  return response;
}

export function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.floor(Math.random() * 10_000)}@example.com`;
}

export function uniquePhone(): string {
  return `3${String(Date.now()).slice(-9)}`;
}

export function registrationPayload(
  email: string,
  phone: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    full_name: 'Usuario E2E',
    email,
    phone,
    company: 'Pruebas E2E',
    address: 'Calle 1 # 2-3',
    role: 'remitente',
    usage_type: 'personal',
    account_type: 'freemium',
    city_id: 'BOG',
    password: PASSWORD,
    terms_accepted: true,
    registration_location: { latitude: 4.6, longitude: -74.0 },
    ...overrides,
  };
}

export async function registerUser(request: APIRequestContext) {
  const email = uniqueEmail();
  const phone = uniquePhone();
  const response = await postRegistration(request, registrationPayload(email, phone));
  expect(response.status()).toBe(201);
  const session = await response.json();
  return { email, phone, session };
}

export async function registerRecipient(request: APIRequestContext) {
  const email = uniqueEmail();
  const phone = uniquePhone();
  const response = await postRegistration(
    request,
    registrationPayload(email, phone, { role: 'receptor' }),
  );
  expect(response.status()).toBe(201);
  const session = await response.json();
  return { email, phone, session };
}

export async function registerBusinessSender(request: APIRequestContext) {
  const email = uniqueEmail();
  const phone = uniquePhone();
  const response = await postRegistration(
    request,
    registrationPayload(email, phone, {
      role: 'remitente',
      usage_type: 'empresarial',
      account_type: 'premium',
      company: 'Empresa E2E',
    }),
  );
  expect(response.status()).toBe(201);
  const session = await response.json();
  return { email, phone, session };
}

export async function registerCarrier(request: APIRequestContext) {
  const email = uniqueEmail();
  const phone = uniquePhone();
  const letters = Array.from(
    { length: 3 },
    () => String.fromCharCode(65 + Math.floor(Math.random() * 26)),
  ).join('');
  const plate = `${letters}${Math.floor(100 + Math.random() * 900)}`;
  const response = await postRegistration(
    request,
    registrationPayload(email, phone, {
      role: 'transportista',
      vehicles: [
        {
          vehicle_type: 'camioneta',
          plate,
          capacity_kg: 500,
          model: '2020',
          driver: {
            name: 'Conductor E2E',
            document: '123456789',
            phone,
            license: 'LIC-E2E-123',
          },
        },
      ],
    }),
  );
  expect(response.status()).toBe(201);
  const session = await response.json();
  return { email, phone, plate, session };
}

export function compactUuid(uuid: string): string {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function createShipment(
  request: APIRequestContext,
  session: { access_token: string },
  overrides: Record<string, unknown> = {},
) {
  const response = await request.post('/api/v1/shipments', {
    headers: { Authorization: `Bearer ${session.access_token}` },
    data: {
      description: 'Caja E2E',
      weight_kg: 1.5,
      origin_address: 'Calle 1 # 2-3, Bogotá',
      destination_address: 'Calle 4 # 5-6, Bogotá',
      origin_contact: 'Remitente E2E',
      origin_phone: '3001234567',
      destination_contact: 'Destino E2E',
      destination_phone: '3007654321',
      declared_value: 250000,
      declared_value_currency: 'COP',
      payment_timing: 'contra_entrega',
      payment_method: 'efectivo',
      ...overrides,
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}
