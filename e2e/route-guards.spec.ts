import { expect, test, type Page } from '@playwright/test';

import {
  registerBusinessSender,
  registerCarrier,
  registerRecipient,
} from './fixtures';

let sender: Awaited<ReturnType<typeof registerBusinessSender>>;
let carrier: Awaited<ReturnType<typeof registerCarrier>>;
let recipient: Awaited<ReturnType<typeof registerRecipient>>;

async function openWithSession(
  page: Page,
  session: Record<string, unknown>,
  path: string,
) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, session);
  await page.goto(path);
}

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  carrier = await registerCarrier(request);
  recipient = await registerRecipient(request);
});

test('las demos públicas y las rutas privadas no exponen contenido sin sesión', async ({ page }) => {
  for (const path of ['/compartirqr', '/presentacion', '/qrasignacion', '/qrescaneo']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test('remitente accede a sus rutas y no a las de otros roles', async ({ page }) => {
  await openWithSession(page, sender.session, '/dashboardremitente');
  await expect(page).toHaveURL(/\/dashboardremitente$/);
  await expect(page.locator('div.dashboard-remitente-page')).toBeVisible();

  await page.goto('/dashboardtransportista');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-remitente-page')).toBeVisible();

  await page.goto('/paneladmin');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-remitente-page')).toBeVisible();
});

test('transportista accede a sus rutas y no a las de otros roles', async ({ page }) => {
  await openWithSession(page, carrier.session, '/dashboardtransportista');
  await expect(page).toHaveURL(/\/dashboardtransportista$/);
  await expect(page.locator('div.dashboard-transportista-page')).toBeVisible();

  await page.goto('/dashboardremitente');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-transportista-page')).toBeVisible();

  await page.goto('/paneladmin');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-transportista-page')).toBeVisible();
});

test('receptor accede a sus rutas y no a las de otros roles', async ({ page }) => {
  await openWithSession(page, recipient.session, '/dashboardreceptor');
  await expect(page).toHaveURL(/\/dashboardreceptor$/);
  await expect(page.locator('div.dashboard-receptor-page')).toBeVisible();

  await page.goto('/dashboardremitente');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-receptor-page')).toBeVisible();

  await page.goto('/puja');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-receptor-page')).toBeVisible();
});
