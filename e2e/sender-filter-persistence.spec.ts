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
let deliveredCode = '';
let enPujaCode = '';

async function deliverShipment(
  request: APIRequestContext,
  shipment: { id: string; code: string },
) {
  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Filtro remitente E2E',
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

  const reception = await request.post(`/api/v1/shipments/${shipment.id}/entregar`, {
    headers: { Authorization: `Bearer ${recipient.session.access_token}` },
    data: { observacion: 'Entrega filtro remitente E2E' },
  });
  expect(reception.status()).toBe(200);
}

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  carrier = await registerCarrier(request);

  const delivered = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Entrega filtro remitente E2E ${Date.now()}`,
  });
  deliveredCode = delivered.code;
  await deliverShipment(request, delivered);

  const enPuja = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Puja filtro remitente E2E ${Date.now()}`,
  });
  enPujaCode = enPuja.code;
});

async function openSenderHome(page: Page) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, sender.session);
  await page.goto('/app/home');
  await expect(page.locator('.packages-section')).toBeVisible();
}

async function dismissRatingReminderIfPresent(page: Page) {
  const reminder = page.locator('.receipt-rating-reminder');
  const appeared = await reminder
    .waitFor({ state: 'visible', timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (!appeared) return;
  await reminder.getByRole('button', { name: 'Ahora no' }).click();
  await expect(reminder).toHaveCount(0);
}

test('remitente conserva el filtro Entregados al cerrar el recibo', async ({ page }) => {
  await openSenderHome(page);

  await page.locator('.nav-pill[data-filter="entregado"]').click();
  const row = page.locator('.packages-table tbody tr').filter({ hasText: deliveredCode });
  await expect(row).toBeVisible();

  await row.locator('button[data-action="Ver Recibo"]').click();
  await expect(page).toHaveURL(/\/app\/confirmacionexitosa\?shipmentId=/);

  await dismissRatingReminderIfPresent(page);
  await page.getByRole('button', { name: 'Cerrar recibo' }).click();
  await expect(page).toHaveURL(/\/app\/home/);

  await expect(page.locator('.nav-pill[data-filter="entregado"]')).toHaveClass(/active/);
  await expect(page.locator('.packages-table tbody tr').filter({ hasText: deliveredCode })).toBeVisible();
});

test('remitente conserva el filtro En Puja al cerrar las pujas', async ({ page }) => {
  await openSenderHome(page);

  await page.locator('.nav-pill[data-filter="puja"]').click();
  const row = page.locator('.packages-table tbody tr').filter({ hasText: enPujaCode });
  await expect(row).toBeVisible();

  await row.locator('button[data-action="Ver Pujas"]').click();
  await expect(page).toHaveURL(/\/app\/pujas/);
  const closeButton = page.locator('#view-pujas').getByRole('button', { name: 'Cerrar pujas' });
  await expect(closeButton).toBeVisible();

  await closeButton.click();
  await expect(page).toHaveURL(/\/app\/home/);

  await expect(page.locator('.nav-pill[data-filter="puja"]')).toHaveClass(/active/);
  await expect(page.locator('.packages-table tbody tr').filter({ hasText: enPujaCode })).toBeVisible();
});
