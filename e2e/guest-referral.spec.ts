import { expect, test } from '@playwright/test';

const inviter = 'Ana Referente';
const inviterEmail = 'ana.referente@example.com';

test('public QR invitation loads and keeps referral data when continuing to registration', async ({ page }) => {
  const params = new URLSearchParams({
    invite_name: inviter,
    invite_email: inviterEmail,
    invite_phone: '3001234567',
    invite_location: 'Bogotá',
  });

  await page.goto(`/guestregistration?${params.toString()}`);
  await expect(page.locator('h1')).toContainText('Conecta con tu comunidad');
  await expect(page.locator('[data-inviter-name]')).toHaveText(inviter);
  await expect(page.locator('body')).not.toContainText('Unexpected Application Error');

  await page.locator('[data-guest-register]').first().click();
  await expect(page).toHaveURL(/\/registro\?/);
  const current = new URL(page.url());
  expect(current.searchParams.get('invite_name')).toBe(inviter);
  expect(current.searchParams.get('invite_email')).toBe(inviterEmail);
  expect(current.searchParams.get('invite_phone')).toBe('3001234567');
  await expect(page.locator('.registro-gate')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Unexpected Application Error');
});
