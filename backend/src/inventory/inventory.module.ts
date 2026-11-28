import { Body, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { skipTake } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { categoryDescendants } from '../products/attributes';
import { GoodsReceiptsService } from './goods-receipts.service';
import { GoodsReceiptDto, GoodsReceiptQuery, MovementQuery, SerialQuery, StockQuery } from './inventory.dto';

const P = PERMISSIONS;

@ApiTags('goods-receipts')
@ApiBearerAuth()
@Controller('goods-receipts')
export class GoodsReceiptsController {
  constructor(private readonly receipts: GoodsReceiptsService) {}

  @Get()
  @RequirePermissions(P.INVENTORY_VIEW)
  list(@CurrentUser() user: AuthUser, @Query() q: GoodsReceiptQuery) {
    return this.receipts.list(user, q);
  }

  @Get(':id')
  @RequirePermissions(P.INVENTORY_VIEW)
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.receipts.get(user, id);
  }

  @Post()
  @RequirePermissions(P.INVENTORY_RECEIVE)
  create(@Ctx() ctx: RequestContext, @Body() dto: GoodsReceiptDto) {
    return this.receipts.create(ctx, dto);
  }

  @Patch(':id')
  @RequirePermissions(P.INVENTORY_RECEIVE)
  update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GoodsReceiptDto) {
    return this.receipts.update(ctx, id, dto);
  }

  @Post(':id/post')
  @RequirePermissions(P.INVENTORY_RECEIVE)
  post(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.receipts.post(ctx, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(P.INVENTORY_RECEIVE)
  cancel(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.receipts.cancel(ctx, id);
  }
}

@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly prisma: PrismaService) {}

  /** Stock per product and warehouse with valuation at average cost. */
  @Get('stock')
  @RequirePermissions(P.INVENTORY_VIEW)
  async stock(@CurrentUser() user: AuthUser, @Query() q: StockQuery) {
    const companyId = user.companyId;
    const productWhere: Prisma.ProductWhereInput = { companyId, deletedAt: null };
    if (q.categoryId) {
      const cats = await this.prisma.productCategory.findMany({ where: { companyId }, select: { id: true, parentId: true } });
      productWhere.categoryId = { in: categoryDescendants(q.categoryId, cats) };
    }
    const s = q.search?.trim();
    if (s) {
      productWhere.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { sku: { contains: s, mode: 'insensitive' } },
        { model: { contains: s, mode: 'insensitive' } },
        { ean: { startsWith: s } },
      ];
    }
    const where: Prisma.StockWhereInput = {
      product: productWhere,
      warehouseId: q.warehouseId,
      warehouse: { companyId },
      ...(q.stock === 'out' ? { quantity: { lte: 0 } } : q.stock === 'in' ? { quantity: { gt: 0 } } : {}),
    };
    if (q.stock === 'low') {
      const ids = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT s.id FROM "Stock" s JOIN "Product" p ON p.id = s."productId"
        WHERE p."companyId" = ${companyId}::uuid AND p."minStock" > 0 AND s.quantity <= p."minStock"`;
      where.id = { in: ids.map((r) => r.id) };
    }
    const canSeeCost = user.permissions.has(P.PRODUCTS_VIEW_COST);
    const [rows, total, agg] = await Promise.all([
      this.prisma.stock.findMany({
        where,
        orderBy: [{ product: { name: 'asc' } }, { warehouse: { code: 'asc' } }],
        include: {
          product: { select: { id: true, name: true, sku: true, model: true, minStock: true, trackSerial: true, unit: true, brand: { select: { name: true } }, category: { select: { name: true, nameEn: true } } } },
          warehouse: { select: { id: true, name: true, code: true } },
        },
        ...skipTake(q),
      }),
      this.prisma.stock.count({ where }),
      this.prisma.$queryRaw<{ value: Prisma.Decimal | null; units: bigint | null }[]>`
        SELECT SUM(s.quantity * s."averageCost") AS value, SUM(s.quantity) AS units
        FROM "Stock" s JOIN "Product" p ON p.id = s."productId"
        WHERE p."companyId" = ${companyId}::uuid AND p."deletedAt" IS NULL
          ${q.warehouseId ? Prisma.sql`AND s."warehouseId" = ${q.warehouseId}::uuid` : Prisma.empty}`,
    ]);
    return {
      items: rows.map((r) => ({
        ...r,
        available: r.quantity - r.reserved,
        averageCost: canSeeCost ? r.averageCost : undefined,
        value: canSeeCost ? r.averageCost.mul(r.quantity).toDecimalPlaces(2) : undefined,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
      summary: { units: Number(agg[0]?.units ?? 0), value: canSeeCost ? (agg[0]?.value ?? new Prisma.Decimal(0)) : null },
    };
  }

  /** Immutable stock ledger. */
  @Get('movements')
  @RequirePermissions(P.INVENTORY_VIEW)
  async movements(@CurrentUser() user: AuthUser, @Query() q: MovementQuery) {
    const s = q.search?.trim();
    const where: Prisma.StockMovementWhereInput = {
      companyId: user.companyId,
      productId: q.productId,
      warehouseId: q.warehouseId,
      type: q.type,
      createdAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to) : undefined },
      ...(s && {
        OR: [
          { documentNumber: { contains: s, mode: 'insensitive' } },
          { product: { name: { contains: s, mode: 'insensitive' } } },
          { product: { sku: { contains: s, mode: 'insensitive' } } },
          { serialNumber: { serialNumber: { contains: s.toUpperCase() } } },
        ],
      }),
    };
    const canSeeCost = user.permissions.has(P.PRODUCTS_VIEW_COST);
    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, name: true, sku: true } },
          warehouse: { select: { name: true } },
          serialNumber: { select: { id: true, serialNumber: true } },
          user: { select: { firstName: true, lastName: true } },
        },
        ...skipTake(q),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return { items: items.map((m) => (canSeeCost ? m : { ...m, unitCost: undefined })), total, page: q.page, pageSize: q.pageSize };
  }
}

@ApiTags('serial-numbers')
@ApiBearerAuth()
@Controller('serial-numbers')
export class SerialNumbersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(P.SERIALS_VIEW)
  async list(@CurrentUser() user: AuthUser, @Query() q: SerialQuery) {
    const s = q.search?.trim();
    const where: Prisma.SerialNumberWhereInput = {
      companyId: user.companyId,
      status: q.status,
      productId: q.productId,
      warehouseId: q.warehouseId,
      ...(s && {
        OR: [
          { serialNumber: { contains: s.toUpperCase() } },
          { product: { name: { contains: s, mode: 'insensitive' } } },
          { product: { model: { contains: s, mode: 'insensitive' } } },
          { product: { sku: { contains: s, mode: 'insensitive' } } },
        ],
      }),
    };
    const [items, total, byStatus] = await Promise.all([
      this.prisma.serialNumber.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, name: true, model: true, sku: true, brand: { select: { name: true } } } },
          warehouse: { select: { name: true } },
          supplier: { select: { name: true } },
          customer: { select: { id: true, type: true, firstName: true, lastName: true, companyName: true } },
        },
        ...skipTake(q),
      }),
      this.prisma.serialNumber.count({ where }),
      this.prisma.serialNumber.groupBy({ by: ['status'], where: { companyId: user.companyId }, _count: true }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize, statusCounts: Object.fromEntries(byStatus.map((b) => [b.status, b._count])) };
  }

  /** Full life-cycle of one physical unit (scan lookup). */
  @Get(':id')
  @RequirePermissions(P.SERIALS_VIEW)
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const unit = await this.prisma.serialNumber.findFirst({
      where: { id, companyId: user.companyId },
      include: {
        product: { select: { id: true, name: true, model: true, sku: true, brand: { select: { name: true } } } },
        warehouse: { select: { name: true } },
        supplier: { select: { id: true, name: true } },
        customer: { select: { id: true, type: true, firstName: true, lastName: true, companyName: true } },
        goodsReceiptItem: { select: { goodsReceipt: { select: { id: true, number: true, receivedAt: true } } } },
        movements: { orderBy: { createdAt: 'asc' }, include: { warehouse: { select: { name: true } }, user: { select: { firstName: true, lastName: true } } } },
        warranties: { select: { id: true, number: true, status: true, endDate: true } },
        serviceRequests: { select: { id: true, number: true, status: true, reportedAt: true } },
      },
    });
    if (!unit) throw new NotFoundException('serials.notFound');
    const canSeeCost = user.permissions.has(P.PRODUCTS_VIEW_COST);
    return { ...unit, movements: unit.movements.map((m) => (canSeeCost ? m : { ...m, unitCost: undefined })) };
  }
}

@Module({
  controllers: [GoodsReceiptsController, InventoryController, SerialNumbersController],
  providers: [GoodsReceiptsService],
})
export class InventoryModule {}
