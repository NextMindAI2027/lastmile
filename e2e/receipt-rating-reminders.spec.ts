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
let unratedShipmentId = '';
let ratedShipmentId = '';

async function deliverShipment(request: APIRequestContext) {
  const shipment = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Caja E2E ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  });

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Recordatorio de calificación E2E',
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
    data: { observacion: 'Entrega E2E' },
  });
  expect(reception.status()).toBe(200);

  return shipment;
}

async function rateActor(
  request: APIRequestContext,
  shipmentId: string,
  rater: { access_token: string },
  ratedUserId: string,
) {
  const response = await request.post(`/api/v1/shipments/${shipmentId}/rating`, {
    headers: { Authorization: `Bearer ${rater.access_token}` },
    data: {
      rated_user_id: ratedUserId,
      punctuality: 5,
      package_condition: 5,
      communication: 5,
      comment: 'Calificación E2E',
    },
  });
  expect(response.status()).toBe(201);
}

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  carrier = await registerCarrier(request);

  const unratedShipment = await deliverShipment(request);
  unratedShipmentId = unratedShipment.id;

  const ratedShipment = await deliverShipment(request);
  ratedShipmentId = ratedShipment.id;
  await rateActor(request, ratedShipment.id, recipient.session, sender.session.user.id);
  await rateActor(request, ratedShipment.id, sender.session, carrier.session.user.id);
  await rateActor(request, ratedShipment.id, sender.session, recipient.session.user.id);
});

async function openReceiptWithSession(
  page: Page,
  session: Record<string, unknown>,
  shipmentId: string,
) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, session);
  await page.goto(`/app/confirmacionexitosa?shipmentId=${shipmentId}`);
}

test('remitente: recuerda calificar al transportador y al receptor', async ({ page }) => {
  await openReceiptWithSession(page, sender.session, unratedShipmentId);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('¡No se ha calificado al transportador y el receptor, para este envío!')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Calificar transportista' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Calificar receptor' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Ahora no' }).click();
  await expect(dialog).toHaveCount(0);
});

test('receptor: recuerda calificar al remitente', async ({ page }) => {
  await openReceiptWithSession(page, recipient.session, unratedShipmentId);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('¡No se ha calificado al remitente, para este envío!')).toBeVisible();

  await dialog.getByRole('button', { name: 'Calificar remitente' }).click();
  await expect(page.getByRole('heading', { name: 'Calificar remitente' })).toBeVisible();
});

test('remitente: no recuerda calificaciones ya realizadas', async ({ page }) => {
  await openReceiptWithSession(page, sender.session, ratedShipmentId);
  await expect(page.getByRole('heading', { name: 'Datos del envío' })).toBeVisible();

  await expect(page.locator('.receipt-rating-reminder')).toHaveCount(0);
  await expect(page.getByText('Tu calificación: 5.0 / 5.0')).toHaveCount(2);
});

test('receptor: no recuerda la calificación del remitente si ya la realizó', async ({ page }) => {
  await openReceiptWithSession(page, recipient.session, ratedShipmentId);
  await expect(page.getByRole('heading', { name: 'Datos del envío' })).toBeVisible();

  await expect(page.locator('.receipt-rating-reminder')).toHaveCount(0);
  await expect(page.getByText('Tu calificación: 5.0 / 5.0')).toHaveCount(1);
});
