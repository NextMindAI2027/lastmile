import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  createShipment,
  issuePickupToken,
  registerBusinessSender,
  registerCarrier,
  registerRecipient,
} from './fixtures';

const ADMIN_EMAIL = 'e2e-admin@example.com';
const ADMIN_PASSWORD = 'Admin1!Segura';

async function loginAdminAs(page: Page, roleLabel: string) {
  await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
  await page.goto('/login');
  await page.locator('#email').fill(ADMIN_EMAIL);
  await page.locator('#password').fill(ADMIN_PASSWORD);
  await page.locator('#submitBtn').click();
  const card = page.locator('.profile-selection-card').filter({
    has: page.locator('.profile-selection-meta > span:first-child', {
      hasText: new RegExp(`^${roleLabel}$`),
    }),
  }).last();
  await card.click();
  await page.waitForTimeout(800);
}

test('admin puede ejecutar los flujos operativos de los perfiles seleccionados', async ({ page, request }) => {
  const sender = await registerBusinessSender(request);
  const carrier = await registerCarrier(request);
  const recipient = await registerRecipient(request);

  const available = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Admin disponible ${Date.now()}-${Math.random()}`,
  });
  const transit = await createShipment(request, sender.session, {
    destination_email: recipient.email,
    description: `Admin tránsito ${Date.now()}-${Math.random()}`,
  });

  const bid = await request.post('/api/v1/bids', {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: {
      shipment_id: transit.id,
      monto: 100000,
      moneda: 'COP',
      tiempo_entrega: '2 horas',
      nota: 'Preparar tránsito',
      servicios: ['carga'],
    },
  });
  expect(bid.status()).toBe(201);
  const bidData = await bid.json();
  const accepted = await request.post(`/api/v1/bids/${bidData.id}/accept`, {
    headers: { Authorization: `Bearer ${sender.session.access_token}` },
  });
  expect(accepted.status()).toBe(200);
  const pickupToken = await issuePickupToken(request, sender.session, transit.id);
  const picked = await request.post(`/api/v1/shipments/${transit.id}/recoger`, {
    headers: { Authorization: `Bearer ${carrier.session.access_token}` },
    data: { code: transit.code, token: pickupToken, carrier_id: carrier.session.user.id },
  });
  expect(picked.status()).toBe(200);

  await loginAdminAs(page, 'Remitente');
  await expect(page.locator('div.dashboard-remitente-page')).toBeVisible();
  await page.goto('/app/crear');
  await expect(page.locator('#view-create')).toBeVisible();

  await loginAdminAs(page, 'Transportista');
  await expect(page.locator('div.dashboard-transportista-page')).toBeVisible();
  await page.locator('[data-list-order="shipments"]').click();
  const availableRow = page.locator('#availableTableBody tr').filter({ hasText: available.code }).first();
  await expect(availableRow).toBeVisible({ timeout: 10000 });
  await availableRow.locator('[data-action="Pujar"]').click();
  await expect(page).toHaveURL(/\/app\/pujar-flete$/);
  await expect(page.locator('#view-pujar-flete')).toBeVisible();

  await loginAdminAs(page, 'Receptor');
  await expect(page.locator('div.dashboard-receptor-page')).toBeVisible();
  const transitRow = page.locator('.receptor-packages-table tbody tr').filter({ hasText: transit.code }).first();
  await expect(transitRow).toBeVisible({ timeout: 10000 });
  await transitRow.getByRole('button', { name: 'Recibir', exact: true }).click();
  await expect(page.locator('#bidsPanel')).toBeVisible();
  await expect(page.locator('#bidsPanel')).not.toHaveAttribute('hidden');
});
