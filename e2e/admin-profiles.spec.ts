import { expect, test, type Page } from '@playwright/test';

const ADMIN_EMAIL = 'e2e-admin@example.com';
const ADMIN_PASSWORD = 'Admin1!Segura';

async function openAdminProfileSelection(page: Page) {
  await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
  await page.goto('/login');
  await page.locator('#email').fill(ADMIN_EMAIL);
  await page.locator('#password').fill(ADMIN_PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page.locator('.profile-selection-card').first()).toBeVisible();
}

async function selectProfile(page: Page, roleLabel: string) {
  const card = page.locator('.profile-selection-card').filter({
    has: page.locator('.profile-selection-meta > span:first-child', {
      hasText: new RegExp(`^${roleLabel}$`),
    }),
  }).last();
  await card.click();
}

test('administrador muestra la vista correspondiente a cada perfil seleccionado', async ({ page }) => {
  const expectations = [
    { role: 'Remitente', path: '/app/home', selector: 'div.dashboard-remitente-page' },
    { role: 'Transportista', path: '/app/home', selector: 'div.dashboard-transportista-page' },
    { role: 'Receptor', path: '/app/home', selector: 'div.dashboard-receptor-page' },
    { role: 'Administrador', path: '/paneladmin', selector: '.panel-admin-page' },
  ] as const;

  for (const item of expectations) {
    await openAdminProfileSelection(page);
    await selectProfile(page, item.role);
    await expect(page).toHaveURL(new RegExp(`${item.path.replace('/', '\/')}$`));
    await expect(page.locator(item.selector)).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Unexpected Application Error');
  }

  await openAdminProfileSelection(page);
  await selectProfile(page, 'Remitente');
  await expect(page).toHaveURL(/\/app\/home$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/app\/home$/);
  await expect(page.locator('div.dashboard-remitente-page')).toBeVisible();
});
