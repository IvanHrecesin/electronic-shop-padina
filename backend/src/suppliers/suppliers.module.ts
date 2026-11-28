import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { PaginationQuery, skipTake } from '../common/pagination';
import { isValidPib } from '../common/utils';
import { PrismaService } from '../prisma/prisma.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const present = (_: object, v: unknown) => v !== null && v !== undefined && v !== '';

export class SupplierDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(200) name: string;
  @IsOptional() @ValidateIf(present) @Matches(/^\d{9}$/, { message: 'validation.pib' }) pib?: string | null;
  @IsOptional() @ValidateIf(present) @Matches(/^\d{8}$/, { message: 'validation.registrationNumber' }) registrationNumber?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) contactPerson?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(50) phone?: string | null;
  @IsOptional() @ValidateIf(present) @IsEmail({}, { message: 'validation.email' }) email?: string | null;
  @IsOptional() @ValidateIf(present) @Matches(/^\d{3}-?\d{1,13}-?\d{2}$/, { message: 'validation.bankAccount' }) bankAccount?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(365) paymentTermsDays?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class SupplierQuery extends PaginationQuery {
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() includeInactive?: boolean;
}

const clean = (dto: SupplierDto) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(dto)) out[k] = typeof v === 'string' ? v.trim() || null : v;
  if (out.pib && !isValidPib(String(out.pib))) throw new BadRequestException('validation.pibChecksum');
  if (out.email) out.email = String(out.email).toLowerCase();
  return out as Prisma.SupplierUncheckedUpdateInput & { name: string };
};

@ApiTags('suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SUPPLIERS_VIEW)
  async list(@CurrentUser() user: AuthUser, @Query() q: SupplierQuery) {
    const s = q.search?.trim();
    const where: Prisma.SupplierWhereInput = {
      companyId: user.companyId,
      deletedAt: null,
      ...(q.includeInactive ? {} : { isActive: true }),
      ...(s && {
        OR: [
          { name: { contains: s, mode: 'insensitive' } },
          { pib: { startsWith: s } },
          { contactPerson: { contains: s, mode: 'insensitive' } },
          { city: { contains: s, mode: 'insensitive' } },
        ],
      }),
    };
    const [items, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        orderBy: { name: q.sortDir ?? 'asc' },
        include: { _count: { select: { goodsReceipts: { where: { status: 'POSTED' } }, supplierProducts: true } } },
        ...skipTake(q),
      }),
      this.prisma.supplier.count({ where }),
    ]);
    // Purchase totals per supplier (posted goods receipts)
    const totals = await this.prisma.goodsReceipt.groupBy({
      by: ['supplierId'],
      where: { companyId: user.companyId, status: 'POSTED', supplierId: { in: items.map((i) => i.id) } },
      _sum: { total: true },
      _max: { receivedAt: true },
    });
    const byId = new Map(totals.map((t) => [t.supplierId, t]));
    return {
      items: items.map((i) => ({ ...i, purchaseTotal: byId.get(i.id)?._sum.total ?? new Prisma.Decimal(0), lastReceiptAt: byId.get(i.id)?._max.receivedAt ?? null })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.SUPPLIERS_VIEW)
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: { id, companyId: user.companyId, deletedAt: null } });
    if (!supplier) throw new NotFoundException('suppliers.notFound');
    const [receipts, products, totals] = await Promise.all([
      this.prisma.goodsReceipt.findMany({
        where: { supplierId: id },
        orderBy: { receivedAt: 'desc' },
        take: 100,
        select: { id: true, number: true, status: true, receivedAt: true, supplierInvoiceNumber: true, total: true, warehouse: { select: { name: true } }, _count: { select: { items: true } } },
      }),
      this.prisma.supplierProduct.findMany({
        where: { supplierId: id, product: { deletedAt: null } },
        orderBy: { updatedAt: 'desc' },
        include: { product: { select: { id: true, name: true, sku: true, model: true } } },
      }),
      this.prisma.goodsReceipt.aggregate({ where: { supplierId: id, status: 'POSTED' }, _sum: { total: true }, _count: true }),
    ]);
    return { ...supplier, receipts, products, stats: { receipts: totals._count, purchaseTotal: totals._sum.total ?? new Prisma.Decimal(0) } };
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  async create(@Ctx() ctx: RequestContext, @Body() dto: SupplierDto) {
    const data = clean(dto);
    await this.assertUniquePib(ctx.user.companyId, data.pib as string | null);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.supplier.create({ data: { ...(data as Prisma.SupplierUncheckedCreateInput), companyId: ctx.user.companyId } });
      await this.audit.log(ctx, 'supplier.create', 'Supplier', created.id, { after: created }, tx);
      return created;
    });
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  async update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SupplierDto) {
    const before = await this.prisma.supplier.findFirst({ where: { id, companyId: ctx.user.companyId, deletedAt: null } });
    if (!before) throw new NotFoundException('suppliers.notFound');
    const data = clean(dto);
    await this.assertUniquePib(ctx.user.companyId, data.pib as string | null, id);
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.supplier.update({ where: { id }, data });
      await this.audit.log(ctx, 'supplier.update', 'Supplier', id, { before, after }, tx);
      return after;
    });
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  async remove(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.prisma.supplier.findFirst({ where: { id, companyId: ctx.user.companyId, deletedAt: null } });
    if (!before) throw new NotFoundException('suppliers.notFound');
    const drafts = await this.prisma.goodsReceipt.count({ where: { supplierId: id, status: 'DRAFT' } });
    if (drafts) throw new ConflictException('suppliers.hasDraftDocuments');
    await this.prisma.$transaction(async (tx) => {
      await tx.supplier.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
      await this.audit.log(ctx, 'supplier.delete', 'Supplier', id, { before }, tx);
    });
  }

  private async assertUniquePib(companyId: string, pib: string | null | undefined, excludeId?: string) {
    if (!pib) return;
    const taken = await this.prisma.supplier.findFirst({ where: { companyId, pib, deletedAt: null, ...(excludeId && { NOT: { id: excludeId } }) } });
    if (taken) throw new ConflictException('suppliers.pibExists');
  }
}

@Module({ controllers: [SuppliersController] })
export class SuppliersModule {}
