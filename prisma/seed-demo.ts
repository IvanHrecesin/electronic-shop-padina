/**
 * OPTIONAL development-only demo catalog (products without any stock).
 * Never runs in production. Stock is never invented - it can only enter the
 * system through documented goods receipts.
 */
import { PrismaClient } from '@prisma/client';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(__dirname, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (process.env.NODE_ENV === 'production') {
  console.error('Demo seed is disabled in production.');
  process.exit(1);
}

const prisma = new PrismaClient();

const DEMO = [
  { cat: 'frizideri', brand: 'beko', name: 'Kombinovani frižider DEMO-RF350', model: 'DEMO-RF350', price: 59999, attrs: { capacity_total_l: 350, energy_class: 'D', doors: 2, no_frost: true } },
  { cat: 'ves-masine', brand: 'bosch', name: 'Veš mašina DEMO-WM8', model: 'DEMO-WM8', price: 54999, attrs: { capacity_kg: 8, spin_rpm: 1400, energy_class: 'A', inverter_motor: true } },
  { cat: 'masine-za-pranje-sudova', brand: 'gorenje', name: 'Mašina za sudove DEMO-DW13', model: 'DEMO-DW13', price: 44999, attrs: { place_settings: 13, energy_class: 'E' } },
  { cat: 'televizori', brand: 'samsung', name: 'Televizor 55" DEMO-TV55', model: 'DEMO-TV55', price: 69999, attrs: { screen_inch: 55, resolution: '4K UHD', smart_tv: true } },
  { cat: 'klima-uredjaji', brand: 'vox', name: 'Klima uređaj 12000 BTU DEMO-AC12', model: 'DEMO-AC12', price: 39999, attrs: { btu: 12000, inverter: true, wifi: true } },
  { cat: 'aparati-za-kafu', brand: 'philips', name: 'Espresso aparat DEMO-CM1', model: 'DEMO-CM1', price: 19999, attrs: { coffee_type: 'espresso', pressure_bar: 15 } },
];

async function main() {
  const company = await prisma.company.findFirstOrThrow({ orderBy: { createdAt: 'asc' } });
  const tax = await prisma.taxCategory.findFirstOrThrow({ where: { companyId: company.id, isDefault: true } });
  for (const [i, d] of DEMO.entries()) {
    const sku = `DEMO-${String(i + 1).padStart(3, '0')}`;
    if (await prisma.product.findFirst({ where: { companyId: company.id, sku } })) continue;
    const category = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id, slug: d.cat } });
    const brand = await prisma.productBrand.findFirst({ where: { companyId: company.id, slug: d.brand } });
    const defs = await prisma.attributeDefinition.findMany({ where: { categoryId: { in: [category.id, ...(category.parentId ? [category.parentId] : [])] } } });
    await prisma.product.create({
      data: {
        companyId: company.id,
        sku,
        name: d.name,
        model: d.model,
        brandId: brand?.id,
        categoryId: category.id,
        taxCategoryId: tax.id,
        retailPrice: d.price,
        purchasePrice: Math.round(d.price * 0.75),
        minStock: 2,
        description: 'DEMO proizvod za testiranje - nije stvarni artikal.',
        attributes: {
          create: Object.entries(d.attrs).flatMap(([code, v]) => {
            const def = defs.find((x) => x.code === code);
            if (!def) return [];
            return [{
              definitionId: def.id,
              valueNumber: typeof v === 'number' ? v : null,
              valueBoolean: typeof v === 'boolean' ? v : null,
              valueText: typeof v === 'string' ? v : null,
            }];
          }),
        },
        prices: { create: [{ priceType: 'RETAIL', amount: d.price, reason: 'demo' }] },
      },
    });
  }
  console.log('✔ Demo products created (no stock).');
}

main().finally(() => prisma.$disconnect());
