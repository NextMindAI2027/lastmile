import { expect, test } from '@playwright/test';

import {
  PASSWORD,
  registerBusinessSender,
  registerRecipient,
} from './fixtures';

test.setTimeout(120_000);

test('multiple recipients route wizard creates a two-stop route with recipient per package', async ({ page, request }) => {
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

  const fillRecipientModal = async (email: string, name: string, address: string) => {
    await expect(page.locator('.shipping-route-recipient-modal')).toBeVisible();
    await page.locator('#shippingRouteRecipientName').fill(name);
    await page.locator('#shippingRouteRecipientEmail').fill(email);
    await page.locator('#shippingRouteRecipientPhone').fill('3007654321');
    await page.locator('#shippingRouteRecipientDistance').fill('5');
    await page.locator('#shippingRouteRecipientAddress').fill(address);
    await page.locator('.shipping-route-recipient-modal .shipping-route-validate').click();
    await expect(page.locator('.location-overlay')).toBeVisible();
    const modalAddress = page.locator('.location-overlay input[placeholder="Ej: CL 100 # 15-20"]');
    if (!(await modalAddress.inputValue())) {
      await modalAddress.fill(address);
    }
    await page.getByRole('button', { name: 'Validar Dirección' }).click();
    await page.getByRole('button', { name: '✓ Aceptar Dirección' }).click();
    await page.locator('.shipping-route-recipient-modal').getByRole('button', { name: 'Guardar destinatario' }).click();
    await expect(page.locator('.shipping-route-recipient-modal')).toHaveCount(0);
  };

  const sameRecipient = page.locator('#shippingRouteSameRecipient');
  await expect(sameRecipient).not.toBeChecked();
  await expect(page.locator('.shipping-route-checkbox-line')).toContainText('Mismo Destinatario');

  // 1) Mismo destinatario: al agregar paquetes iguales se solicitan sus datos.
  await sameRecipient.check();
  await expect(page.locator('.shipping-route-recipient-modal')).toHaveCount(0);
  await page.locator('input[placeholder="Documentos, repuestos, caja..."]').fill('Caja A E2E');
  await page.locator('.shipping-route-package-dims input').first().fill('5');
  await page.locator('#shippingRoutePackageDeclaredValue').fill('1000000');
  await expect(page.locator('#shippingRoutePackageDeclaredValue')).toHaveValue('$ 1.000.000');
  await page.locator('#shippingRoutePackageQuantity').fill('2');
  await page.getByRole('button', { name: '+ Adicionar Paquete' }).click();
  await expect(page.locator('.shipping-route-recipient-modal-header')).toContainText('Datos del destinatario');
  await fillRecipientModal(recipientA.email, 'Destinatario A E2E', 'Carrera 15 # 20-30');
  await expect(page.locator('.shipping-route-package-list li')).toHaveCount(2);
  await expect(page.locator('.shipping-route-package-list li').nth(0)).toContainText('Destinatario: Destinatario A E2E');
  await expect(page.locator('.shipping-route-package-list li').nth(0)).toContainText('$ 500.000');
  await expect(page.locator('.shipping-route-package-list li').nth(1)).toContainText('$ 500.000');

  // 2) Distintos destinatarios: cada paquete tiene su botón para adicionar destinatario.
  await sameRecipient.uncheck();
  await page.locator('input[placeholder="Documentos, repuestos, caja..."]').fill('Caja B E2E');
  await page.locator('.shipping-route-package-dims input').first().fill('7');
  await page.locator('#shippingRoutePackageDeclaredValue').fill('250000');
  await expect(page.locator('#shippingRoutePackageDeclaredValue')).toHaveValue('$ 250.000');
  await page.locator('#shippingRoutePackageQuantity').fill('1');
  await page.getByRole('button', { name: '+ Adicionar Paquete' }).click();
  await expect(page.locator('.shipping-route-package-list li')).toHaveCount(3);
  const thirdPackage = page.locator('.shipping-route-package-list li').nth(2);
  await expect(thirdPackage).toContainText('Sin destinatario asignado');
  await thirdPackage.getByRole('button', { name: /Adicionar destinatario/ }).click();
  await expect(page.locator('.shipping-route-recipient-modal-header')).toContainText('Destinatario del paquete');
  await fillRecipientModal(recipientB.email, 'Destinatario B E2E', 'Calle 45 # 10-20');
  await expect(page.locator('.shipping-route-package-list li').nth(0)).toContainText('Destinatario: Destinatario A E2E');
  await expect(page.locator('.shipping-route-package-list li').nth(1)).toContainText('Destinatario: Destinatario A E2E');
  await expect(page.locator('.shipping-route-package-list li').nth(2)).toContainText('Destinatario: Destinatario B E2E');

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'ADJUNTOS ENVÍO' })).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'PAGO DEL FLETE' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar ruta' }).click();
  await expect(page).toHaveURL(/\/app\/rutas/);

  const token = await page.evaluate(() => {
    const raw = sessionStorage.getItem('entrega-chain.session');
    return raw ? String(JSON.parse(raw).access_token || '') : '';
  });
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };
  const response = await request.get('/api/v1/shipping-routes', { headers });
  expect(response.status()).toBe(200);
  const routes = await response.json();
  const route = routes.find((item: { recipients: Array<{ packages: Array<{ description: string }> }> }) =>
    item.recipients.some(recipient =>
      recipient.packages.some(pkg => pkg.description.includes('Caja B E2E')),
    ),
  );
  expect(route).toBeTruthy();
  expect(route.total_recipients).toBe(2);
  expect(route.total_packages).toBe(3);
  expect(route.status).toBe('EN_PUJA');

  const routePackages = route.recipients.flatMap((recipientItem: {
    name: string;
    packages: Array<{ shipment_id: string; description: string }>;
  }) => recipientItem.packages.map(pkg => ({ ...pkg, recipientName: recipientItem.name })));
  const packagesA = routePackages.filter((pkg: { description: string }) => pkg.description.includes('Caja A E2E'));
  const packagesB = routePackages.filter((pkg: { description: string }) => pkg.description.includes('Caja B E2E'));
  expect(packagesA).toHaveLength(2);
  expect(packagesB).toHaveLength(1);
  expect(packagesA.every((pkg: { recipientName: string }) => pkg.recipientName === 'Destinatario A E2E')).toBe(true);
  expect(packagesB[0].recipientName).toBe('Destinatario B E2E');
  for (const [pkg, expectedValue, expectedWeight] of [
    ...packagesA.map(pkg => [pkg, 500000, 5] as const),
    ...packagesB.map(pkg => [pkg, 250000, 7] as const),
  ]) {
    const shipmentResponse = await request.get(
      `/api/v1/shipments/visible?shipment_id=${pkg.shipment_id}`,
      { headers },
    );
    expect(shipmentResponse.status()).toBe(200);
    const rows = (await shipmentResponse.json()).filter(
      (row: { id: string }) => String(row.id) === String(pkg.shipment_id),
    );
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].declared_value)).toBe(expectedValue);
    expect(rows[0].declared_value_currency).toBe('COP');
    expect(Number(rows[0].weight_kg)).toBe(expectedWeight);
  }
  console.log('MULTI_RECIPIENT_ROUTE', JSON.stringify({
    id: route.id,
    code: route.code,
    recipients: route.total_recipients,
    packages: route.total_packages,
  }));
});
