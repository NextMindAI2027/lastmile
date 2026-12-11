import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import {
  createShipment,
  registerBusinessSender,
  registerCarrier,
  registerRecipient,
} from './fixtures';

let sender: Awaited<ReturnType<typeof registerBusinessSender>>;
let recipient: Awaited<ReturnType<typeof registerRecipient>>;
let carrier: Awaited<ReturnType<typeof registerCarrier>>;
let shipmentCode = '';

async function createInTransitShipment(request: APIRequestContext) {
  const shipment = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Sin QR en tránsito E2E ${Date.now()}`,
  });
  shipmentCode = shipment.code;

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Sin QR en tránsito E2E',
      servicios: ['carga'],
    },
  });
  expect(bid.status()).toBe(201);
  const bidData = await bid.json();

  const accepted = await request.post(`/api/v1/bids/${bidData.id}/accept`, {
    headers: { Authorization: `Bearer ${sender.session.access_token}` },
  });
  expect(accepted.status()).toBe(200);

  const pickup = await request.post(`/api/v1/shipments/${shipment.id}/recoger`, {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      code: shipment.code,
      carrier_id: carrier.session.user.id,
    },
  });
  expect(pickup.status()).toBe(200);
}

async function openDashboard(page: Page, session: Record<string, unknown>) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, session);
  await page.goto('/app/home');
}

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  carrier = await registerCarrier(request);
  await createInTransitShipment(request);
});

test('remitente: un envío EN TRÁNSITO no muestra Ver QR', async ({ page }) => {
  await openDashboard(page, sender.session);
  await expect(page.locator('.dashboard-remitente-page')).toBeVisible();

  await page.locator('.nav-pill[data-filter="transito"]').click();
  const row = page.locator('.packages-table tbody tr').filter({ hasText: shipmentCode });
  await expect(row).toBeVisible();
  await expect(row.getByText('EN TRÁNSITO')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Ver QR', exact: true })).toHaveCount(0);
});

test('transportista: un envío EN TRÁNSITO no muestra Ver QR', async ({ page }) => {
  await openDashboard(page, carrier.session);
  await expect(page.locator('.dashboard-transportista-page')).toBeVisible();

  const row = page.locator('#myBidsSection .packages-table tbody tr').filter({ hasText: shipmentCode });
  await expect(row).toBeVisible();
  await expect(row.getByText('EN TRÁNSITO')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Ver QR', exact: true })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Entregar', exact: true })).toBeVisible();
});

test('receptor: un envío EN TRÁNSITO no muestra Ver QR', async ({ page }) => {
  await openDashboard(page, recipient.session);
  await expect(page.locator('.dashboard-receptor-page')).toBeVisible();

  const row = page.locator('.receptor-packages-table tbody tr').filter({ hasText: shipmentCode });
  await expect(row).toBeVisible();
  await expect(row.getByText('EN TRÁNSITO')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Ver QR', exact: true })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Recibir', exact: true })).toBeVisible();
});
