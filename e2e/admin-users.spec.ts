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

async function openAdminUsers(page: Page, session: Record<string, unknown>) {
  await page.addInitScript(
    ({ key, value }) => {
      sessionStorage.setItem(key, JSON.stringify(value));
    },
    {
      key: 'entrega-chain.session',
      value: { ...session, expires_at: Date.now() + 60 * 60 * 1000 },
    },
  );
  await page.goto('/paneladmin');
  await page.locator('[data-nav="users"]').click();
  await expect(page.locator('#adminUsersCreate')).toBeVisible();
}

test('el administrador crea, edita y desactiva un usuario', async ({ page, request }) => {
  const email = `e2e-admin-user-${Date.now()}@example.com`;
  const session = await adminSession(request);
  await openAdminUsers(page, session);

  await page.locator('#adminUsersCreate').click();
  const modal = page.locator('.admin-user-editor');
  await expect(modal).toBeVisible();
  await modal.getByLabel('Nombre completo').fill('Usuario CRUD E2E');
  await modal.getByLabel('Correo electrónico').fill(email);
  await modal.getByLabel('Contraseña inicial').fill('Clave123!');
  await modal.getByLabel('Rol').selectOption('receptor');
  await modal.getByRole('button', { name: 'Crear usuario' }).click();

  await expect(page.locator('#toast')).toContainText('Usuario creado correctamente');
  await page.locator('#adminUserSearch').fill(email);
  const row = page.locator('#adminUsersBody tr').filter({ hasText: email });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Receptor');

  await row.getByRole('button', { name: 'Editar' }).click();
  await expect(modal).toBeVisible();
  await modal.getByLabel('Nombre completo').fill('Usuario CRUD E2E Editado');
  await modal.getByLabel('Rol').selectOption('transportista');
  await modal.getByRole('button', { name: 'Guardar cambios' }).click();

  await expect(page.locator('#toast')).toContainText('Usuario actualizado correctamente');
  const updatedRow = page.locator('#adminUsersBody tr').filter({ hasText: email });
  await expect(updatedRow).toContainText('Usuario CRUD E2E Editado');
  await expect(updatedRow).toContainText('Transportista');

  page.once('dialog', dialog => void dialog.accept());
  await updatedRow.getByRole('button', { name: 'Desactivar' }).click();

  await expect(page.locator('#toast')).toContainText('Usuario desactivado correctamente');
  const deactivatedRow = page.locator('#adminUsersBody tr').filter({ hasText: email });
  await expect(deactivatedRow).toContainText('Inactivo');
  await expect(deactivatedRow.getByRole('button', { name: 'Activar' })).toBeVisible();
});
