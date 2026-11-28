import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { skipTake } from '../common/pagination';
import { SequenceService } from '../common/sequence.service';
import { PrismaService } from '../prisma/prisma.service';
import { netUnitCost, normaliseSerials, weightedAverageCost } from './costing';
import { GoodsReceiptDto, GoodsReceiptQuery } from './inventory.dto';

const detailInclude = {
  supplier: { select: { id: true, name: true, pib: true } },
  warehouse: { select: { id: true, name: true, code: true } },
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: { select: { id: true, name: true, sku: true, model: true, trackSerial: true, unit: true } },
      serialNumbers: { select: { id: true, serialNumber: true, status: true }, orderBy: { serialNumber: 'asc' } },
    },
  },
} satisfies Prisma.GoodsReceiptInclude;

@Injectable()
export class GoodsReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sequence: SequenceService,
  ) {}

  async list(user: AuthUser, q: GoodsReceiptQuery) {
    const s = q.search?.trim();
    const where: Prisma.GoodsReceiptWhereInput = {
      companyId: user.companyId,
      status: q.status,
      supplierId: q.supplierId,
      ...(s && {
        OR: [
          { number: { contains: s, mode: 'insensitive' } },
          { supplierInvoiceNumber: { contains: s, mode: 'insensitive' } },
          { supplier: { name: { contains: s, mode: 'insensitive' } } },
        ],
      }),
    };
    const [items, total] = await Promise.all([
      this.prisma.goodsReceipt.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { supplier: { select: { id: true, name: true } }, warehouse: { select: { name: true } }, _count: { select: { items: true } } },
        ...skipTake(q),
      }),
      this.prisma.goodsReceipt.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(user: AuthUser, id: string) {
    const receipt = await this.prisma.goodsReceipt.findFirst({ where: { id, companyId: user.companyId }, include: detailInclude });
    if (!receipt) throw new NotFoundException('goodsReceipts.notFound');
    return receipt;
  }

  async create(ctx: RequestContext, dto: GoodsReceiptDto) {
    const companyId = ctx.user.companyId;
    const prepared = await this.prepare(companyId, dto);
    return this.prisma.$transaction(async (tx) => {
      const number = await this.sequence.next(tx, companyId, 'GOODS_RECEIPT', 'PRJ');
      const receipt = await tx.goodsReceipt.create({
        data: { companyId, number, ...this.header(dto), total: prepared.total, items: { create: prepared.items } },
        include: { items: true },
      });
      await this.audit.log(ctx, 'goodsReceipt.create', 'GoodsReceipt', receipt.id, { after: receipt }, tx);
      return receipt;
    });
  }

  async update(ctx: RequestContext, id: string, dto: GoodsReceiptDto) {
    const companyId = ctx.user.companyId;
    const before = await this.prisma.goodsReceipt.findFirst({ where: { id, companyId }, include: { items: true } });
    if (!before) throw new NotFoundException('goodsReceipts.notFound');
    if (before.status !== 'DRAFT') throw new ConflictException('goodsReceipts.notDraft');
    const prepared = await this.prepare(companyId, dto);
    return this.prisma.$transaction(async (tx) => {
      // Re-check the status inside the transaction (another user may have posted it meanwhile).
      const still = await tx.goodsReceipt.updateMany({ where: { id, status: 'DRAFT' }, data: { updatedAt: new Date() } });
      if (still.count === 0) throw new ConflictException('goodsReceipts.notDraft');
      await tx.goodsReceiptItem.deleteMany({ where: { goodsReceiptId: id } });
      const after = await tx.goodsReceipt.update({
        where: { id },
        data: { ...this.header(dto), total: prepared.total, items: { create: prepared.items } },
        include: { items: true },
      });
      await this.audit.log(ctx, 'goodsReceipt.update', 'GoodsReceipt', id, { before, after }, tx);
      return after;
    });
  }

  async cancel(ctx: RequestContext, id: string) {
    const res = await this.prisma.goodsReceipt.updateMany({ where: { id, companyId: ctx.user.companyId, status: 'DRAFT' }, data: { status: 'CANCELLED' } });
    if (res.count === 0) throw new ConflictException('goodsReceipts.notDraft');
    await this.audit.log(ctx, 'goodsReceipt.cancel', 'GoodsReceipt', id);
    return { id, status: 'CANCELLED' };
  }

  /**
   * Posts a draft receipt: increases stock (weighted average cost), registers every
   * serial-numbered unit, writes the stock ledger, updates purchase prices and the
   * supplier catalog. Atomic, and a receipt can be posted only once.
   */
  async post(ctx: RequestContext, id: string) {
    const companyId = ctx.user.companyId;
    return this.prisma.$transaction(
      async (tx) => {
        const claimed = await tx.goodsReceipt.updateMany({
          where: { id, companyId, status: 'DRAFT' },
          data: { status: 'POSTED', receivedAt: new Date(), receivedById: ctx.user.id },
        });
        if (claimed.count === 0) {
          const exists = await tx.goodsReceipt.findFirst({ where: { id, companyId }, select: { id: true } });
          throw exists ? new ConflictException('goodsReceipts.notDraft') : new NotFoundException('goodsReceipts.notFound');
        }
        const receipt = await tx.goodsReceipt.findUniqueOrThrow({
          where: { id },
          include: { items: { include: { product: true } }, warehouse: true, supplier: true },
        });
        if (!receipt.warehouse.isActive) throw new BadRequestException('goodsReceipts.warehouseInactive');
        if (receipt.supplier.deletedAt) throw new BadRequestException('suppliers.notFound');

        for (const item of receipt.items) {
          const product = item.product;
          if (product.deletedAt) throw new BadRequestException('products.notFound');
          const serials = item.pendingSerials;
          if (product.trackSerial && serials.length !== item.quantity) {
            throw new BadRequestException({
              message: 'goodsReceipts.serialCountMismatch',
              errors: [{ productId: product.id, sku: product.sku, expected: item.quantity, actual: serials.length }],
            });
          }
          if (serials.length) {
            const existing = await tx.serialNumber.findMany({
              where: { companyId, productId: product.id, serialNumber: { in: serials } },
              select: { serialNumber: true },
            });
            if (existing.length) throw new ConflictException({ message: 'serials.exists', errors: existing.map((e) => e.serialNumber) });
          }

          // Create (if needed) and lock the stock row for this product/warehouse.
          await tx.stock.upsert({
            where: { productId_warehouseId: { productId: product.id, warehouseId: receipt.warehouseId } },
            create: { productId: product.id, warehouseId: receipt.warehouseId },
            update: {},
          });
          const [locked] = await tx.$queryRaw<{ quantity: number; averageCost: Prisma.Decimal }[]>`
            SELECT quantity, "averageCost" FROM "Stock"
            WHERE "productId" = ${product.id}::uuid AND "warehouseId" = ${receipt.warehouseId}::uuid
            FOR UPDATE`;
          const cost = netUnitCost(item.unitCost, item.discountPercent);
          const newQty = locked.quantity + item.quantity;
          await tx.stock.update({
            where: { productId_warehouseId: { productId: product.id, warehouseId: receipt.warehouseId } },
            data: { quantity: newQty, averageCost: weightedAverageCost(locked.quantity, locked.averageCost, item.quantity, cost) },
          });

          const movement = {
            companyId,
            productId: product.id,
            warehouseId: receipt.warehouseId,
            type: 'GOODS_RECEIPT' as const,
            unitCost: cost,
            documentType: 'GoodsReceipt',
            documentId: receipt.id,
            documentNumber: receipt.number,
            userId: ctx.user.id,
          };
          if (serials.length) {
            // One ledger line per physical unit so every serial number has a traceable history.
            let balance = locked.quantity;
            for (const serialNumber of serials) {
              balance += 1;
              const unit = await tx.serialNumber.create({
                data: {
                  companyId,
                  productId: product.id,
                  serialNumber,
                  status: 'IN_STOCK',
                  warehouseId: receipt.warehouseId,
                  supplierId: receipt.supplierId,
                  goodsReceiptItemId: item.id,
                  arrivalDate: new Date(),
                },
              });
              await tx.stockMovement.create({ data: { ...movement, serialNumberId: unit.id, quantity: 1, balanceAfter: balance } });
            }
          } else {
            await tx.stockMovement.create({ data: { ...movement, quantity: item.quantity, balanceAfter: newQty } });
          }

          // Latest purchase price with price history, and the supplier catalog.
          const netCost = cost.toDecimalPlaces(2);
          if (!product.purchasePrice.equals(netCost)) {
            await tx.productPrice.updateMany({ where: { productId: product.id, priceType: 'PURCHASE', validTo: null }, data: { validTo: new Date() } });
            await tx.productPrice.create({ data: { productId: product.id, priceType: 'PURCHASE', amount: netCost, changedById: ctx.user.id, reason: receipt.number } });
            await tx.product.update({ where: { id: product.id }, data: { purchasePrice: netCost } });
          }
          await tx.supplierProduct.upsert({
            where: { supplierId_productId: { supplierId: receipt.supplierId, productId: product.id } },
            create: { supplierId: receipt.supplierId, productId: product.id, price: netCost },
            update: { price: netCost },
          });
        }

        await tx.goodsReceiptItem.updateMany({ where: { goodsReceiptId: id }, data: { pendingSerials: [] } });
        await this.audit.log(ctx, 'goodsReceipt.post', 'GoodsReceipt', id, { after: { number: receipt.number, total: receipt.total, items: receipt.items.length } }, tx);
        return tx.goodsReceipt.findUniqueOrThrow({ where: { id }, include: detailInclude });
      },
      { timeout: 60_000 },
    );
  }

  // ---------------------------------------------------------------- helpers

  private header(dto: GoodsReceiptDto) {
    return {
      supplierId: dto.supplierId,
      warehouseId: dto.warehouseId,
      supplierInvoiceNumber: dto.supplierInvoiceNumber?.trim() || null,
      supplierInvoiceDate: dto.supplierInvoiceDate ? new Date(dto.supplierInvoiceDate) : null,
      notes: dto.notes?.trim() || null,
    };
  }

  /** Validates references and serials, computes net costs and totals. */
  private async prepare(companyId: string, dto: GoodsReceiptDto) {
    const [supplier, warehouse] = await Promise.all([
      this.prisma.supplier.findFirst({ where: { id: dto.supplierId, companyId, deletedAt: null } }),
      this.prisma.warehouse.findFirst({ where: { id: dto.warehouseId, companyId } }),
    ]);
    if (!supplier) throw new BadRequestException('suppliers.notFound');
    if (!warehouse || !warehouse.isActive) throw new BadRequestException('goodsReceipts.warehouseInactive');

    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({ where: { id: { in: productIds }, companyId, deletedAt: null } });
    if (products.length !== productIds.length) throw new BadRequestException('products.notFound');
    const byId = new Map(products.map((p) => [p.id, p]));

    const seen = new Set<string>();
    const items = dto.items.map((i) => {
      const product = byId.get(i.productId)!;
      const { serials, duplicates } = normaliseSerials(i.serialNumbers);
      if (duplicates.length) throw new BadRequestException({ message: 'serials.duplicateInDocument', errors: duplicates });
      if (!product.trackSerial && serials.length) throw new BadRequestException('goodsReceipts.serialsNotTracked');
      if (serials.length > i.quantity) {
        throw new BadRequestException({ message: 'goodsReceipts.serialCountMismatch', errors: [{ sku: product.sku, expected: i.quantity, actual: serials.length }] });
      }
      for (const s of serials) {
        const key = `${product.id}:${s}`;
        if (seen.has(key)) throw new BadRequestException({ message: 'serials.duplicateInDocument', errors: [s] });
        seen.add(key);
      }
      // unitCost = supplier price as invoiced; lineTotal = net of the line discount (excl. VAT).
      const net = netUnitCost(i.unitCost, i.discountPercent ?? 0);
      return {
        productId: i.productId,
        quantity: i.quantity,
        unitCost: new Prisma.Decimal(i.unitCost),
        discountPercent: new Prisma.Decimal(i.discountPercent ?? 0),
        lineTotal: net.mul(i.quantity).toDecimalPlaces(2),
        pendingSerials: serials,
      };
    });
    const total = items.reduce((a, i) => a.plus(i.lineTotal), new Prisma.Decimal(0));
    return { items, total };
  }
}
