import fs from 'node:fs';

import { expect, test } from '@playwright/test';
// @ts-expect-error qrcode-generator no publica tipos en el paquete
import qrcode from 'qrcode-generator';

import {
  PASSWORD,
  createShipment,
  registerCarrier,
  registerRecipient,
  registerUser,
} from './fixtures';

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 4.6521, longitude: -74.0512 },
});

test('recipient rejects a package and the sender receives the return QR', async ({
  page,
  request,
}, testInfo) => {
  const sender = await registerUser(request);
  const senderSession = sender.session;
  const recipient = await registerRecipient(request);
  const carrier = await registerCarrier(request);
  const shipment = await createShipment(request, senderSession, {
    destination_email: recipient.email,
  });

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Devolución E2E',
      servicios: ['carga'],
    },
  });
  expect(bid.status()).toBe(201);
  const bidData = await bid.json();

  const accepted = await request.post(`/api/v1/bids/${bidData.id}/accept`, {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(accepted.status()).toBe(200);

  const pickup = await request.post(`/api/v1/shipments/${shipment.id}/recoger`, {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: { code: shipment.code, carrier_id: carrier.session.user.id },
  });
  expect(pickup.status()).toBe(200);

  await page.goto('/login');
  await page.locator('#email').fill(recipient.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await page.locator('button.mini-btn.primary').filter({ hasText: 'Recibir' }).first().click();
  await expect(page.locator('#galleryInput')).toBeAttached();

  const payload = JSON.stringify({
    tipo: 'EC1_ENTREGA',
    envio: { id: shipment.id, codigo: shipment.code },
    transportador: {
      id: carrier.session.user.id,
      nombre: 'Transportador E2E',
    },
    receptor: { nombre: 'Destino E2E' },
    fecha_entrega: new Date().toISOString(),
  });
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  const dataUrl = qr.createDataURL(8, 4);
  const qrPath = testInfo.outputPath('delivery-return.gif');
  fs.writeFileSync(qrPath, Buffer.from(dataUrl.split(',')[1], 'base64'));

  await page.locator('#galleryInput').setInputFiles(qrPath);
  await expect(page).toHaveURL(/confirmacionrecepcion/, { timeout: 15000 });

  await page.locator('#rejectBtn').click();
  await expect(page.locator('#returnModal')).toBeVisible();
  await expect(page.locator('#returnModal')).toContainText('Puntos de verificación no marcados');
  await expect(page.locator('#returnModal')).toContainText('El empaque está en buen estado');

  await page.locator('#returnComment').fill('El empaque llegó roto y sin sellos.');
  const returnResponse = page.waitForResponse(
    response =>
      response.url().includes('/devolucion') &&
      response.request().method() === 'POST',
  );
  await page.locator('#returnConfirmBtn').click();

  const response = await returnResponse;
  expect(response.status()).toBe(200);
  expect((await response.json()).status).toBe('DEVOLUCION');

  const visible = await request.get('/api/v1/shipments/visible', {
    headers: { Authorization: `Bearer ${recipient.session.access_token}` },
  });
  expect(visible.status()).toBe(200);
  const rows = await visible.json();
  const updated = rows.find((item: { id: string }) => item.id === shipment.id);
  expect(updated?.status).toBe('DEVOLUCION');

  const transitList = await request.get('/api/v1/shipments/visible?status=EN_TRANSITO', {
    headers: { Authorization: `Bearer ${recipient.session.access_token}` },
  });
  expect(transitList.status()).toBe(200);
  const transitRows = await transitList.json();
  const returnedInTransit = transitRows.find((item: { id: string }) => item.id === shipment.id);
  expect(returnedInTransit?.status).toBe('DEVOLUCION');

  const notifications = await request.get('/api/v1/notifications', {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(notifications.status()).toBe(200);
  const feed = await notifications.json();
  const returnItem = feed.items.find(
    (item: { shipment_id?: string; title?: string }) =>
      item.shipment_id === shipment.id &&
      String(item.title || '').toLowerCase().includes('devolución'),
  );
  expect(returnItem).toBeTruthy();
  expect(returnItem.description).toContain('El empaque llegó roto y sin sellos.');

  await expect(page).toHaveURL(/\/app\/home/, { timeout: 10000 });

  const returnQrResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/devolucion-qr') &&
      response.request().method() === 'POST',
  );
  await page.locator('button.return-btn:visible').first().click();
  const returnQrResponse = await returnQrResponsePromise;
  expect(returnQrResponse.status()).toBe(200);
  const returnQrData = await returnQrResponse.json();
  await expect(page.locator('#returnQrCode')).toBeVisible();
  await expect(page.locator('#returnQrLocation')).toContainText('4.652');
  await expect(page.locator('#returnQrGeneratedAt')).not.toBeEmpty();
  await expect(page.locator('#returnQrDone')).toHaveText('VALIDAR LA DEVOLUCIÓN DEL PAQUETE');
  await expect(page.locator('#returnQrDone')).toHaveClass(/primary/);
  await page.locator('#returnQrDone').click();
  await expect(page.locator('#returnWarningMessage')).toHaveText(
    'No se ha aceptado la devolución por parte del transportador, el envío continuará en estado DEVOLUCIÓN',
  );
  await expect(page.locator('#returnQrOverlay')).toHaveCount(0);
  await page.locator('#returnWarningAccept').click();

  const returnQr = qrcode(0, 'M');
  returnQr.addData(returnQrData.payload);
  returnQr.make();
  const returnQrDataUrl = returnQr.createDataURL(8, 4);
  const returnQrPath = testInfo.outputPath('return-qr.gif');
  fs.writeFileSync(returnQrPath, Buffer.from(returnQrDataUrl.split(',')[1], 'base64'));

  await page.evaluate(() => window.localStorage.clear());
  await page.goto('/login');
  await page.locator('#email').fill(carrier.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await page.locator('button.return-accept-btn:visible').first().click();
  await expect(page.locator('#galleryInput')).toBeAttached();

  const acceptResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/aceptar-devolucion') &&
      response.request().method() === 'POST',
  );
  await page.locator('#galleryInput').setInputFiles(returnQrPath);

  const acceptResponse = await acceptResponsePromise;
  expect(acceptResponse.status()).toBe(200);
  expect((await acceptResponse.json()).status).toBe('DEVOLUCION_EN_TRANSITO');

  const carrierVisible = await request.get('/api/v1/shipments/visible', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
  });
  expect(carrierVisible.status()).toBe(200);
  const carrierRows = await carrierVisible.json();
  const acceptedReturn = carrierRows.find((item: { id: string }) => item.id === shipment.id);
  expect(acceptedReturn?.status).toBe('DEVOLUCION_EN_TRANSITO');

  await expect(page.locator('button.return-delivery-btn:visible')).toBeVisible({ timeout: 12000 });
  const deliveryQrResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/devolucion-entrega-qr') &&
      response.request().method() === 'POST',
  );
  await page.locator('button.return-delivery-btn:visible').first().click();
  const deliveryQrResponse = await deliveryQrResponsePromise;
  expect(deliveryQrResponse.status()).toBe(200);
  const deliveryQrData = await deliveryQrResponse.json();
  await expect(page.locator('#returnQrCode')).toBeVisible();
  await expect(page.locator('#returnQrLocation')).toContainText('4.652');
  await expect(page.locator('#returnQrGeneratedAt')).not.toBeEmpty();
  await expect(page.locator('#returnQrDone')).toHaveText('VALIDAR ENTREGA DEVOLUCIÓN');
  await expect(page.locator('#returnQrDone')).toHaveClass(/primary/);

  const deliveryQr = qrcode(0, 'M');
  deliveryQr.addData(deliveryQrData.payload);
  deliveryQr.make();
  const deliveryQrDataUrl = deliveryQr.createDataURL(8, 4);
  const deliveryQrPath = testInfo.outputPath('return-delivery-qr.gif');
  fs.writeFileSync(deliveryQrPath, Buffer.from(deliveryQrDataUrl.split(',')[1], 'base64'));

  await page.locator('#returnQrDone').click();
  await expect(page.locator('#deliveryNotCompletedMessage')).toHaveText(
    'No se ha recibido la devolución por parte del remitente, valide que el remitente lea el QR para recibir la devolución.',
  );
  await page.locator('#deliveryNotCompletedAccept').click();

  await page.evaluate(() => window.localStorage.clear());
  await page.goto('/login');
  await page.locator('#email').fill(sender.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await expect(page.locator('button[data-action="Recibir Devolución"]:visible')).toBeVisible({
    timeout: 12000,
  });
  await page.locator('button[data-action="Recibir Devolución"]:visible').first().click();
  await expect(page.locator('#galleryInput')).toBeAttached();

  const receiveResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/recibir-devolucion') &&
      response.request().method() === 'POST',
  );
  await page.locator('#galleryInput').setInputFiles(deliveryQrPath);

  const receiveResponse = await receiveResponsePromise;
  expect(receiveResponse.status()).toBe(200);
  expect((await receiveResponse.json()).status).toBe('DEVOLUCION_RECIBIDA');

  const senderVisible = await request.get('/api/v1/shipments/visible', {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(senderVisible.status()).toBe(200);
  const senderRows = await senderVisible.json();
  const receivedReturn = senderRows.find((item: { id: string }) => item.id === shipment.id);
  expect(receivedReturn?.status).toBe('DEVOLUCION_RECIBIDA');

  await expect(page.locator('button[data-action="Cerrar Envío"]:visible')).toBeVisible({
    timeout: 12000,
  });
  await page.locator('button[data-action="Cerrar Envío"]:visible').first().click();
  await expect(page.locator('#closeShipmentBtn')).toBeVisible();

  const closeResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/cerrar') &&
      response.request().method() === 'POST',
  );
  await page.locator('#closeShipmentBtn').click();

  const closeResponse = await closeResponsePromise;
  expect(closeResponse.status()).toBe(200);
  expect((await closeResponse.json()).status).toBe('CERRADO');

  const closedVisible = await request.get('/api/v1/shipments/visible?include_closed=true', {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(closedVisible.status()).toBe(200);
  const closedRows = await closedVisible.json();
  const closedReturn = closedRows.find((item: { id: string }) => item.id === shipment.id);
  expect(closedReturn?.status).toBe('CERRADO');
});
