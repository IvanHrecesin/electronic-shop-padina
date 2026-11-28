/**
 * Base seed - safe to run repeatedly (idempotent) and in production.
 * Creates: permissions, system roles, the company shell (NO invented legal data),
 * default location/warehouse, VAT categories, appliance categories with
 * specification templates, initial brand list and the first super administrator.
 */
import { AttributeDataType, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ALL_PERMISSIONS, permissionModule, SYSTEM_ROLES } from '../backend/src/auth/permissions';
import { slugify } from '../backend/src/common/utils';

const envFile = resolve(__dirname, '..', '.env');
if (existsSync(envFile) && !process.env.DATABASE_URL) process.loadEnvFile(envFile);

const prisma = new PrismaClient();

const EU_NEW = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const EU_MIXED = ['A+++', 'A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

type AttrSeed = {
  code: string;
  sr: string;
  en: string;
  type: AttributeDataType;
  unit?: string;
  options?: string[];
  filterable?: boolean;
};

type CategorySeed = { name: string; en: string; attrs?: AttrSeed[]; children?: CategorySeed[] };

const num = (code: string, sr: string, en: string, unit?: string, filterable = false): AttrSeed => ({ code, sr, en, type: 'NUMBER', unit, filterable });
const bool = (code: string, sr: string, en: string, filterable = true): AttrSeed => ({ code, sr, en, type: 'BOOLEAN', filterable });
const sel = (code: string, sr: string, en: string, options: string[], filterable = true): AttrSeed => ({ code, sr, en, type: 'SELECT', options, filterable });
const text = (code: string, sr: string, en: string): AttrSeed => ({ code, sr, en, type: 'TEXT' });
const energy = (options = EU_NEW) => sel('energy_class', 'Energetski razred', 'Energy class', options);

const CATEGORIES: CategorySeed[] = [
  {
    name: 'Bela tehnika',
    en: 'White goods',
    children: [
      {
        name: 'Frižideri',
        en: 'Refrigerators',
        attrs: [
          num('capacity_total_l', 'Ukupna zapremina', 'Total capacity', 'L', true),
          num('capacity_fridge_l', 'Zapremina frižidera', 'Fridge capacity', 'L'),
          num('capacity_freezer_l', 'Zapremina zamrzivača', 'Freezer capacity', 'L'),
          energy(),
          num('doors', 'Broj vrata', 'Number of doors', undefined, true),
          bool('no_frost', 'No Frost', 'No Frost'),
          num('annual_energy_kwh', 'Godišnja potrošnja energije', 'Annual energy consumption', 'kWh'),
          num('noise_db', 'Nivo buke', 'Noise level', 'dB'),
        ],
      },
      {
        name: 'Zamrzivači',
        en: 'Freezers',
        attrs: [
          num('capacity_l', 'Zapremina', 'Capacity', 'L', true),
          sel('freezer_type', 'Tip zamrzivača', 'Freezer type', ['chest', 'upright']),
          energy(),
          bool('no_frost', 'No Frost', 'No Frost'),
          num('annual_energy_kwh', 'Godišnja potrošnja energije', 'Annual energy consumption', 'kWh'),
          num('noise_db', 'Nivo buke', 'Noise level', 'dB'),
        ],
      },
      {
        name: 'Veš mašine',
        en: 'Washing machines',
        attrs: [
          num('capacity_kg', 'Kapacitet', 'Capacity', 'kg', true),
          num('spin_rpm', 'Broj obrtaja centrifuge', 'Spin speed', 'o/min', true),
          energy(),
          num('programs', 'Broj programa', 'Number of programs'),
          bool('inverter_motor', 'Inverter motor', 'Inverter motor'),
          bool('steam', 'Funkcija pare', 'Steam function'),
        ],
      },
      {
        name: 'Mašine za sušenje veša',
        en: 'Dryers',
        attrs: [
          num('capacity_kg', 'Kapacitet', 'Capacity', 'kg', true),
          bool('heat_pump', 'Toplotna pumpa', 'Heat pump'),
          energy(EU_MIXED),
          num('programs', 'Broj programa sušenja', 'Drying programs'),
        ],
      },
      {
        name: 'Mašine za pranje sudova',
        en: 'Dishwashers',
        attrs: [
          num('place_settings', 'Broj kompleta posuđa', 'Place settings', undefined, true),
          energy(),
          num('water_l', 'Potrošnja vode', 'Water consumption', 'L'),
          num('noise_db', 'Nivo buke', 'Noise level', 'dB'),
          sel('installation', 'Ugradnja', 'Installation', ['freestanding', 'built_in']),
        ],
      },
      {
        name: 'Šporeti',
        en: 'Cookers',
        attrs: [
          sel('cooker_type', 'Tip', 'Type', ['electric', 'gas', 'combined']),
          num('cooking_zones', 'Broj grejnih zona', 'Cooking zones'),
          num('oven_capacity_l', 'Zapremina rerne', 'Oven capacity', 'L'),
          num('power_w', 'Snaga', 'Power', 'W'),
          energy(EU_MIXED),
        ],
      },
      {
        name: 'Rerne',
        en: 'Ovens',
        attrs: [
          sel('oven_type', 'Tip', 'Type', ['electric', 'gas', 'steam', 'microwave_combi']),
          num('oven_capacity_l', 'Zapremina rerne', 'Oven capacity', 'L', true),
          num('power_w', 'Snaga', 'Power', 'W'),
          energy(EU_MIXED),
          bool('pyrolysis', 'Pirolitičko čišćenje', 'Pyrolytic cleaning'),
        ],
      },
      {
        name: 'Ploče za kuvanje',
        en: 'Hobs',
        attrs: [
          sel('hob_type', 'Tip', 'Type', ['induction', 'ceramic', 'gas', 'electric']),
          num('cooking_zones', 'Broj grejnih zona', 'Cooking zones', undefined, true),
          num('power_w', 'Snaga', 'Power', 'W'),
        ],
      },
    ],
  },
  {
    name: 'Klima uređaji',
    en: 'Air conditioners',
    attrs: [
      num('cooling_kw', 'Kapacitet hlađenja', 'Cooling capacity', 'kW', true),
      num('heating_kw', 'Kapacitet grejanja', 'Heating capacity', 'kW'),
      num('btu', 'Kapacitet', 'Capacity', 'BTU', true),
      energy(EU_MIXED),
      bool('inverter', 'Inverter tehnologija', 'Inverter technology'),
      bool('wifi', 'Wi-Fi podrška', 'Wi-Fi support'),
      sel('refrigerant', 'Rashladni gas', 'Refrigerant type', ['R32', 'R410A', 'R290']),
    ],
  },
  {
    name: 'Televizori',
    en: 'TVs',
    attrs: [
      num('screen_inch', 'Dijagonala ekrana', 'Screen size', '"', true),
      sel('resolution', 'Rezolucija', 'Resolution', ['HD', 'Full HD', '4K UHD', '8K']),
      sel('display_tech', 'Tehnologija ekrana', 'Display technology', ['LED', 'QLED', 'Mini LED', 'OLED', 'QD-OLED']),
      bool('smart_tv', 'Smart TV', 'Smart TV'),
      sel('os', 'Operativni sistem', 'Operating system', ['Tizen', 'webOS', 'Google TV', 'Android TV', 'VIDAA', 'Titan OS', 'Linux', 'other']),
      num('hdmi_ports', 'Broj HDMI portova', 'HDMI ports'),
      num('refresh_hz', 'Osvežavanje ekrana', 'Refresh rate', 'Hz', true),
      energy(),
    ],
  },
  {
    name: 'Mali kućni aparati',
    en: 'Small appliances',
    attrs: [
      num('power_w', 'Snaga', 'Power', 'W'),
      num('capacity_l', 'Kapacitet', 'Capacity', 'L'),
      text('material', 'Materijal', 'Material'),
      text('features', 'Funkcije', 'Features'),
      text('accessories', 'Dodatna oprema', 'Accessories'),
    ],
    children: [
      {
        name: 'Aparati za kafu',
        en: 'Coffee machines',
        attrs: [
          sel('coffee_type', 'Tip aparata', 'Machine type', ['espresso', 'capsule', 'filter', 'bean_to_cup']),
          num('pressure_bar', 'Pritisak', 'Pressure', 'bar'),
          bool('milk_frother', 'Penilica za mleko', 'Milk frother'),
        ],
      },
      { name: 'Mikrotalasne rerne', en: 'Microwaves', attrs: [bool('grill', 'Grill funkcija', 'Grill function'), sel('installation', 'Ugradnja', 'Installation', ['freestanding', 'built_in'])] },
      { name: 'Usisivači', en: 'Vacuum cleaners', attrs: [sel('vacuum_type', 'Tip usisivača', 'Vacuum type', ['bagged', 'bagless', 'cordless', 'robot', 'wet_dry'])] },
      { name: 'Mali kuhinjski aparati', en: 'Small kitchen appliances' },
    ],
  },
];

/** Initial examples from the specification - fully editable in the Brands module. */
const BRANDS = ['Beko', 'Bosch', 'Samsung', 'LG', 'Gorenje', 'Hisense', 'Whirlpool', 'Candy', 'Electrolux', 'Vox', 'Tesla', 'Miele', 'Philips', 'Tefal', 'Rowenta'];

async function seedCategories(companyId: string, nodes: CategorySeed[], parentId: string | null) {
  for (const [index, node] of nodes.entries()) {
    const slug = slugify(node.name);
    const category = await prisma.productCategory.upsert({
      where: { companyId_slug: { companyId, slug } },
      create: { companyId, name: node.name, nameEn: node.en, slug, parentId, sortOrder: index },
      update: {},
    });
    for (const [i, a] of (node.attrs ?? []).entries()) {
      await prisma.attributeDefinition.upsert({
        where: { categoryId_code: { categoryId: category.id, code: a.code } },
        create: {
          companyId,
          categoryId: category.id,
          code: a.code,
          labelSr: a.sr,
          labelEn: a.en,
          dataType: a.type,
          unit: a.unit,
          options: a.options,
          isFilterable: a.filterable ?? false,
          sortOrder: i,
        },
        update: {},
      });
    }
    if (node.children) await seedCategories(companyId, node.children, category.id);
  }
}

async function main() {
  // 1. Permissions
  for (const code of ALL_PERMISSIONS) {
    await prisma.permission.upsert({ where: { code }, create: { code, module: permissionModule(code) }, update: { module: permissionModule(code) } });
  }
  const permissions = await prisma.permission.findMany();
  const permId = new Map(permissions.map((p) => [p.code, p.id]));

  // 2. Company shell - legal data is entered by the owner in Settings.
  let company = await prisma.company.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!company) {
    company = await prisma.company.create({ data: { name: 'Electronic Shop Padina' } });
    console.log('✔ Company created');
  }
  const companyId = company.id;
  await prisma.companySettings.upsert({ where: { companyId }, create: { companyId }, update: {} });

  // 3. System roles (permissions are re-synced on every run)
  for (const def of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { companyId_code: { companyId, code: def.code } },
      create: { companyId, code: def.code, name: def.name, description: def.description, isSystem: true },
      update: { name: def.name, description: def.description, isSystem: true },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: def.permissions.map((code) => ({ roleId: role.id, permissionId: permId.get(code)! })),
    });
  }
  console.log(`✔ ${ALL_PERMISSIONS.length} permissions, ${SYSTEM_ROLES.length} roles`);

  // 4. Default location + warehouse (only for a brand-new installation)
  if ((await prisma.businessLocation.count({ where: { companyId } })) === 0) {
    const location = await prisma.businessLocation.create({ data: { companyId, code: 'MP01', name: 'Maloprodaja 1' } });
    await prisma.warehouse.create({ data: { companyId, locationId: location.id, code: 'MAG01', name: 'Glavni magacin', type: 'STORE', isDefault: true } });
    console.log('✔ Default location and warehouse');
  }

  // 5. VAT categories (Law on VAT: general 20%, special 10%).
  //    The fiscal label must match the tax labels configured on the PFR - verify in Settings.
  if ((await prisma.taxCategory.count({ where: { companyId } })) === 0) {
    await prisma.taxCategory.createMany({
      data: [
        { companyId, code: 'PDV20', label: 'Ђ', name: 'Opšta stopa PDV 20%', rate: 20, isDefault: true },
        { companyId, code: 'PDV10', label: 'Е', name: 'Posebna stopa PDV 10%', rate: 10 },
      ],
    });
    console.log('✔ VAT categories');
  }

  // 6. Catalog structure
  await seedCategories(companyId, CATEGORIES, null);
  for (const name of BRANDS) {
    const slug = slugify(name);
    await prisma.productBrand.upsert({ where: { companyId_slug: { companyId, slug } }, create: { companyId, name, slug }, update: {} });
  }
  console.log('✔ Categories, specification templates and brands');

  // 7. First super administrator
  const email = (process.env.SEED_ADMIN_EMAIL ?? '').toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD ?? '';
  if (!email || !password) throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set');
  if (process.env.NODE_ENV === 'production' && password === 'ChangeMe!2026') {
    throw new Error('Refusing to create the production administrator with the example password');
  }
  if (!(await prisma.user.findUnique({ where: { email } }))) {
    const role = await prisma.role.findUniqueOrThrow({ where: { companyId_code: { companyId, code: 'SUPER_ADMIN' } } });
    await prisma.user.create({
      data: {
        companyId,
        email,
        firstName: 'Super',
        lastName: 'Administrator',
        passwordHash: await bcrypt.hash(password, 12),
        roles: { create: [{ roleId: role.id }] },
      },
    });
    console.log(`✔ Super administrator ${email} created - change the password after first login`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
