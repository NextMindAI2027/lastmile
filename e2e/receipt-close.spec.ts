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
let shipmentId = '';

async function deliverShipment(request: APIRequestContext) {
  const shipment = await createShipment(request, sender.session, {
    destination_email: recipient.email,
  });

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Cierre de recibo E2E',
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
    data: { observacion: 'Entrega para cierre de recibo E2E' },
  });
  expect(reception.status()).toBe(200);

  shipmentId = shipment.id;
}

async function openReceiptWithSession(page: Page, session: Record<string, unknown>) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, session);
  await page.goto(`/app/confirmacionexitosa?shipmentId=${shipmentId}`);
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

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  carrier = await registerCarrier(request);
  await deliverShipment(request);
});

async function deliveryChatMessage(request: APIRequestContext, accessToken: string) {
  const response = await request.get(`/api/v1/shipments/${shipmentId}/messages`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(response.status()).toBe(200);
  const messages = await response.json() as Array<{ body?: string; author_id?: string }>;
  return messages.find(message => message.body?.includes('/app/confirmacionexitosa?shipmentId='));
}

test('la entrega publica en el chat la hora y el enlace al recibo', async ({ request }) => {
  for (const session of [sender.session, carrier.session, recipient.session]) {
    const message = await deliveryChatMessage(request, session.access_token);
    expect(message).toBeTruthy();
    expect(message?.body).toContain('fue entregado el');
    expect(message?.body).toContain('(hora Colombia)');
    expect(message?.body).toContain(`/app/confirmacionexitosa?shipmentId=${shipmentId}`);
    expect(message?.author_id).toBe(carrier.session.user.id);
  }
});

test('el chat muestra el enlace al recibo como enlace navegable', async ({ page }) => {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, recipient.session);
  await page.goto(`/app/chat?shipment=${shipmentId}`);

  const link = page.locator('.chat-message-link').filter({
    hasText: `/app/confirmacionexitosa?shipmentId=${shipmentId}`,
  });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', `/app/confirmacionexitosa?shipmentId=${shipmentId}`);
});

for (const profile of ['remitente', 'transportista', 'receptor'] as const) {
  test(`${profile}: cierra el recibo desde receipt-hero`, async ({ page }) => {
    const session = profile === 'remitente'
      ? sender.session
      : profile === 'transportista'
        ? carrier.session
        : recipient.session;

    await openReceiptWithSession(page, session);
    await expect(page.getByRole('heading', { name: /^Paquete #/ })).toBeVisible();
    await dismissRatingReminderIfPresent(page);

    const closeButton = page.locator('.receipt-hero').getByRole('button', { name: 'Cerrar recibo' });
    await expect(closeButton).toBeVisible();
    await expect(closeButton).toHaveAttribute('type', 'button');

    await closeButton.click();
    await expect(page).toHaveURL(/\/app\/home$/);
  });
}
