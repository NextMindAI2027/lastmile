import { expect, test } from '@playwright/test';

import {
  PASSWORD,
  registerBusinessSender,
  registerRecipient,
} from './fixtures';

test.setTimeout(120_000);

test('multiple recipients route wizard creates a two-stop route', async ({ page, request }) => {
  const sender = await registerBusinessSender(request);
  const recipientA = await registerRecipient(request);
  const recipientB = await registerRecipient(request);

  await page.goto('/login');
  await page.locator('#email').fill(sender.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await page.goto('/app/ruta');
  await expect(page.getByRole('heading', { name: 'DATOS DEL REMITENTE' })).toBeVisible();

  await page.locator('.shipping-route-validate').click();
  await expect(page.locator('.location-overlay')).toBeVisible();
  const senderAddress = page.locator('.location-overlay input[placeholder="Ej: CL 100 # 15-20"]');
  if (!(await senderAddress.inputValue())) {
    await senderAddress.fill('Calle 100 # 15-20');
  }
  await page.getByRole('button', { name: 'Validar Dirección' }).click();
  await page.getByRole('button', { name: '✓ Aceptar Dirección' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  if (await page.locator('#locationConfirmTitle').isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Sí, cambiar' }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
  }
  await expect(page.getByRole('heading', { name: 'INFORMACIÓN DE PAQUETES' })).toBeVisible();

  // Un paquete por destinatario debe ser válido en "Varios destinatarios".
  await page.locator('input[placeholder="Documentos, repuestos, caja..."]').fill('Caja A E2E');
  await page.locator('.shipping-route-package-dims input').first().fill('5');
  await page.locator('input[placeholder="1 a 10"]').fill('1');
  await page.getByRole('button', { name: '+ Adicionar Paquete' }).click();
  await expect(page.locator('.shipping-route-package-list li')).toHaveCount(1);

  const addRecipient = async (email: string, name: string, address: string) => {
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'ADJUNTOS ENVÍO' })).toBeVisible();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'DATOS DEL DESTINATARIO' })).toBeVisible();
    await page.getByPlaceholder('Nombre completo').fill(name);
    await page.getByPlaceholder('destinatario@correo.com').fill(email);
    await page.getByPlaceholder('3001234567').fill('3007654321');
    await page.getByPlaceholder('Carrera 45 # 10-20').fill(address);
    await page.locator('.shipping-route-recipient-step .shipping-route-validate').click();
    await expect(page.locator('.location-overlay')).toBeVisible();
    const recipientAddress = page.locator('.location-overlay input[placeholder="Ej: CL 100 # 15-20"]');
    if (!(await recipientAddress.inputValue())) {
      await recipientAddress.fill(address);
    }
    await page.getByRole('button', { name: 'Validar Dirección' }).click();
    await page.getByRole('button', { name: '✓ Aceptar Dirección' }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'PAGO DEL FLETE' })).toBeVisible();
    await page.getByRole('button', { name: 'Guardar destinatario' }).click();
  };

  await addRecipient(recipientA.email, 'Destinatario A E2E', 'Carrera 15 # 20-30');
  await expect(page.getByRole('heading', { name: 'Nuevo destinatario' })).toBeVisible();
  await page.getByRole('button', { name: 'Sí, adicionar' }).click();
  await expect(page.getByRole('heading', { name: 'INFORMACIÓN DE PAQUETES' })).toBeVisible();

  await page.locator('input[placeholder="Documentos, repuestos, caja..."]').fill('Caja B E2E');
  await page.locator('.shipping-route-package-dims input').first().fill('7');
  await page.locator('input[placeholder="1 a 10"]').fill('1');
  await page.getByRole('button', { name: '+ Adicionar Paquete' }).click();
  await expect(page.locator('.shipping-route-package-list li')).toHaveCount(1);

  await addRecipient(recipientB.email, 'Destinatario B E2E', 'Calle 45 # 10-20');
  await expect(page.getByRole('heading', { name: 'Nuevo destinatario' })).toBeVisible();
  await page.getByRole('button', { name: 'No, publicar y finalizar' }).click();
  await expect(page).toHaveURL(/\/app\/rutas/);

  const token = await page.evaluate(() => {
    const raw = sessionStorage.getItem('entrega-chain.session');
    return raw ? String(JSON.parse(raw).access_token || '') : '';
  });
  expect(token).toBeTruthy();
  const response = await request.get('/api/v1/shipping-routes', {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
  const routes = await response.json();
  const route = routes.find((item: { recipients: Array<{ packages: Array<{ description: string }> }> }) =>
    item.recipients.some(recipient =>
      recipient.packages.some(pkg => pkg.description.includes('Caja B E2E')),
    ),
  );
  expect(route).toBeTruthy();
  expect(route.total_recipients).toBe(2);
  expect(route.total_packages).toBe(2);
  expect(route.status).toBe('EN_PUJA');
  console.log('MULTI_RECIPIENT_ROUTE', JSON.stringify({
    id: route.id,
    code: route.code,
    recipients: route.total_recipients,
    packages: route.total_packages,
  }));
});
