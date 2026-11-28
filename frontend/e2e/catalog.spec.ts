import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'admin@padina.local';
const PASSWORD = process.env.E2E_PASSWORD ?? 'ChangeMe!2026';
const SHOTS = process.env.E2E_SCREENSHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('E-mail adresa').fill(EMAIL);
  await page.getByLabel('Lozinka').fill(PASSWORD);
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(page.getByRole('heading', { name: 'Kontrolna tabla' })).toBeVisible();
}

test('rejects wrong credentials with a translated message', async ({ page }) => {
  await page.goto('/login');
  await shot(page, '01-login');
  await page.getByLabel('E-mail adresa').fill(EMAIL);
  await page.getByLabel('Lozinka').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(page.getByRole('alert')).toContainText('Pogrešna e-mail adresa ili lozinka');
});

test('dashboard, language switch and session restore', async ({ page }) => {
  await login(page);
  await expect(page.getByText('Današnja prodaja')).toBeVisible();
  await expect(page.getByText('Niske zalihe')).toBeVisible();
  await shot(page, '02-dashboard-sr');

  await page.getByRole('button', { name: 'en', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText("Today's sales")).toBeVisible();
  await shot(page, '03-dashboard-en');

  // Reload: refresh cookie restores the session and the saved language.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'sr', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kontrolna tabla' })).toBeVisible();
});

test('create, view and delete a refrigerator with category specifications', async ({ page }) => {
  await login(page);
  const sku = `E2E-${Date.now()}`;
  await page.getByRole('link', { name: 'Proizvodi' }).first().click();
  await expect(page.getByRole('heading', { name: 'Proizvodi' })).toBeVisible();
  await shot(page, '04-products');

  await page.getByRole('link', { name: 'Novi proizvod' }).first().click();
  await page.getByRole('textbox', { name: 'Naziv', exact: true }).fill('E2E Frižider kombinovani');
  await page.getByRole('combobox', { name: 'Kategorija', exact: true }).selectOption({ label: ' Frižideri' });
  await page.getByLabel('Brend').selectOption({ label: 'Gorenje' });
  await page.getByLabel('Model', { exact: true }).fill('E2E-NRK6');
  await page.getByLabel('Šifra (SKU)').fill(sku);
  await page.getByLabel('Nabavna cena').fill('45000');
  await page.getByLabel('Maloprodajna cena').fill('64.999,00');

  // Category-specific specifications appear after choosing the category
  await expect(page.getByLabel(/Ukupna zapremina/)).toBeVisible();
  await page.getByLabel(/Ukupna zapremina/).fill('331');
  await page.getByLabel('Energetski razred').selectOption('C');
  await page.getByLabel('No Frost').selectOption({ label: 'Da' });
  await shot(page, '05-product-form');

  // A barcode with a wrong check digit is rejected before saving
  await page.getByLabel('EAN barkod').fill('4006381333932');
  await page.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByText('Neispravan barkod (kontrolna cifra)')).toBeVisible();
  await page.getByLabel('EAN barkod').fill('');
  await page.getByRole('button', { name: 'Sačuvaj' }).click();

  await expect(page.getByRole('heading', { name: 'E2E Frižider kombinovani' })).toBeVisible();
  await expect(page.getByText(sku)).toBeVisible();
  await expect(page.getByText('331 L')).toBeVisible();
  await expect(page.getByText('No Frost')).toBeVisible();
  await page.getByRole('tab', { name: /Istorija cena/ }).click();
  await expect(page.getByText('Početna cena').first()).toBeVisible();
  await shot(page, '06-product-detail');

  // Barcode/SKU lookup from the list search box
  await page.getByRole('link', { name: 'Proizvodi' }).first().click();
  await page.getByLabel('Naziv, model, SKU, EAN ili skenirajte barkod').fill(sku);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'E2E Frižider kombinovani' })).toBeVisible();

  // Clean up (soft delete - product has no stock)
  await page.getByRole('button', { name: 'Obriši' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Obriši' }).click();
  await expect(page.getByRole('heading', { name: 'Proizvodi' })).toBeVisible();
});

test('categories show inherited specification templates @responsive', async ({ page }) => {
  await login(page);
  await page.goto('/categories');
  await page.getByRole('button', { name: /Aparati za kafu/ }).click();
  await expect(page.getByText('Tip aparata')).toBeVisible();
  await expect(page.getByText(/Iz: Mali kućni aparati/).first()).toBeVisible();
  await shot(page, '07-categories');
});
