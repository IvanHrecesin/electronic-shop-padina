import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PriceType, Prisma } from '@prisma/client';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/permissions';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { Paginated, skipTake } from '../common/pagination';
import { SequenceService } from '../common/sequence.service';
import { publicUrl, uploadRoot } from '../common/uploads';
import { isValidGtin } from '../common/utils';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { AttributeValidationError, buildAttributeRows, categoryChain, categoryDescendants } from './attributes';
import { ProductDto, ProductImageUpdateDto, ProductQuery } from './catalog.dto';

const listInclude = {
  brand: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, nameEn: true } },
  taxCategory: { select: { id: true, label: true, rate: true } },
  images: { where: { isPrimary: true }, take: 1, select: { url: true } },
} satisfies Prisma.ProductInclude;

const dec = (n: number | null | undefined) => (n === null || n === undefined ? null : new Prisma.Decimal(n));

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sequence: SequenceService,
  ) {}

  // ------------------------------------------------------------------ read

  async list(user: AuthUser, q: ProductQuery): Promise<Paginated<unknown>> {
    const companyId = user.companyId;
    const where: Prisma.ProductWhereInput = { companyId, deletedAt: null, status: q.status, brandId: q.brandId };

    if (q.categoryId) {
      const cats = await this.prisma.productCategory.findMany({ where: { companyId }, select: { id: true, parentId: true } });
      where.categoryId = { in: categoryDescendants(q.categoryId, cats) };
    }
    const s = q.search?.trim();
    if (s) {
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { sku: { contains: s, mode: 'insensitive' } },
        { model: { contains: s, mode: 'insensitive' } },
        { internalCode: { contains: s, mode: 'insensitive' } },
        { ean: { startsWith: s } },
        { brand: { name: { contains: s, mode: 'insensitive' } } },
      ];
    }
    if (q.stock) where.id = { in: await this.idsByStock(companyId, q.stock) };

    const orderBy: Prisma.ProductOrderByWithRelationInput = { [q.sortBy ?? 'name']: q.sortDir ?? (q.sortBy === 'createdAt' ? 'desc' : 'asc') };
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({ where, include: listInclude, orderBy, ...skipTake(q) }),
      this.prisma.product.count({ where }),
    ]);
    const stock = await this.stockTotals(rows.map((r) => r.id));
    const items = rows.map(({ images, ...p }) => {
      const st = stock.get(p.id) ?? { quantity: 0, reserved: 0 };
      return this.maskCost(user, {
        ...p,
        imageUrl: images[0]?.url ?? null,
        quantity: st.quantity,
        reserved: st.reserved,
        available: st.quantity - st.reserved,
      });
    });
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(user: AuthUser, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, companyId: user.companyId, deletedAt: null },
      include: {
        brand: true,
        category: { select: { id: true, name: true, nameEn: true, parentId: true } },
        taxCategory: true,
        defaultSupplier: { select: { id: true, name: true } },
        attributes: { include: { definition: true } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: { orderBy: { name: 'asc' } },
        stocks: { include: { warehouse: { select: { id: true, name: true, code: true } } } },
        prices: { orderBy: { validFrom: 'desc' }, take: 100, include: { changedBy: { select: { firstName: true, lastName: true } } } },
        supplierProducts: { include: { supplier: { select: { id: true, name: true } } } },
      },
    });
    if (!product) throw new NotFoundException('products.notFound');

    const [movements, purchases, serialGroups, salesAgg, warranties] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where: { productId: id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { warehouse: { select: { name: true } }, user: { select: { firstName: true, lastName: true } } },
      }),
      this.prisma.goodsReceiptItem.findMany({
        where: { productId: id, goodsReceipt: { status: 'POSTED' } },
        orderBy: { goodsReceipt: { receivedAt: 'desc' } },
        take: 30,
        include: { goodsReceipt: { select: { id: true, number: true, receivedAt: true, supplier: { select: { id: true, name: true } } } } },
      }),
      this.prisma.serialNumber.groupBy({ by: ['status'], where: { productId: id }, _count: true }),
      this.prisma.saleItem.aggregate({
        where: { productId: id, sale: { status: 'COMPLETED', type: 'SALE' } },
        _sum: { quantity: true, lineTotal: true },
      }),
      this.prisma.warranty.count({ where: { productId: id, status: 'ACTIVE' } }),
    ]);

    const quantity = product.stocks.reduce((a, s) => a + s.quantity, 0);
    const reserved = product.stocks.reduce((a, s) => a + s.reserved, 0);
    const canSeeCost = user.permissions.has(PERMISSIONS.PRODUCTS_VIEW_COST);

    return this.maskCost(user, {
      ...product,
      prices: canSeeCost ? product.prices : product.prices.filter((p) => p.priceType !== 'PURCHASE'),
      stocks: product.stocks.map((s) => (canSeeCost ? s : { ...s, averageCost: undefined })),
      purchaseHistory: canSeeCost ? purchases : [],
      supplierProducts: canSeeCost ? product.supplierProducts : product.supplierProducts.map((sp) => ({ ...sp, price: undefined })),
      stockMovements: movements.map((m) => (canSeeCost ? m : { ...m, unitCost: undefined })),
      serialCounts: Object.fromEntries(serialGroups.map((g) => [g.status, g._count])),
      soldQuantity: salesAgg._sum.quantity ?? 0,
      soldValue: salesAgg._sum.lineTotal ?? new Prisma.Decimal(0),
      activeWarranties: warranties,
      quantity,
      reserved,
      available: quantity - reserved,
    });
  }

  /** Exact lookup used by barcode scanners: EAN, SKU, internal code, variant EAN/SKU or serial number. */
  async lookup(user: AuthUser, code: string) {
    const c = code.trim();
    if (!c) throw new BadRequestException('validation.required');
    const companyId = user.companyId;
    const base: Prisma.ProductWhereInput = { companyId, deletedAt: null };
    let product = await this.prisma.product.findFirst({
      where: { ...base, OR: [{ ean: c }, { sku: { equals: c, mode: 'insensitive' } }, { internalCode: c }] },
      select: { id: true },
    });
    let matchedBy: 'product' | 'variant' | 'serial' = 'product';
    let serial: { id: string; serialNumber: string; status: string } | null = null;
    if (!product) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { product: base, OR: [{ ean: c }, { sku: c }] },
        select: { productId: true },
      });
      if (variant) {
        product = { id: variant.productId };
        matchedBy = 'variant';
      }
    }
    if (!product) {
      const sn = await this.prisma.serialNumber.findFirst({
        where: { companyId, serialNumber: c, product: base },
        select: { id: true, serialNumber: true, status: true, productId: true },
      });
      if (sn) {
        product = { id: sn.productId };
        matchedBy = 'serial';
        serial = { id: sn.id, serialNumber: sn.serialNumber, status: sn.status };
      }
    }
    if (!product) throw new NotFoundException('products.barcodeNotFound');
    const row = await this.prisma.product.findUniqueOrThrow({ where: { id: product.id }, include: listInclude });
    const stock = (await this.stockTotals([row.id])).get(row.id) ?? { quantity: 0, reserved: 0 };
    const { images, ...p } = row;
    return {
      matchedBy,
      serial,
      product: this.maskCost(user, {
        ...p,
        imageUrl: images[0]?.url ?? null,
        quantity: stock.quantity,
        reserved: stock.reserved,
        available: stock.quantity - stock.reserved,
      }),
    };
  }

  async compare(user: AuthUser, ids: string[]) {
    const unique = [...new Set(ids)].slice(0, 4);
    if (unique.length < 2) throw new BadRequestException('products.compareMin');
    const products = await this.prisma.product.findMany({
      where: { id: { in: unique }, companyId: user.companyId, deletedAt: null },
      include: {
        brand: { select: { name: true } },
        category: { select: { name: true, nameEn: true } },
        images: { where: { isPrimary: true }, take: 1 },
        attributes: { include: { definition: true } },
      },
    });
    const stock = await this.stockTotals(products.map((p) => p.id));
    const definitions = new Map<string, Prisma.AttributeDefinitionGetPayload<object>>();
    for (const p of products) for (const a of p.attributes) definitions.set(a.definitionId, a.definition);
    return {
      definitions: [...definitions.values()].sort((a, b) => a.sortOrder - b.sortOrder),
      products: unique
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is (typeof products)[number] => !!p)
        .map((p) => this.maskCost(user, { ...p, available: (stock.get(p.id)?.quantity ?? 0) - (stock.get(p.id)?.reserved ?? 0) })),
    };
  }

  // ----------------------------------------------------------------- write

  async create(ctx: RequestContext, dto: ProductDto) {
    const companyId = ctx.user.companyId;
    await this.validateRefs(companyId, dto);
    this.validatePrices(dto);
    const attributeRows = await this.attributeRows(companyId, dto.categoryId, dto.attributes ?? []);

    return this.prisma.$transaction(async (tx) => {
      const sku = dto.sku?.trim() || (await this.sequence.next(tx, companyId, 'PRODUCT_SKU', 'PAD')).replace(/-\d{4}-/, '-');
      await this.assertUnique(tx, companyId, sku, dto.ean);
      const { attributes: _a, priceChangeReason, ...fields } = dto;
      const product = await tx.product.create({
        data: {
          ...fields,
          ean: dto.ean || null,
          sku,
          companyId,
          purchasePrice: dec(dto.purchasePrice ?? 0)!,
          retailPrice: dec(dto.retailPrice)!,
          discountPrice: dec(dto.discountPrice),
          weightKg: dec(dto.weightKg),
          attributes: { create: attributeRows },
        },
      });
      const priceRows: Prisma.ProductPriceCreateManyInput[] = [
        { productId: product.id, priceType: 'PURCHASE', amount: product.purchasePrice, changedById: ctx.user.id, reason: priceChangeReason ?? 'initial' },
        { productId: product.id, priceType: 'RETAIL', amount: product.retailPrice, changedById: ctx.user.id, reason: priceChangeReason ?? 'initial' },
      ];
      if (product.discountPrice) {
        priceRows.push({ productId: product.id, priceType: 'DISCOUNT', amount: product.discountPrice, changedById: ctx.user.id, reason: priceChangeReason ?? 'initial' });
      }
      await tx.productPrice.createMany({ data: priceRows });
      await this.audit.log(ctx, 'product.create', 'Product', product.id, { after: { ...product, attributes: attributeRows } }, tx);
      return product;
    });
  }

  async update(ctx: RequestContext, id: string, dto: ProductDto) {
    const companyId = ctx.user.companyId;
    const before = await this.prisma.product.findFirst({ where: { id, companyId, deletedAt: null }, include: { attributes: true } });
    if (!before) throw new NotFoundException('products.notFound');
    await this.validateRefs(companyId, dto);
    // Validate against the discount that will be in effect after the update.
    const effectiveDiscount = dto.discountPrice === undefined ? (before.discountPrice ? Number(before.discountPrice) : null) : dto.discountPrice;
    this.validatePrices({ ...dto, discountPrice: effectiveDiscount });
    // Specifications are replaced only when sent; a category change always re-validates them.
    const categoryChanged = dto.categoryId !== before.categoryId;
    if (dto.attributes === undefined && categoryChanged) dto.attributes = [];
    const attributeRows = dto.attributes === undefined ? [] : await this.attributeRows(companyId, dto.categoryId, dto.attributes);

    return this.prisma.$transaction(async (tx) => {
      const sku = dto.sku?.trim() || before.sku;
      await this.assertUnique(tx, companyId, sku, dto.ean, id);
      const { attributes: _a, priceChangeReason, ...fields } = dto;
      const after = await tx.product.update({
        where: { id },
        data: {
          ...fields,
          sku,
          // Omitted field = unchanged; explicit null/empty = cleared.
          ean: dto.ean === undefined ? undefined : dto.ean || null,
          // Users who cannot see purchase prices can never overwrite them.
          purchasePrice:
            ctx.user.permissions.has(PERMISSIONS.PRODUCTS_VIEW_COST) && dto.purchasePrice !== undefined
              ? dec(dto.purchasePrice)!
              : before.purchasePrice,
          retailPrice: dec(dto.retailPrice)!,
          discountPrice: dto.discountPrice === undefined ? undefined : dec(dto.discountPrice),
          weightKg: dto.weightKg === undefined ? undefined : dec(dto.weightKg),
        },
      });
      if (dto.attributes !== undefined) {
        await tx.productAttribute.deleteMany({ where: { productId: id } });
        if (attributeRows.length) {
          await tx.productAttribute.createMany({ data: attributeRows.map((r) => ({ ...r, productId: id })) });
        }
      }
      const changes: [PriceType, Prisma.Decimal | null, Prisma.Decimal | null][] = [
        ['PURCHASE', before.purchasePrice, after.purchasePrice],
        ['RETAIL', before.retailPrice, after.retailPrice],
        ['DISCOUNT', before.discountPrice, after.discountPrice],
      ];
      for (const [type, oldV, newV] of changes) {
        const same = oldV === null ? newV === null : newV !== null && oldV.equals(newV);
        if (same) continue;
        await this.recordPrice(tx, id, type, newV, ctx.user.id, priceChangeReason);
      }
      await this.audit.log(ctx, 'product.update', 'Product', id, { before, after: { ...after, attributes: attributeRows } }, tx);
      return after;
    });
  }

  /** Soft delete. Refused while the product still has stock or units in the shop. */
  async remove(ctx: RequestContext, id: string) {
    const companyId = ctx.user.companyId;
    const product = await this.prisma.product.findFirst({ where: { id, companyId, deletedAt: null } });
    if (!product) throw new NotFoundException('products.notFound');
    const stock = (await this.stockTotals([id])).get(id);
    if (stock && (stock.quantity !== 0 || stock.reserved !== 0)) throw new ConflictException('products.hasStock');
    const activeUnits = await this.prisma.serialNumber.count({
      where: { productId: id, status: { in: ['IN_STOCK', 'RESERVED', 'AWAITING_DELIVERY', 'IN_SERVICE'] } },
    });
    if (activeUnits) throw new ConflictException('products.hasActiveSerials');
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: { deletedAt: new Date(), status: 'INACTIVE' } });
      await this.audit.log(ctx, 'product.delete', 'Product', id, { before: product }, tx);
    });
  }

  // ---------------------------------------------------------------- images

  async addImage(ctx: RequestContext, productId: string, file: Express.Multer.File) {
    await this.assertProduct(ctx.user.companyId, productId);
    return this.prisma.$transaction(async (tx) => {
      const count = await tx.productImage.count({ where: { productId } });
      const image = await tx.productImage.create({
        data: {
          productId,
          url: publicUrl('products', file.filename),
          fileName: file.originalname.slice(0, 200),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          sortOrder: count,
          isPrimary: count === 0,
        },
      });
      await this.audit.log(ctx, 'product.image_add', 'Product', productId, { after: image }, tx);
      return image;
    });
  }

  async updateImage(ctx: RequestContext, productId: string, imageId: string, dto: ProductImageUpdateDto) {
    await this.assertProduct(ctx.user.companyId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException();
    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
      const after = await tx.productImage.update({ where: { id: imageId }, data: dto });
      await this.audit.log(ctx, 'product.image_update', 'Product', productId, { before: image, after }, tx);
      return after;
    });
  }

  async removeImage(ctx: RequestContext, productId: string, imageId: string) {
    await this.assertProduct(ctx.user.companyId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException();
    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: imageId } });
      if (image.isPrimary) {
        const next = await tx.productImage.findFirst({ where: { productId }, orderBy: { sortOrder: 'asc' } });
        if (next) await tx.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
      }
      await this.audit.log(ctx, 'product.image_delete', 'Product', productId, { before: image }, tx);
    });
    const path = resolve(uploadRoot(), image.url.replace(/^\/uploads\//, ''));
    if (path.startsWith(uploadRoot())) await unlink(path).catch(() => undefined);
  }

  // --------------------------------------------------------------- helpers

  private maskCost<T extends { purchasePrice?: unknown }>(user: AuthUser, p: T): T {
    if (user.permissions.has(PERMISSIONS.PRODUCTS_VIEW_COST)) return p;
    return { ...p, purchasePrice: undefined };
  }

  private async stockTotals(ids: string[]) {
    if (!ids.length) return new Map<string, { quantity: number; reserved: number }>();
    const groups = await this.prisma.stock.groupBy({
      by: ['productId'],
      where: { productId: { in: ids } },
      _sum: { quantity: true, reserved: true },
    });
    return new Map(groups.map((g) => [g.productId, { quantity: g._sum.quantity ?? 0, reserved: g._sum.reserved ?? 0 }]));
  }

  private async idsByStock(companyId: string, mode: 'in' | 'low' | 'out') {
    const having =
      mode === 'out'
        ? Prisma.sql`COALESCE(SUM(s.quantity), 0) <= 0`
        : mode === 'low'
          ? Prisma.sql`p."minStock" > 0 AND COALESCE(SUM(s.quantity), 0) <= p."minStock"`
          : Prisma.sql`COALESCE(SUM(s.quantity), 0) > 0`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "Product" p
      LEFT JOIN "Stock" s ON s."productId" = p.id
      WHERE p."companyId" = ${companyId}::uuid AND p."deletedAt" IS NULL
      GROUP BY p.id, p."minStock"
      HAVING ${having}`;
    return rows.map((r) => r.id);
  }

  private async recordPrice(tx: Tx, productId: string, priceType: PriceType, amount: Prisma.Decimal | null, userId: string, reason?: string) {
    const now = new Date();
    await tx.productPrice.updateMany({ where: { productId, priceType, validTo: null }, data: { validTo: now } });
    await tx.productPrice.create({ data: { productId, priceType, amount, validFrom: now, changedById: userId, reason } });
  }

  private validatePrices(dto: ProductDto) {
    if (dto.discountPrice !== null && dto.discountPrice !== undefined && dto.discountPrice >= dto.retailPrice) {
      throw new BadRequestException('products.discountNotLower');
    }
    if (dto.ean && !isValidGtin(dto.ean)) throw new BadRequestException('validation.eanChecksum');
  }

  private async validateRefs(companyId: string, dto: ProductDto) {
    const [category, tax, brand, supplier] = await Promise.all([
      this.prisma.productCategory.findFirst({ where: { id: dto.categoryId, companyId } }),
      this.prisma.taxCategory.findFirst({ where: { id: dto.taxCategoryId, companyId, isActive: true } }),
      dto.brandId ? this.prisma.productBrand.findFirst({ where: { id: dto.brandId, companyId } }) : Promise.resolve(true),
      dto.defaultSupplierId ? this.prisma.supplier.findFirst({ where: { id: dto.defaultSupplierId, companyId, deletedAt: null } }) : Promise.resolve(true),
    ]);
    if (!category) throw new BadRequestException('categories.notFound');
    if (!category.isActive) throw new BadRequestException('categories.archived');
    if (!tax) throw new BadRequestException('products.taxNotFound');
    if (!brand) throw new BadRequestException('brands.notFound');
    if (!supplier) throw new BadRequestException('suppliers.notFound');
  }

  private async attributeRows(companyId: string, categoryId: string, inputs: NonNullable<ProductDto['attributes']>) {
    const cats = await this.prisma.productCategory.findMany({ where: { companyId }, select: { id: true, parentId: true } });
    const definitions = await this.prisma.attributeDefinition.findMany({
      where: { companyId, categoryId: { in: categoryChain(categoryId, cats) } },
    });
    try {
      return buildAttributeRows(definitions, inputs);
    } catch (e) {
      if (e instanceof AttributeValidationError) {
        throw new BadRequestException({ message: 'attributes.invalid', errors: e.errors });
      }
      throw e;
    }
  }

  private async assertUnique(tx: Tx, companyId: string, sku: string, ean?: string | null, excludeId?: string) {
    const not = excludeId ? { NOT: { id: excludeId } } : {};
    const skuTaken = await tx.product.findFirst({ where: { companyId, sku, ...not }, select: { id: true } });
    if (skuTaken) throw new ConflictException('products.skuExists');
    if (ean) {
      const eanTaken = await tx.product.findFirst({ where: { companyId, ean, deletedAt: null, ...not }, select: { id: true } });
      if (eanTaken) throw new ConflictException('products.eanExists');
    }
  }

  private async assertProduct(companyId: string, id: string) {
    const exists = await this.prisma.product.findFirst({ where: { id, companyId, deletedAt: null }, select: { id: true } });
    if (!exists) throw new NotFoundException('products.notFound');
  }
}
