import { expect, test } from '@playwright/test';

import { NEW_PASSWORD, PASSWORD, registerUser } from './fixtures';

test('login page is available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');

  await expect(page.getByRole('heading', { name: 'Bienvenido' })).toBeVisible();
  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#submitBtn')).toBeVisible();
  await expect(page.locator('.login-nextmind-logo svg')).toBeVisible();
  await expect(page.locator('.logo-wrapper > svg')).toBeVisible();

  const positions = await page.evaluate(() => {
    const nextMind = document.querySelector('.login-nextmind-logo')?.getBoundingClientRect();
    const envioLogo = document.querySelector('.logo-wrapper > svg')?.getBoundingClientRect();
    return {
      nextMindRight: nextMind?.right ?? 0,
      envioLeft: envioLogo?.left ?? 0,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  });
  expect(positions.nextMindRight).toBeLessThan(positions.envioLeft);
  expect(positions.pageWidth).toBeLessThanOrEqual(positions.viewportWidth);
});

test('registration, login, password change and session revocation', async ({ page, request }) => {
  const { email } = await registerUser(request);

  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();

  await expect(page).toHaveURL(/\/app\/home/);
  await expect(page.locator('#mainNavLogout')).toBeVisible();

  await page.locator('#mainNavLogout').click();
  await expect(page.locator('#logoutConfirmMessage')).toHaveText('¿Estás seguro de cerrar la sesión?');
  await page.locator('#logoutCancelBtn').click();
  await expect(page.locator('#logoutConfirmMessage')).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/home/);

  await page.locator('#mainNavLogout').click();
  await expect(page.locator('#logoutConfirmMessage')).toBeVisible();
  await page.locator('#logoutConfirmBtn').click();
  await expect(page).toHaveURL(/\/cierresesion/);

  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  const reloginToken = await page.evaluate(() => {
    const raw = sessionStorage.getItem('entrega-chain.session');
    return raw ? String(JSON.parse(raw).access_token || '') : '';
  });
  expect(reloginToken).toBeTruthy();

  const changed = await request.post('/api/v1/auth/change-password', {
    headers: { Authorization: `Bearer ${reloginToken}` },
    data: {
      current_password: PASSWORD,
      new_password: NEW_PASSWORD,
    },
  });
  expect(changed.status()).toBe(204);

  const revoked = await request.get('/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${reloginToken}` },
  });
  expect(revoked.status()).toBe(401);

  const newLogin = await request.post('/api/v1/auth/login', {
    data: { email, password: NEW_PASSWORD },
  });
  expect(newLogin.status()).toBe(200);
  const newSession = await newLogin.json();
  expect(newSession.access_token).toBeTruthy();
});
