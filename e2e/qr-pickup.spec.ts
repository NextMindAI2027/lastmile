import fs from 'node:fs';

import { expect, test } from '@playwright/test';
// @ts-expect-error qrcode-generator no publica tipos en el paquete
import qrcode from 'qrcode-generator';

import {
  PASSWORD,
  compactUuid,
  createShipment,
  issuePickupToken,
  registerCarrier,
  registerUser,
} from './fixtures';

test('carrier QR pickup confirms the shipment transition', async ({ page, request }, testInfo) => {
  const { session: senderSession } = await registerUser(request);
  const carrier = await registerCarrier(request);
  const shipment = await createShipment(request, senderSession);

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'QR pickup E2E',
      servicios: ['carga'],
    },
  });
  expect(bid.status()).toBe(201);
  const bidData = await bid.json();

  const accepted = await request.post(`/api/v1/bids/${bidData.id}/accept`, {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(accepted.status()).toBe(200);

  await page.goto('/login');
  await page.locator('#email').fill(carrier.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  const pickupToken = await issuePickupToken(request, senderSession, shipment.id);
  const payload = `EC1.R.${shipment.code}.${compactUuid(shipment.id)}.${compactUuid(
    carrier.session.user.id,
  )}?k=${encodeURIComponent(pickupToken)}&lat=4.6&lng=-74.0&acc=10`;
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  const dataUrl = qr.createDataURL(8, 4);
  const qrPath = testInfo.outputPath('pickup.gif');
  fs.writeFileSync(qrPath, Buffer.from(dataUrl.split(',')[1], 'base64'));

  await page.goto('/qrescaneo');
  const pickupResponse = page.waitForResponse(
    response =>
      response.url().includes('/recoger') &&
      response.request().method() === 'POST',
  );
  await page.locator('#galleryInput').setInputFiles(qrPath);

  const response = await pickupResponse;
  expect(response.status()).toBe(200);

  const visible = await request.get('/api/v1/shipments/visible', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
  });
  expect(visible.status()).toBe(200);
  const rows = await visible.json();
  const updated = rows.find((item: { id: string }) => item.id === shipment.id);
  expect(updated?.status).toBe('EN_TRANSITO');
});
