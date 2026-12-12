import { expect, test, type Page } from '@playwright/test';

import { createShipment, registerBusinessSender, registerRecipient } from './fixtures';

let sender: Awaited<ReturnType<typeof registerBusinessSender>>;
let recipient: Awaited<ReturnType<typeof registerRecipient>>;
let shipmentId = '';
let attachmentId = '';
const attachmentContent = '%PDF-1.4\n% Anexo E2E\n';

test.beforeAll(async ({ request }) => {
  sender = await registerBusinessSender(request);
  recipient = await registerRecipient(request);
  const shipment = await createShipment(request, sender.session, {
    destination_email: recipient.email,
  });
  shipmentId = shipment.id;

  const response = await request.post(`/api/v1/shipments/${shipmentId}/attachments`, {
    headers: { Authorization: `Bearer ${sender.session.access_token}` },
    multipart: {
      kind: 'factura',
      document_number: 'FAC-E2E-001',
      physical_document: 'false',
      file: {
        name: 'factura-e2e.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from(attachmentContent),
      },
    },
  });
  expect(response.status()).toBe(201);
  attachmentId = (await response.json()).id;
});

async function openWithSession(
  page: Page,
  session: Record<string, unknown>,
  path: string,
) {
  await page.addInitScript((value: Record<string, unknown>) => {
    sessionStorage.setItem('entrega-chain.session', JSON.stringify({
      ...value,
      expires_at: Date.now() + 3_600_000,
    }));
  }, session);
  await page.goto(path);
}

const receiptPath = () => `/app/confirmacionexitosa?shipmentId=${shipmentId}`;
const filePath = () => `/api/v1/shipments/${shipmentId}/attachments/${attachmentId}/file`;

test('remitente: descarga el anexo desde el recibo', async ({ page, request }) => {
  const apiResponse = await request.get(filePath(), {
    headers: { Authorization: `Bearer ${sender.session.access_token}` },
  });
  expect(apiResponse.status()).toBe(200);
  expect(await apiResponse.text()).toBe(attachmentContent);

  await openWithSession(page, sender.session, receiptPath());
  await expect(page.getByRole('heading', { name: 'Anexos del envío' })).toBeVisible();
  await expect(page.getByText('factura-e2e.pdf')).toBeVisible();
  const downloadButton = page.locator('.receipt-attachment-download');
  await expect(downloadButton).toBeVisible();
  await expect(page.getByText('Solo el remitente y el receptor del envío pueden descargar estos anexos.')).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await downloadButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('factura-e2e.pdf');
});

test('receptor: descarga el anexo desde el recibo', async ({ page, request }) => {
  const apiResponse = await request.get(filePath(), {
    headers: { Authorization: `Bearer ${recipient.session.access_token}` },
  });
  expect(apiResponse.status()).toBe(200);
  expect(await apiResponse.text()).toBe(attachmentContent);

  await openWithSession(page, recipient.session, receiptPath());
  await expect(page.getByRole('heading', { name: 'Anexos del envío' })).toBeVisible();
  const downloadButton = page.locator('.receipt-attachment-download');
  await expect(downloadButton).toBeVisible();
  await expect(page.getByText('Solo el remitente y el receptor del envío pueden descargar estos anexos.')).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await downloadButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('factura-e2e.pdf');
});
