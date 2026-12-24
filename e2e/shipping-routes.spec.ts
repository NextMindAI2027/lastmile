import { expect, test } from '@playwright/test';

import {
  PASSWORD,
  registerBusinessSender,
  registerCarrier,
  issueGroupPickupToken,
  registerRecipient,
} from './fixtures';

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 4.6521, longitude: -74.0512 },
});

test.setTimeout(120_000);

function tomorrowDateValue(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function routePayload(recipientEmail: string, description: string, publish: boolean) {
  return {
    origin_contact: 'Remitente Ruta E2E',
    origin_phone: '3101234567',
    origin_address: {
      country_code: 'CO',
      department: 'Cundinamarca',
      city: 'Bogota',
      address_line: 'Calle 100 # 15-20',
    },
    payment_timing: 'contra_entrega',
    payment_method: 'efectivo',
    publish,
    recipients: [
      {
        recipient_name: 'Destinatario Ruta E2E',
        recipient_email: recipientEmail,
        recipient_phone: '3007654321',
        address: {
          country_code: 'CO',
          department: 'Cundinamarca',
          city: 'Bogota',
          address_line: 'Carrera 15 # 20-30',
        },
        packages: [
          {
            description: `${description} 1`,
            cargo_nature: 'Carga Pesada',
            weight_kg: 20,
          },
          {
            description: `${description} 2`,
            cargo_nature: 'Carga Pesada',
            weight_kg: 20,
          },
        ],
      },
    ],
  };
}

test('multiple-trip cargo wizard, route return QR and route lifecycle actions work end to end', async ({
  page,
  request,
}) => {
  const sender = await registerBusinessSender(request);
  const recipient = await registerRecipient(request);
  const carrier = await registerCarrier(request);
  const senderHeaders = { Authorization: `Bearer ${sender.session.access_token}` };
  const carrierHeaders = { Authorization: `Bearer ${carrier.session.access_token}` };
  const recipientHeaders = { Authorization: `Bearer ${recipient.session.access_token}` };

  // Crear la ruta desde el asistente real de "Carga para varios viajes".
  await page.goto('/login');
  await page.locator('#email').fill(sender.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);

  await page.goto('/app/multiplecargo');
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
  await expect(page.getByRole('heading', { name: 'INFORMACIÓN DE VIAJES' })).toBeVisible();

  const description = `Carga E2E ruta ${Date.now()}`;
  await page.locator('input[placeholder="Documentos, repuestos, caja..."]').fill(description);
  await page.locator('input[placeholder="2 a 10"]').fill('2');
  await page.locator('.shipping-route-package-add-row input[type="number"]').first().fill('100');
  await page.getByRole('button', { name: '+ Adicionar Viaje' }).click();
  await expect(page.locator('.shipping-route-package-list li')).toHaveCount(2);

  const dateValue = tomorrowDateValue();
  for (let index = 0; index < 2; index += 1) {
    await page.locator('.shipping-route-package-list li').nth(index).getByTitle('Programación').click();
    await expect(page.getByRole('heading', { name: 'Programación del viaje' })).toBeVisible();
    await page.locator('.shipping-route-schedule-modal input[type="date"]').fill(dateValue);
    await page.locator('.shipping-route-schedule-modal input[placeholder="HH"]').fill(String(9 + index));
    await page.locator('.shipping-route-schedule-modal input[placeholder="MM"]').fill('30');
    await page.locator('.shipping-route-schedule-modal select').selectOption('am');
    await page.getByRole('button', { name: 'Guardar programación' }).click();
  }

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'ADJUNTOS ENVÍO' })).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'DATOS DEL DESTINATARIO' })).toBeVisible();

  await page.getByPlaceholder('Nombre completo').fill('Destinatario Ruta E2E');
  await page.getByPlaceholder('destinatario@correo.com').fill(recipient.email);
  await page.getByPlaceholder('3001234567').fill('3007654321');
  await page.getByPlaceholder('Carrera 45 # 10-20').fill('Carrera 15 # 20-30');
  await page.locator('.shipping-route-recipient-step .shipping-route-validate').click();
  await expect(page.locator('.location-overlay')).toBeVisible();
  const recipientAddress = page.locator('.location-overlay input[placeholder="Ej: CL 100 # 15-20"]');
  if (!(await recipientAddress.inputValue())) {
    await recipientAddress.fill('Carrera 15 # 20-30');
  }
  await page.getByRole('button', { name: 'Validar Dirección' }).click();
  await page.getByRole('button', { name: '✓ Aceptar Dirección' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: 'PAGO DEL FLETE' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar destinatario' }).click();
  await expect(page.getByRole('heading', { name: 'Nuevo destinatario' })).toBeVisible();
  await page.getByRole('button', { name: 'No, publicar y finalizar' }).click();
  await expect(page).toHaveURL(/\/app\/rutas/);

  const routesResponse = await request.get('/api/v1/shipping-routes', {
    headers: senderHeaders,
  });
  expect(routesResponse.status()).toBe(200);
  const routes = await routesResponse.json();
  const route = routes.find((item: { recipients: Array<{ packages: Array<{ description: string }> }> }) =>
    item.recipients.some(recipientItem =>
      recipientItem.packages.some(pkg => pkg.description.includes(description)),
    ),
  );
  expect(route).toBeTruthy();
  expect(route.status).toBe('EN_PUJA');
  expect(route.total_packages).toBe(2);

  const packages = route.recipients.flatMap((recipientItem: { packages: unknown[] }) => recipientItem.packages);
  const bidResponse = await request.post(`/api/v1/shipping-routes/${route.id}/bids`, {
    headers: carrierHeaders,
    data: {
      trips: packages.map((pkg: { id: string }) => ({ package_id: pkg.id, amount: 50000 })),
      note: 'Puja E2E de ruta',
    },
  });
  expect(bidResponse.status()).toBe(201);
  const bid = await bidResponse.json();
  const accepted = await request.post(
    `/api/v1/shipping-routes/${route.id}/bids/${bid.id}/accept`,
    { headers: senderHeaders },
  );
  expect(accepted.status()).toBe(200);

  const acceptedRouteResponse = await request.get('/api/v1/shipping-routes', {
    headers: senderHeaders,
  });
  const acceptedRoute = (await acceptedRouteResponse.json()).find(
    (item: { id: string }) => item.id === route.id,
  );
  const stop = acceptedRoute.recipients[0];
  const shipmentIds = stop.packages.map((pkg: { shipment_id: string }) => pkg.shipment_id);
  const pickupToken = await issueGroupPickupToken(
    request,
    sender.session,
    route.id,
    stop.id,
    shipmentIds,
  );
  const pickup = await request.post('/api/v1/shipments/recoger-grupal', {
    headers: carrierHeaders,
    data: {
      route_id: route.id,
      recipient_id: stop.id,
      shipment_ids: shipmentIds,
      carrier_id: carrier.session.user.id,
      group_code: `${route.code}-P1`,
      token: pickupToken,
    },
  });
  expect(pickup.status()).toBe(200);

  const rejected = await request.post('/api/v1/shipments/devolucion-grupal', {
    headers: recipientHeaders,
    data: {
      route_id: route.id,
      recipient_id: stop.id,
      shipment_ids: shipmentIds,
      comment: 'La carga no corresponde a lo solicitado',
      unchecked_checks: ['contentsMatchRequest'],
    },
  });
  expect(rejected.status()).toBe(200);

  // La ruta debe reflejar DEVOLUCION (no INCIDENTE) y ofrecer el QR de devolución.
  await page.goto('/login');
  await page.locator('#email').fill(recipient.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);
  await page.goto('/app/rutas');
  await expect(page.getByRole('heading', { name: 'Mis rutas recibidas' })).toBeVisible();
  await expect(page.getByText(/DEVOLUCIÓN/).first()).toBeVisible();
  await expect(page.getByText('INCIDENTE', { exact: true })).toHaveCount(0);
  await page.locator('.receiver-route-master-item').first().click();
  await page.locator('.receiver-route-stop-toggle').first().click();
  await page.getByRole('button', { name: 'Generar QR devolución' }).click();
  await expect(page.locator('#routeReturnQrOverlay')).toBeVisible();
  await expect(page.locator('#routeReturnQrCode')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#routeReturnQrOverlay')).toHaveCount(0);

  // Publicación, liberación y cancelación desde Mis rutas.
  const lifecycleDescription = `Ruta lifecycle ${Date.now()}`;
  const draftResponse = await request.post('/api/v1/shipping-routes', {
    headers: senderHeaders,
    data: routePayload(recipient.email, lifecycleDescription, false),
  });
  expect(draftResponse.status()).toBe(201);
  const draftRoute = await draftResponse.json();
  expect(draftRoute.status).toBe('BORRADOR');

  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/login');
  await page.locator('#email').fill(sender.email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submitBtn').click();
  await expect(page).toHaveURL(/\/app\/home/);
  await page.goto('/app/rutas');
  await expect(page.getByRole('heading', { name: 'Mis rutas de envío' })).toBeVisible();
  await page.getByPlaceholder('Ej. A1B2C3D4').fill(draftRoute.code);
  await page.locator('.shipping-route-master-item').filter({ hasText: draftRoute.code }).click();
  await page.getByRole('button', { name: 'Publicar ruta' }).click();
  await expect(page.getByText(/publicada/)).toBeVisible();

  const draftPackages = draftRoute.recipients[0].packages;
  const lifecycleBid = await request.post(
    `/api/v1/shipping-routes/${draftRoute.id}/bids`,
    {
      headers: carrierHeaders,
      data: {
        trips: draftPackages.map((pkg: { id: string }) => ({
          package_id: pkg.id,
          amount: 40000,
        })),
        note: 'Puja lifecycle E2E',
      },
    },
  );
  expect(lifecycleBid.status()).toBe(201);
  const lifecycleBidData = await lifecycleBid.json();
  const lifecycleAccepted = await request.post(
    `/api/v1/shipping-routes/${draftRoute.id}/bids/${lifecycleBidData.id}/accept`,
    { headers: senderHeaders },
  );
  expect(lifecycleAccepted.status()).toBe(200);

  await page.reload();
  await page.getByPlaceholder('Ej. A1B2C3D4').fill(draftRoute.code);
  await page.locator('.shipping-route-master-item').filter({ hasText: draftRoute.code }).click();
  await page.getByRole('button', { name: 'Liberar transportador' }).click();
  await expect(page.getByRole('heading', { name: 'Liberar transportador' })).toBeVisible();
  await page.getByRole('button', { name: 'Sí, liberar' }).click();
  await expect(page.getByText(/liberada/)).toBeVisible();

  await page.getByRole('button', { name: 'Cancelar ruta' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`Cancelar ruta ${draftRoute.code}`) })).toBeVisible();
  await page.getByRole('button', { name: 'Sí, cancelar ruta' }).click();
  await expect(page.getByText(/cancelada/)).toBeVisible();
});
