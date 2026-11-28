import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { skipTake } from '../common/pagination';
import { ImageUpload, publicUrl, requireFile } from '../common/uploads';
import { definedOnly, slugify } from '../common/utils';
import { PrismaService } from '../prisma/prisma.service';
import { BrandDto, BrandQuery } from './catalog.dto';

const P = PERMISSIONS;

@ApiTags('brands')
@ApiBearerAuth()
@Controller('brands')
export class BrandsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions(P.PRODUCTS_VIEW)
  async list(@CurrentUser() user: AuthUser, @Query() q: BrandQuery) {
    const s = q.search?.trim();
    const where: Prisma.ProductBrandWhereInput = {
      companyId: user.companyId,
      ...(q.includeArchived ? {} : { isActive: true }),
      ...(s && { name: { contains: s, mode: 'insensitive' } }),
    };
    const [items, total] = await Promise.all([
      this.prisma.productBrand.findMany({
        where,
        orderBy: { name: q.sortDir ?? 'asc' },
        include: {
          _count: { select: { products: { where: { deletedAt: null } } } },
          categories: { select: { category: { select: { id: true, name: true, nameEn: true } } } },
        },
        ...skipTake(q),
      }),
      this.prisma.productBrand.count({ where }),
    ]);
    return {
      items: items.map(({ categories, ...b }) => ({ ...b, categories: categories.map((c) => c.category) })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  @Post()
  @RequirePermissions(P.BRANDS_MANAGE)
  async create(@Ctx() ctx: RequestContext, @Body() dto: BrandDto) {
    const companyId = ctx.user.companyId;
    const slug = slugify(dto.name);
    if (await this.prisma.productBrand.findFirst({ where: { companyId, slug } })) {
      throw new ConflictException('brands.exists');
    }
    const created = await this.prisma.productBrand.create({ data: { ...dto, slug, companyId } });
    await this.audit.log(ctx, 'brand.create', 'ProductBrand', created.id, { after: created });
    return created;
  }

  @Patch(':id')
  @RequirePermissions(P.BRANDS_MANAGE)
  async update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BrandDto) {
    const companyId = ctx.user.companyId;
    const before = await this.findOrFail(companyId, id);
    const slug = slugify(dto.name);
    if (await this.prisma.productBrand.findFirst({ where: { companyId, slug, NOT: { id } } })) {
      throw new ConflictException('brands.exists');
    }
    const after = await this.prisma.productBrand.update({ where: { id }, data: { ...definedOnly(dto), slug } });
    await this.audit.log(ctx, 'brand.update', 'ProductBrand', id, { before, after });
    return after;
  }

  @Post(':id/archive')
  @RequirePermissions(P.BRANDS_MANAGE)
  async archive(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.findOrFail(ctx.user.companyId, id);
    const active = await this.prisma.product.count({ where: { brandId: id, deletedAt: null, status: { in: ['ACTIVE', 'DRAFT'] } } });
    if (active) throw new ConflictException('brands.hasActiveProducts');
    const after = await this.prisma.productBrand.update({ where: { id }, data: { isActive: false, archivedAt: new Date() } });
    await this.audit.log(ctx, 'brand.archive', 'ProductBrand', id, { after });
    return after;
  }

  @Post(':id/restore')
  @RequirePermissions(P.BRANDS_MANAGE)
  async restore(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.findOrFail(ctx.user.companyId, id);
    const after = await this.prisma.productBrand.update({ where: { id }, data: { isActive: true, archivedAt: null } });
    await this.audit.log(ctx, 'brand.restore', 'ProductBrand', id, { after });
    return after;
  }

  @Post(':id/logo')
  @RequirePermissions(P.BRANDS_MANAGE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ImageUpload('brands'))
  async logo(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    await this.findOrFail(ctx.user.companyId, id);
    const f = requireFile(file);
    const after = await this.prisma.productBrand.update({ where: { id }, data: { logoUrl: publicUrl('brands', f.filename) } });
    await this.audit.log(ctx, 'brand.logo', 'ProductBrand', id, { after: { logoUrl: after.logoUrl } });
    return after;
  }

  private async findOrFail(companyId: string, id: string) {
    const b = await this.prisma.productBrand.findFirst({ where: { id, companyId } });
    if (!b) throw new NotFoundException('brands.notFound');
    return b;
  }
}
