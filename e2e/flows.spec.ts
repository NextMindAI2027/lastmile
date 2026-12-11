import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import {
  PASSWORD,
  createShipment,
  registerCarrier,
  registerUser,
} from './fixtures';

test('protected routes redirect unauthenticated users to login', async ({ page }) => {
  await page.goto('/paneladmin');

  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('#email')).toBeVisible();
});

test('dashboard, create view and settings load after login', async ({ page, request }) => {
  const { email } = await registerUser(request);

  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();

  await expect(page).toHaveURL(/\/app\/home/);
  await expect(page.locator('#mainNavLogout')).toBeVisible();

  await page.goto('/app/crear');
  await expect(page.locator('#view-create')).toBeVisible();
  await expect(page.locator('label[for="description"]')).toBeVisible();

  await page.goto('/app/configuracion');
  await expect(page.locator('.settings-component')).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);

  await page.goto('/qrasignacion');
  await expect(page.locator('.qr-asignacion-page')).toBeVisible();
});

test('shipment creation, attachment upload and visible listing work end to end', async ({ request }) => {
  const { session } = await registerUser(request);
  const headers = { Authorization: `Bearer ${session.access_token}` };
  const shipment = await createShipment(request, session);
  expect(shipment.id).toBeTruthy();

  const visible = await request.get('/api/v1/shipments/visible', { headers });
  expect(visible.status()).toBe(200);
  const shipments = await visible.json();
  expect(shipments.some((item: { id: string }) => item.id === shipment.id)).toBe(true);

  const upload = await request.post(`/api/v1/shipments/${shipment.id}/attachments`, {
    headers,
    multipart: {
      kind: 'remision',
      document_number: 'E2E123',
      file: {
        name: 'e2e-remision.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n% E2E\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'),
      },
    },
  });
  expect(upload.status()).toBe(201);
  const attachment = await upload.json();
  const storedPath = path.join('assets', 'documents', attachment.stored_name);
  fs.rmSync(storedPath, { force: true });
});

test('sender can receive and accept a carrier bid', async ({ request }) => {
  const { session: senderSession } = await registerUser(request);
  const { session: carrierSession } = await registerCarrier(request);
  const shipment = await createShipment(request, senderSession);

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrierSession.access_token}` },
    data: {
      shipment_id: shipment.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Puja E2E',
      servicios: ['carga'],
    },
  });
  expect(bid.status()).toBe(201);
  const bidData = await bid.json();

  const accepted = await request.post(`/api/v1/bids/${bidData.id}/accept`, {
    headers: { Authorization: `Bearer ${senderSession.access_token}` },
  });
  expect(accepted.status()).toBe(200);
  const acceptedData = await accepted.json();
  expect(acceptedData.estado).toBe('ACEPTADA');

  for (const session of [senderSession, carrierSession]) {
    const messages = await request.get(`/api/v1/shipments/${shipment.id}/messages`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    expect(messages.status()).toBe(200);
    const bodies = ((await messages.json()) as { body: string }[]).map(item => item.body);
    expect(bodies).toContain('Se ha asignado el transportador al envío');
  }
});
