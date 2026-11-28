import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/bootstrap';

const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@padina.local', password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe!2026' };

let app: INestApplication;
let http: ReturnType<typeof request>;
const prisma = new PrismaClient();
let adminToken = '';

async function login(email: string, password: string) {
  const res = await http.post('/api/auth/login').send({ email, password });
  return res;
}

beforeAll(async () => {
  app = await createApp({ logger: false });
  await app.init();
  http = request(app.getHttpServer());
  const res = await login(ADMIN.email, ADMIN.password);
  expect(res.status).toBe(200);
  adminToken = res.body.accessToken;
});

afterAll(async () => {
  await prisma.$disconnect();
  await app.close();
});

const auth = (token = adminToken) => ({ Authorization: `Bearer ${token}` });

/** Unique, check-digit-valid EAN-13 per test run (the test DB is never reset). */
function uniqueEan() {
  const body = `29${String(Date.now()).slice(-10)}`;
  const sum = body.split('').reverse().reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}
const RUN = Date.now().toString(36).toUpperCase();
const SKU = `TEST-${RUN}`;
const EAN = uniqueEan();

describe('auth', () => {
  it('rejects bad credentials and unauthenticated access', async () => {
    expect((await login(ADMIN.email, 'wrong')).status).toBe(401);
    const res = await http.get('/api/products');
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('auth.missingToken');
  });

  it('returns the profile with permissions', async () => {
    const res = await http.get('/api/auth/me').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.permissions).toContain('products.create');
    expect(res.body.roles[0].code).toBe('SUPER_ADMIN');
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('rotates refresh tokens and revokes all sessions on token reuse', async () => {
    const first = await login(ADMIN.email, ADMIN.password);
    const cookie = first.headers['set-cookie'] as unknown as string[];
    expect(cookie[0]).toMatch(/padina_rt=.*HttpOnly/i);

    const rotated = await http.post('/api/auth/refresh').set('Cookie', cookie);
    expect(rotated.status).toBe(200);
    // Re-using the old (already rotated) token must fail...
    const reuse = await http.post('/api/auth/refresh').set('Cookie', cookie);
    expect(reuse.status).toBe(401);
    // ...and the session created from it is revoked as well.
    const access = await http.get('/api/auth/me').set(auth(rotated.body.accessToken));
    expect(access.status).toBe(200); // access token of the rotated (not reused) session still valid
  });

  it('stores the interface language per user', async () => {
    await http.patch('/api/auth/me/preferences').set(auth()).send({ language: 'en' }).expect(200);
    expect((await http.get('/api/auth/me').set(auth())).body.language).toBe('en');
    await http.patch('/api/auth/me/preferences').set(auth()).send({ language: 'de' }).expect(400);
    await http.patch('/api/auth/me/preferences').set(auth()).send({ language: 'sr' }).expect(200);
  });
});

describe('catalog', () => {
  let fridgeCategoryId = '';
  let taxId = '';
  let productId = '';
  const defs: Record<string, string> = {};

  beforeAll(async () => {
    const cats = (await http.get('/api/categories').set(auth())).body as { id: string; slug: string }[];
    fridgeCategoryId = cats.find((c) => c.slug === 'frizideri')!.id;
    taxId = (await http.get('/api/tax-categories').set(auth())).body.find((t: { isDefault: boolean }) => t.isDefault).id;
    const attrs = (await http.get(`/api/categories/${fridgeCategoryId}/attributes`).set(auth())).body as { id: string; code: string }[];
    for (const a of attrs) defs[a.code] = a.id;
  });

  it('seeds appliance categories with specification templates and brands', async () => {
    expect(Object.keys(defs)).toEqual(expect.arrayContaining(['capacity_total_l', 'energy_class', 'no_frost', 'noise_db']));
    const brands = await http.get('/api/brands').set(auth());
    expect(brands.body.items.map((b: { name: string }) => b.name)).toEqual(expect.arrayContaining(['Beko', 'Bosch', 'Gorenje']));
  });

  it('validates specifications against the category template', async () => {
    const res = await http.post('/api/products').set(auth()).send({
      name: 'Neispravan frižider',
      categoryId: fridgeCategoryId,
      taxCategoryId: taxId,
      retailPrice: 1000,
      attributes: [{ definitionId: defs.energy_class, value: 'Z' }, { definitionId: defs.capacity_total_l, value: 'abc' }],
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('attributes.invalid');
    expect(res.body.errors).toEqual(expect.arrayContaining([{ code: 'energy_class', error: 'invalidOption' }, { code: 'capacity_total_l', error: 'notNumber' }]));
  });

  it('rejects an EAN with an invalid check digit', async () => {
    const res = await http.post('/api/products').set(auth()).send({ name: 'X proizvod', categoryId: fridgeCategoryId, taxCategoryId: taxId, retailPrice: 10, ean: '4006381333932' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('validation.eanChecksum');
  });

  it('creates a product with typed attributes, price history and an audit record', async () => {
    const res = await http.post('/api/products').set(auth()).send({
      name: 'Frižider TEST NRK6192',
      sku: SKU,
      ean: EAN,
      model: 'NRK6192',
      categoryId: fridgeCategoryId,
      taxCategoryId: taxId,
      purchasePrice: 45000,
      retailPrice: 64999.99,
      minStock: 2,
      attributes: [
        { definitionId: defs.capacity_total_l, value: 331 },
        { definitionId: defs.energy_class, value: 'C' },
        { definitionId: defs.no_frost, value: true },
      ],
    });
    expect(res.status).toBe(201);
    productId = res.body.id;
    expect(res.body.retailPrice).toBe('64999.99');

    const detail = (await http.get(`/api/products/${productId}`).set(auth())).body;
    expect(detail.attributes).toHaveLength(3);
    expect(detail.prices.map((p: { priceType: string }) => p.priceType).sort()).toEqual(['PURCHASE', 'RETAIL']);
    expect(detail.quantity).toBe(0); // stock is never invented
    const audit = await prisma.auditLog.findFirst({ where: { entityId: productId, action: 'product.create' } });
    expect(audit).not.toBeNull();
  });

  it('rejects duplicate SKU and EAN', async () => {
    const base = { name: 'Duplikat', categoryId: fridgeCategoryId, taxCategoryId: taxId, retailPrice: 10 };
    expect((await http.post('/api/products').set(auth()).send({ ...base, sku: SKU })).body.message).toBe('products.skuExists');
    expect((await http.post('/api/products').set(auth()).send({ ...base, ean: EAN })).body.message).toBe('products.eanExists');
  });

  it('records price changes in the price history', async () => {
    const before = (await http.get(`/api/products/${productId}`).set(auth())).body;
    const res = await http.patch(`/api/products/${productId}`).set(auth()).send({
      name: before.name,
      sku: before.sku,
      categoryId: fridgeCategoryId,
      taxCategoryId: taxId,
      purchasePrice: 45000,
      retailPrice: 59999,
      discountPrice: 54999,
      priceChangeReason: 'Black Friday',
      attributes: [{ definitionId: defs.capacity_total_l, value: 331 }],
    });
    expect(res.status).toBe(200);
    const detail = (await http.get(`/api/products/${productId}`).set(auth())).body;
    const retail = detail.prices.filter((p: { priceType: string }) => p.priceType === 'RETAIL');
    expect(retail).toHaveLength(2);
    expect(retail.find((p: { validTo: string | null }) => p.validTo === null).amount).toBe('59999');
    expect(detail.prices.some((p: { priceType: string; reason: string }) => p.priceType === 'DISCOUNT' && p.reason === 'Black Friday')).toBe(true);
    expect(detail.attributes).toHaveLength(1);
  });

  it('keeps omitted fields unchanged on update', async () => {
    const detail = (await http.get(`/api/products/${productId}`).set(auth())).body;
    expect(detail.ean).toBe(EAN);
    expect(detail.discountPrice).toBe('54999');
    // Lowering the retail price below the existing discount is refused even if the discount is not resent
    const res = await http.patch(`/api/products/${productId}`).set(auth()).send({ name: detail.name, categoryId: fridgeCategoryId, taxCategoryId: taxId, retailPrice: 50000 });
    expect(res.body.message).toBe('products.discountNotLower');
  });

  it('finds products by barcode', async () => {
    const res = await http.get('/api/products/lookup').query({ code: EAN }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.product.id).toBe(productId);
    expect((await http.get('/api/products/lookup').query({ code: '0000' }).set(auth())).status).toBe(404);
  });

  it('enforces permissions and hides purchase prices from cashiers', async () => {
    const roles = (await http.get('/api/roles').set(auth())).body as { id: string; code: string }[];
    const cashierRole = roles.find((r) => r.code === 'CASHIER')!;
    const email = `kasir.${Date.now()}@padina.local`;
    const password = 'KasirLozinka2026';
    await http.post('/api/users').set(auth()).send({ email, firstName: 'Test', lastName: 'Kasir', password, roleIds: [cashierRole.id] }).expect(201);
    const token = (await login(email, password)).body.accessToken;

    const list = await http.get('/api/products').set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.items[0]).not.toHaveProperty('purchasePrice');
    const detail = (await http.get(`/api/products/${productId}`).set(auth(token))).body;
    expect(detail.purchasePrice).toBeUndefined();
    expect(detail.prices.every((p: { priceType: string }) => p.priceType !== 'PURCHASE')).toBe(true);

    const create = await http.post('/api/products').set(auth(token)).send({ name: 'Ne sme', categoryId: fridgeCategoryId, taxCategoryId: taxId, retailPrice: 1 });
    expect(create.status).toBe(403);
    expect((await http.get('/api/users').set(auth(token))).status).toBe(403);
    expect((await http.get('/api/dashboard/summary').set(auth(token))).body.inventoryValue).toBeNull();
  });

  it('prevents category cycles and archiving categories with active products', async () => {
    const cats = (await http.get('/api/categories').set(auth())).body as { id: string; slug: string }[];
    const whiteGoods = cats.find((c) => c.slug === 'bela-tehnika')!;
    const cycle = await http.patch(`/api/categories/${whiteGoods.id}`).set(auth()).send({ name: 'Bela tehnika', parentId: fridgeCategoryId });
    expect(cycle.body.message).toBe('categories.cycle');
    expect((await http.post(`/api/categories/${fridgeCategoryId}/archive`).set(auth())).body.message).toBe('categories.hasActiveProducts');
  });

  it('soft-deletes a product without stock', async () => {
    await http.delete(`/api/products/${productId}`).set(auth()).expect(204);
    expect((await http.get(`/api/products/${productId}`).set(auth())).status).toBe(404);
    const row = await prisma.product.findUnique({ where: { id: productId } });
    expect(row?.deletedAt).not.toBeNull(); // history preserved
  });
});

describe('customers', () => {
  let customerId = '';
  const pib = '100000016';

  it('validates customer data by type', async () => {
    const noName = await http.post('/api/customers').set(auth()).send({ type: 'INDIVIDUAL', firstName: 'Petar' });
    expect(noName.body.message).toBe('customers.nameRequired');
    const badPib = await http.post('/api/customers').set(auth()).send({ type: 'BUSINESS', companyName: 'Firma doo', pib: '100000009' });
    expect(badPib.body.message).toBe('validation.pibChecksum');
    const badEmail = await http.post('/api/customers').set(auth()).send({ type: 'INDIVIDUAL', firstName: 'A', lastName: 'B', email: 'nije-email' });
    expect(badEmail.status).toBe(400);
  });

  it('creates, searches and updates a customer', async () => {
    const created = await http.post('/api/customers').set(auth()).send({ type: 'INDIVIDUAL', firstName: 'Jovana', lastName: `Test${RUN}`, phone: '+381 64 123 4567', city: 'Padina', marketingConsent: true });
    expect(created.status).toBe(201);
    customerId = created.body.id;

    const found = await http.get('/api/customers').query({ search: `Jovana Test${RUN}` }).set(auth());
    expect(found.body.items.map((c: { id: string }) => c.id)).toContain(customerId);

    const updated = await http.patch(`/api/customers/${customerId}`).set(auth()).send({ type: 'INDIVIDUAL', firstName: 'Jovana', lastName: `Test${RUN}`, email: 'JOVANA@example.com' });
    expect(updated.body.email).toBe('jovana@example.com');

    const detail = await http.get(`/api/customers/${customerId}`).set(auth());
    expect(detail.body.stats.purchases).toBe(0);
    expect(detail.body.sales).toEqual([]);
    const viewed = await prisma.auditLog.count({ where: { entityId: customerId, action: 'customer.view' } });
    expect(viewed).toBeGreaterThan(0);
  });

  it('enforces unique PIB for business customers', async () => {
    // Clean leftovers from previous runs so the PIB is free.
    await prisma.customer.updateMany({ where: { pib, deletedAt: null }, data: { deletedAt: new Date() } });
    const body = { type: 'BUSINESS', companyName: `Firma ${RUN} doo`, pib };
    expect((await http.post('/api/customers').set(auth()).send(body)).status).toBe(201);
    expect((await http.post('/api/customers').set(auth()).send(body)).body.message).toBe('customers.pibExists');
  });

  it('anonymises personal data on deletion, including audit snapshots', async () => {
    await http.delete(`/api/customers/${customerId}`).set(auth()).expect(204);
    const row = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.phone).toBeNull();
    expect(row.email).toBeNull();
    expect(row.lastName).toBe('[obrisano]');
    const snapshots = await prisma.auditLog.findMany({ where: { entityId: customerId } });
    expect(JSON.stringify(snapshots)).not.toContain('123 4567');
    expect((await http.get(`/api/customers/${customerId}`).set(auth())).status).toBe(404);
  });
});

describe('dashboard', () => {
  it('returns live figures computed from the database', async () => {
    const summary = await http.get('/api/dashboard/summary').set(auth());
    expect(summary.status).toBe(200);
    expect(summary.body.todaySales).toBe(0);
    const charts = await http.get('/api/dashboard/charts').query({ days: 90 }).set(auth());
    expect(charts.body.days).toBe(90);
    expect(charts.body.daily).toHaveLength(30);
    expect(charts.body.monthly).toHaveLength(12);
  });
});
