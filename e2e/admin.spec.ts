import { expect, test } from '@playwright/test';

const ADMIN_EMAIL = 'e2e-admin@example.com';
const ADMIN_PASSWORD = 'Admin1!Segura';

test('seeded administrator can open the admin panel', async ({ page, request }) => {
  const login = await request.post('/api/v1/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(login.status()).toBe(200);
  const challenge = await login.json();
  expect(challenge.requires_profile_selection).toBe(true);

  const adminProfile = challenge.profiles.find(
    (profile: { role: string }) => profile.role === 'administrador',
  );
  expect(adminProfile).toBeTruthy();

  const selected = await request.post('/api/v1/auth/select-profile', {
    data: {
      selection_token: challenge.selection_token,
      profile_id: adminProfile.id,
    },
  });
  expect(selected.status()).toBe(200);
  const session = await selected.json();
  const expiresAt = Date.now() + 60 * 60 * 1000;

  await page.addInitScript(
    ({ key, value }) => {
      sessionStorage.setItem(key, JSON.stringify(value));
    },
    {
      key: 'entrega-chain.session',
      value: { ...session, expires_at: expiresAt },
    },
  );
  await page.goto('/paneladmin');

  await expect(page.locator('.panel-admin-page')).toBeVisible();
  await expect(page.locator('#adminPageTitle')).toBeVisible();
  await expect(page.locator('#panelAdminFooter')).toBeVisible();
  await expect(page.locator('#panelAdminFooter')).toContainText('Todos los derechos reservados');
  await expect(page.locator('#panelAdminFooter .panel-admin-nextmind-logo svg')).toBeVisible();
  const mainOverflow = await page.locator('.panel-admin-page .main').evaluate(
    element => getComputedStyle(element).overflowY,
  );
  expect(mainOverflow).toBe('auto');
  await expect(page.locator('.brand-nextmind-logo svg')).toBeVisible();
  await expect(page.locator('.brand-envio')).toHaveText('Envío');
  await expect(page.locator('.brand-facil')).toHaveText('Fácil');
  const brandLogoHeight = await page.locator('.brand-nextmind-logo svg').evaluate(
    element => parseFloat(getComputedStyle(element).height),
  );
  expect(brandLogoHeight).toBeGreaterThan(31);
  const footerLogoHeight = await page.locator('#panelAdminFooter .panel-admin-nextmind-logo svg').evaluate(
    element => parseFloat(getComputedStyle(element).height),
  );
  expect(footerLogoHeight).toBeGreaterThan(30);

  await page.goto('/app/home');
  await expect(page).toHaveURL(/\/paneladmin/);
  await expect(page.locator('.panel-admin-page')).toBeVisible();
  await expect(page.locator('#mainNavLogout')).toHaveCount(0);
});
