import { expect, test, type APIRequestContext } from '@playwright/test';

import {
  createShipment,
  registerUser,
  registrationPayload,
  uniquePhone,
} from './fixtures';

function authHeaders(session: { access_token: string }) {
  return { Authorization: `Bearer ${session.access_token}` };
}

async function registerDirectoryCarrier(
  request: APIRequestContext,
  referralEmail?: string,
) {
  const email = `e2e-preferred-${Date.now()}-${Math.floor(Math.random() * 10_000)}@enviofacil.co`;
  const phone = uniquePhone();
  const letters = Array.from(
    { length: 3 },
    () => String.fromCharCode(65 + Math.floor(Math.random() * 26)),
  ).join('');
  const response = await request.post('/api/v1/auth/register', {
    data: registrationPayload(email, phone, {
      role: 'transportista',
      full_name: 'Transportador Directorio',
      company: 'Transportes E2E',
      ...(referralEmail ? { referral_email: referralEmail } : {}),
      vehicles: [
        {
          vehicle_type: 'camioneta',
          plate: `${letters}${Math.floor(100 + Math.random() * 900)}`,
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
  });
  expect(response.status()).toBe(201);
  return response.json() as Promise<{ access_token: string; user: { id: string } }>;
}

test('preferred carrier restricts bidding to the selected carrier', async ({ request }) => {
  const { email: senderEmail, session: senderSession } = await registerUser(request);
  const preferredSession = await registerDirectoryCarrier(request, senderEmail);
  const otherSession = await registerDirectoryCarrier(request);

  const directory = await request.get('/api/v1/shipments/carriers', {
    headers: authHeaders(senderSession),
  });
  expect(directory.status()).toBe(200);
  const carrierOptions = await directory.json() as Array<{ id: string }>;
  expect(carrierOptions.some(carrier => carrier.id === preferredSession.user.id)).toBe(true);
  expect(carrierOptions.some(carrier => carrier.id === otherSession.user.id)).toBe(false);

  const shipment = await createShipment(request, senderSession, {
    preferred_carrier_id: preferredSession.user.id,
  });
  expect(shipment.status).toBe('EN_PUJA');

  const otherAvailable = await request.get('/api/v1/shipments/available', {
    headers: authHeaders(otherSession),
  });
  expect(otherAvailable.status()).toBe(200);
  const otherRows = await otherAvailable.json() as Array<{ id: string }>;
  expect(otherRows.some(row => row.id === shipment.id)).toBe(false);

  const preferredAvailable = await request.get('/api/v1/shipments/available', {
    headers: authHeaders(preferredSession),
  });
  expect(preferredAvailable.status()).toBe(200);
  const preferredRows = await preferredAvailable.json() as Array<{ id: string }>;
  expect(preferredRows.some(row => row.id === shipment.id)).toBe(true);

  const bidPayload = {
    shipment_id: shipment.id,
    monto: 150000,
    moneda: 'COP',
    tiempo_entrega: '2 horas',
    nota: '',
    servicios: [],
  };

  const blocked = await request.post('/api/v1/bids', {
    headers: authHeaders(otherSession),
    data: bidPayload,
  });
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).detail).toContain('preferente');

  const allowed = await request.post('/api/v1/bids', {
    headers: authHeaders(preferredSession),
    data: bidPayload,
  });
  expect(allowed.status()).toBe(201);
});
