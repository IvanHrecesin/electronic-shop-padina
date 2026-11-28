import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'admin@padina.local';
const PASSWORD = process.env.E2E_PASSWORD ?? 'ChangeMe!2026';
const SHOTS = process.env.E2E_SCREENSHOT_DIR;

/** Valid, unique PIB (MOD 11,10) so repeated runs never collide. */
function uniquePib() {
  for (;;) {
    const base = String(10000000 + Math.floor(Math.random() * 89999999));
    let p = 10;
    for (const ch of base) {
      let s = (Number(ch) + p) % 10;
      if (s === 0) s = 10;
      p = (2 * s) % 11;
    }
    return base + ((11 - p) % 10);
  }
}

test('supplier → goods receipt with scanned serials → stock and serial history', async ({ page }) => {
  const run = Date.now().toString(36).toUpperCase();
  await page.goto('/login');
  await page.getByLabel('E-mail adresa').fill(EMAIL);
  await page.getByLabel('Lozinka').fill(PASSWORD);
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(page.getByRole('heading', { name: 'Kontrolna tabla' })).toBeVisible();

  // Product tracked by serial number
  const sku = `E2E-WM-${run}`;
  await page.goto('/products/new');
  await page.getByRole('textbox', { name: 'Naziv', exact: true }).fill(`E2E Veš mašina ${run}`);
  await page.getByRole('combobox', { name: 'Kategorija', exact: true }).selectOption({ label: ' Veš mašine' });
  await page.getByLabel('Šifra (SKU)').fill(sku);
  await page.getByLabel('Maloprodajna cena').fill('54999');
  await page.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('heading', { name: `E2E Veš mašina ${run}` })).toBeVisible();

  // Supplier
  await page.goto('/suppliers');
  await page.getByRole('button', { name: 'Novi dobavljač' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Naziv' }).fill(`E2E Distributer ${run}`);
  await dlg.getByRole('textbox', { name: 'PIB' }).fill(uniquePib());
  await dlg.getByRole('button', { name: 'Sačuvaj' }).click();
  await expect(page.getByRole('heading', { name: `E2E Distributer ${run}` })).toBeVisible();

  // Goods receipt from the supplier page
  await page.getByRole('link', { name: 'Nova prijemnica' }).click();
  const picker = page.getByRole('combobox', { name: 'Pretražite proizvod ili skenirajte barkod' });
  await picker.fill(sku);
  await picker.press('Enter'); // scanner: exact code lookup
  await picker.fill(sku);
  await picker.press('Enter'); // second scan increases quantity
  await expect(page.getByRole('textbox', { name: 'Količina' })).toHaveValue('2');
  await page.getByRole('textbox', { name: 'Nabavna cena (bez PDV-a)' }).fill('40000');
  await page.getByRole('textbox', { name: 'Rabat %' }).fill('5');

  // Posting is blocked until every unit has a serial number
  await page.getByRole('button', { name: 'Proknjiži' }).click();
  await expect(page.getByText('Za knjiženje unesite serijski broj za svaki komad')).toBeVisible();
  await page.getByLabel(/Serijski brojevi/).fill(`sn-${run}-a\nsn-${run}-b`);
  await expect(page.getByText('2 / 2')).toBeVisible();
  await expect(page.getByText(/76\.000,00/).first()).toBeVisible(); // 2 × 40.000 − 5 %
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/10-goods-receipt-form.png`, fullPage: true });

  await page.getByRole('button', { name: 'Proknjiži' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Proknjiži' }).click();
  await expect(page.getByRole('heading', { name: /Prijemnica PRJ-/ })).toBeVisible();
  await expect(page.getByText('Proknjiženo').first()).toBeVisible();
  await expect(page.getByText(`SN-${run}-A`)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/11-goods-receipt-posted.png`, fullPage: true });

  // Stock shows the units at net average cost
  await page.goto('/inventory');
  await page.getByLabel('Proizvod, SKU, model ili EAN').fill(sku);
  const row = page.getByRole('row', { name: new RegExp(`E2E Veš mašina ${run}`) });
  await expect(row).toContainText('38.000,00');
  await expect(row).toContainText('76.000,00');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/12-inventory.png`, fullPage: true });

  // Serial lookup shows the unit's history
  await page.goto('/serials');
  await page.getByLabel(/Skenirajte ili unesite serijski broj/).fill(`SN-${run}-B`);
  await expect(page.getByRole('dialog')).toContainText('Prijem robe');
  await expect(page.getByRole('dialog')).toContainText(`E2E Distributer ${run}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/13-serial.png` });
});
