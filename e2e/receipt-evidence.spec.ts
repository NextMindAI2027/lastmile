import { expect, test, type Page } from '@playwright/test';

import {
  createShipment,
  registerCarrier,
  registerBusinessSender,
  registerRecipient,
} from './fixtures';

const PHOTO_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let sender: Awaited<ReturnType<typeof registerBusinessSender>>;
let recipient: Awaited<ReturnType<typeof registerRecipient>>;
let shipmentId = '';

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  const carrier = await registerCarrier(request);

  const shipment = await createShipment(request, sender.session, {
    destination_email: recipient.email,
  });
  shipmentId = shipment.id;

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Evidencia E2E',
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
    data: {
      observacion: 'Entrega con foto E2E',
      photo_data_urls: [PHOTO_DATA_URL],
    },
  });
  expect(reception.status()).toBe(200);
});

async function openReceiptWithSession(
  page: Page,
  session: Record<string, unknown>,
) {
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

for (const profile of ['remitente', 'receptor'] as const) {
  test(`${profile}: ve y descarga la foto de entrega`, async ({ page }) => {
    const session = profile === 'remitente' ? sender.session : recipient.session;
    await openReceiptWithSession(page, session);

    await expect(page.getByRole('heading', { name: 'Firma y fotografías' })).toBeVisible();
    await dismissRatingReminderIfPresent(page);
    await expect(page.getByText('Foto de entrega')).toBeVisible();
    const photo = page.locator('img[alt="Foto de entrega"]');
    await expect(photo).toBeVisible();
    await expect
      .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);

    const downloadButton = page.locator('.receipt-attachment-download');
    await expect(downloadButton).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await downloadButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^foto_receptor_1\.(png|jpg)$/);
  });
}
