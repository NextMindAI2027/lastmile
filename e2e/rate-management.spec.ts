import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const ADMIN_EMAIL = 'e2e-admin@example.com';
const ADMIN_PASSWORD = 'Admin1!Segura';

async function adminSession(request: APIRequestContext) {
  const login = await request.post('/api/v1/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(login.status()).toBe(200);
  const challenge = await login.json();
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
  return selected.json();
}

async function openRatePanel(page: Page, session: Record<string, unknown>) {
  await page.addInitScript(
    ({ key, value }) => {
      sessionStorage.setItem(key, JSON.stringify(value));
    },
    {
      key: 'entrega-chain.session',
      value: { ...session, expires_at: Date.now() + 60 * 60 * 1000 },
    },
  );
  await page.goto('/ratemanagement');
  await expect(page.locator('.rm-page')).toBeVisible();
}

test('la configuración de tarifas persiste en el backend', async ({ page, request }) => {
  const session = await adminSession(request);
  const token = String(session.access_token);
  const headers = { Authorization: `Bearer ${token}` };
  const originalResponse = await request.get('/api/v1/admin/rates', { headers });
  expect(originalResponse.status()).toBe(200);
  const original = await originalResponse.json();
  const testName = `Tarifa E2E ${Date.now()}`;

  try {
    await openRatePanel(page, session);

    await page.locator('.rm-context-banner button').click();
    const modal = page.locator('.rm-overlay');
    await expect(modal).toBeVisible();
    await modal.locator('#rm-form-name').fill(testName);
    await modal.locator('#rm-form-value').fill('3.21');
    await modal.locator('#rm-form-desc').fill('Tarifa creada por la prueba E2E');
    await modal.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.locator('.rm-toast')).toContainText('Tarifa creada');

    const persistedName = async () => {
      const response = await request.get('/api/v1/admin/rates', { headers });
      expect(response.status()).toBe(200);
      const body = await response.json();
      const names = Object.values(body.state?.data ?? {}).flatMap(
        (accounts: unknown) => Object.values(accounts as Record<string, unknown>),
      ).flatMap(
        (categories: unknown) => Object.values(categories as Record<string, unknown>),
      ).flatMap(
        (tariffs: unknown) => (tariffs as Array<{ name?: string }>).map(tariff => tariff.name),
      );
      return names.includes(testName);
    };
    await expect.poll(persistedName, { timeout: 8_000 }).toBe(true);

    await page.reload();
    await expect(page.locator('.rm-page')).toBeVisible();
    const row = page.locator('.rm-tariff-row').filter({ hasText: testName });
    await expect(row).toBeVisible();

    page.once('dialog', dialog => void dialog.accept());
    await row.getByTitle('Eliminar').click();
    await expect.poll(async () => !(await persistedName()), { timeout: 8_000 }).toBe(true);
    await expect(page.locator('.rm-tariff-row').filter({ hasText: testName })).toHaveCount(0);
  } finally {
    if (original.configured && original.state) {
      await request.put('/api/v1/admin/rates', {
        headers,
        data: original.state,
      });
    }
  }
});
