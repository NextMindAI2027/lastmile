import { expect, test, type Page } from '@playwright/test';

import { PASSWORD, registerUser } from './fixtures';

async function openProfileEditor(page: Page) {
  const { email } = await registerUser(page.request);
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await page.goto('/app/configuracion');
  await page.locator('[data-goto="info"]').first().click();
  await page.locator('[data-profile-edit="open"]').first().click();
  await expect(page.locator('#profileEditModal')).toBeVisible();
}

test('profile editor renders correctly, validates fields, and saves', async ({ page }) => {
  await openProfileEditor(page);

  const form = page.locator('#profileEditModal .settings-profile-form');
  const gridColumns = await form.evaluate(element => getComputedStyle(element).gridTemplateColumns);
  expect(gridColumns.split(' ').length).toBe(2);

  const fileInputOpacity = await page
    .locator('#profileEditModal .settings-photo-action input')
    .evaluate(element => getComputedStyle(element).opacity);
  expect(fileInputOpacity).toBe('0');

  await page.locator('#profileEditModal').screenshot({
    path: 'test-results/profile-edit-modal.png',
  });

  await page.locator('#settingsProfileCityInput').selectOption('');
  await page.locator('#settingsProfileNameInput').fill('A');
  await page.locator('#settingsProfilePhoneInput').fill('123');
  await page.locator('#settingsProfileAddressInput').fill('');
  await page.locator('#profileEditModal .settings-profile-form').evaluate((element: HTMLFormElement) => element.requestSubmit());

  await expect(page.locator('#settingsProfileNameInputError')).toContainText('mínimo 2');
  await expect(page.locator('#settingsProfilePhoneInputError')).toContainText('10 números');
  await expect(page.locator('#settingsProfileAddressInputError')).toContainText('obligatoria');
  await expect(page.locator('#settingsProfileCityInputError')).toContainText('Selecciona una ciudad');
  await expect(page.locator('#profileEditModal .settings-profile-error')).toHaveText('Revisa los campos marcados.');
  await expect(page.locator('#profileEditModal')).toBeVisible();

  await page.locator('#profileEditModal').screenshot({
    path: 'test-results/profile-edit-modal-errors.png',
  });

  await page.locator('#settingsProfileNameInput').fill('Usuario Actualizado');
  await page.locator('#settingsProfilePhoneInput').fill('3001234567');
  await page.locator('#settingsProfileCityInput').selectOption('BOG');
  await page.locator('#settingsProfileAddressInput').fill('KR 50C # 8 B - 23-29');
  await expect(page.locator('#settingsProfileAddressInput')).toHaveValue('KR 50C # 8 B - 23-29');
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();

  await expect(page.locator('#profileEditModal')).toHaveCount(0);
  await expect(page.locator('#infoName')).toHaveText('Usuario Actualizado');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-profile-edit="open"]').first().click();
  const mobileModal = page.locator('#profileEditModal');
  await expect(mobileModal).toBeVisible();
  const mobileColumns = await mobileModal
    .locator('.settings-profile-form')
    .evaluate(element => getComputedStyle(element).gridTemplateColumns);
  expect(mobileColumns.split(' ').length).toBe(1);
  const fitsViewport = await mobileModal.evaluate(element => (
    element.scrollWidth <= element.clientWidth + 1
    && element.getBoundingClientRect().right <= window.innerWidth + 1
  ));
  expect(fitsViewport).toBe(true);
  await mobileModal.screenshot({ path: 'test-results/profile-edit-modal-mobile.png' });
});
