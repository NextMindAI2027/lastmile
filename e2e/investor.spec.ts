import { expect, test } from '@playwright/test';

test('investor brochure is public, interactive, and self-contained', async ({ page }) => {
  const externalReferences: string[] = [];
  page.on('request', request => {
    if (request.url().includes('PropuestaInversionista')) externalReferences.push(request.url());
  });

  await page.goto('/investor', { waitUntil: 'networkidle' });
  await expect(page).toHaveURL(/\/investor$/);
  await expect(page).toHaveTitle('Envío Fácil · NextMindAI — Brochure para Inversionistas');
  await expect(page.locator('.investor-page h1')).toContainText('El futuro de la última milla');
  const heroLogo = page.locator('.hero-logo');
  await expect(heroLogo).toHaveAttribute('viewBox', '0 0 343 131');
  const heroLogoCentered = await heroLogo.evaluate(element => {
    const logo = element.getBoundingClientRect();
    const container = element.closest('.section-content')?.getBoundingClientRect();
    if (!container) return false;
    return Math.abs((logo.left + logo.width / 2) - (container.left + container.width / 2)) < 1;
  });
  expect(heroLogoCentered).toBe(true);
  expect((await heroLogo.boundingBox())?.width).toBeCloseTo(196, 0);
  const footerLogoCentered = await page.locator('.footer-logo').evaluate(element => {
    const logo = element.getBoundingClientRect();
    const footer = element.closest('.footer')?.getBoundingClientRect();
    if (!footer) return false;
    return Math.abs((logo.left + logo.width / 2) - (footer.left + footer.width / 2)) < 1;
  });
  expect(footerLogoCentered).toBe(true);
  expect((await page.locator('.footer-logo').boundingBox())?.width).toBeCloseTo(126, 0);
  await expect(page.locator('.nav-dot')).toHaveCount(9);
  await expect(page.locator('.investor-page section')).toHaveCount(9);
  await expect(page.locator('body')).not.toContainText('Unexpected Application Error');
  await expect(page.locator('.footer .contact')).toContainText('rojasleonardo2015@gmail.com');
  await expect(page.locator('.footer .contact')).toContainText('+57 301 503 56 13');
  await expect(page.locator('.investor-brand-name')).toHaveCount(4);
  const brandColors = await page.evaluate(() => ({
    envio: Array.from(document.querySelectorAll('.investor-brand-envio')).map(el => getComputedStyle(el).color),
    facil: Array.from(document.querySelectorAll('.investor-brand-facil')).map(el => getComputedStyle(el).color),
  }));
  expect(brandColors.envio).toEqual(Array(4).fill('rgb(59, 130, 246)'));
  expect(brandColors.facil).toEqual(Array(4).fill('rgb(239, 68, 68)'));
  expect(externalReferences).toEqual([]);

  const documentReferences = await page.evaluate(() => (
    Array.from(document.querySelectorAll<HTMLElement>('[src], [href]'))
      .flatMap(element => [element.getAttribute('src'), element.getAttribute('href')])
      .filter((value): value is string => Boolean(value && value.includes('PropuestaInversionista')))
  ));
  expect(documentReferences).toEqual([]);

  await page.locator('.nav-dot[data-target="invest"]').click();
  await expect(page.locator('.nav-dot[data-target="invest"]')).toHaveClass(/active/);
  await expect(page.locator('#invest')).toBeInViewport();

  await page.locator('.nav-dot[data-target="problem"]').click();
  await expect(page.locator('#problem .fade-in.visible').first()).toBeVisible();
  await expect(page.locator('.problem-stat')).toHaveCount(0);
  await expect(page.locator('#problem .section-subtitle')).not.toContainText('La confianza entre remitentes');

  await expect(page.getByRole('button', { name: 'Imprimir brochure' })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/investor', { waitUntil: 'networkidle' });
  await expect(page.locator('.nav-sidebar')).toBeHidden();
  const mobileOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(mobileOverflow.scrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth);
});
