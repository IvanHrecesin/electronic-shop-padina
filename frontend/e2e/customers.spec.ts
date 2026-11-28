import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'admin@padina.local';
const PASSWORD = process.env.E2E_PASSWORD ?? 'ChangeMe!2026';
const SHOTS = process.env.E2E_SCREENSHOT_DIR;

test('create, find, edit and erase a customer', async ({ page }) => {
  const last = `E2E${Date.now().toString(36)}`;
  await page.goto('/login');
  await page.getByLabel('E-mail adresa').fill(EMAIL);
  await page.getByLabel('Lozinka').fill(PASSWORD);
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await page.getByRole('link', { name: 'Kupci' }).first().click();
  await expect(page.getByRole('heading', { name: 'Kupci' })).toBeVisible();

  await page.getByRole('button', { name: 'Novi kupac' }).first().click();
  const dialog = page.getByRole('dialog');
  // Business customers require a valid PIB
  await dialog.getByRole('radio', { name: 'Pravno lice' }).click();
  await dialog.getByRole('textbox', { name: 'Naziv firme' }).fill('Test firma doo');
  await dialog.getByRole('textbox', { name: 'PIB' }).fill('100000009');
  await dialog.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(dialog.getByText('PIB nije ispravan')).toBeVisible();

  await dialog.getByRole('radio', { name: 'Fizičko lice' }).click();
  await dialog.getByRole('textbox', { name: 'Ime', exact: true }).fill('Milan');
  await dialog.getByRole('textbox', { name: 'Prezime', exact: true }).fill(last);
  await dialog.getByRole('textbox', { name: 'Telefon' }).fill('+381 63 555 1234');
  await dialog.getByRole('textbox', { name: 'Mesto' }).fill('Padina');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/08-customer-form.png` });
  await dialog.getByRole('button', { name: 'Sačuvaj' }).click();

  await expect(page.getByRole('heading', { name: `Milan ${last}` })).toBeVisible();
  await expect(page.getByText('+381 63 555 1234')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/09-customer-detail.png`, fullPage: true });

  // Search by full name from the list
  await page.getByRole('link', { name: 'Kupci' }).first().click();
  await page.getByLabel('Ime, firma, telefon, e-mail, PIB ili mesto').fill(`Milan ${last}`);
  await expect(page.getByRole('link', { name: `Milan ${last}` })).toBeVisible();
  await page.getByRole('link', { name: `Milan ${last}` }).click();

  await page.getByRole('button', { name: 'Izmeni' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'E-mail' }).fill('milan@example.com');
  await page.getByRole('dialog').getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByText('milan@example.com')).toBeVisible();

  await page.getByRole('button', { name: 'Obriši' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Obriši' }).click();
  await expect(page.getByRole('heading', { name: 'Kupci' })).toBeVisible();
});
