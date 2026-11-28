import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { ImageUpload, publicUrl, requireFile } from '../common/uploads';
import { definedOnly, slugify } from '../common/utils';
import { PrismaService } from '../prisma/prisma.service';
import { categoryChain, categoryDescendants } from './attributes';
import { AssignBrandsDto, AttributeDefinitionDto, CategoryDto, CategoryQuery } from './catalog.dto';

const P = PERMISSIONS;

@ApiTags('categories')
@ApiBearerAuth()
@Controller()
export class CategoriesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('categories')
  @RequirePermissions(P.PRODUCTS_VIEW)
  async list(@CurrentUser() user: AuthUser, @Query() q: CategoryQuery) {
    const categories = await this.prisma.productCategory.findMany({
      where: { companyId: user.companyId, ...(q.includeArchived ? {} : { isActive: true }) },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            products: { where: { deletedAt: null } },
            attributeDefinitions: true,
          },
        },
        brands: { select: { brand: { select: { id: true, name: true } } } },
      },
    });
    return categories.map(({ brands, ...c }) => ({ ...c, brands: brands.map((b) => b.brand) }));
  }

  @Get('categories/:id')
  @RequirePermissions(P.PRODUCTS_VIEW)
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const category = await this.prisma.productCategory.findFirst({
      where: { id, companyId: user.companyId },
      include: {
        parent: { select: { id: true, name: true, nameEn: true } },
        children: { select: { id: true, name: true, nameEn: true, isActive: true } },
        brands: { select: { brand: { select: { id: true, name: true } } } },
      },
    });
    if (!category) throw new NotFoundException();
    return { ...category, brands: category.brands.map((b) => b.brand) };
  }

  @Post('categories')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async create(@Ctx() ctx: RequestContext, @Body() dto: CategoryDto) {
    const companyId = ctx.user.companyId;
    if (dto.parentId) await this.findOrFail(companyId, dto.parentId);
    const slug = await this.uniqueSlug(companyId, dto.name);
    const created = await this.prisma.productCategory.create({ data: { ...dto, slug, companyId } });
    await this.audit.log(ctx, 'category.create', 'ProductCategory', created.id, { after: created });
    return created;
  }

  @Patch('categories/:id')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CategoryDto) {
    const companyId = ctx.user.companyId;
    const before = await this.findOrFail(companyId, id);
    if (dto.parentId) {
      await this.findOrFail(companyId, dto.parentId);
      const all = await this.prisma.productCategory.findMany({ where: { companyId }, select: { id: true, parentId: true } });
      if (categoryDescendants(id, all).includes(dto.parentId)) {
        throw new BadRequestException('categories.cycle');
      }
    }
    const data: Prisma.ProductCategoryUncheckedUpdateInput = definedOnly(dto);
    if (dto.name && dto.name !== before.name) data.slug = await this.uniqueSlug(companyId, dto.name, id);
    const after = await this.prisma.productCategory.update({ where: { id }, data });
    await this.audit.log(ctx, 'category.update', 'ProductCategory', id, { before, after });
    return after;
  }

  @Post('categories/:id/archive')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async archive(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    const companyId = ctx.user.companyId;
    await this.findOrFail(companyId, id);
    const [children, products] = await Promise.all([
      this.prisma.productCategory.count({ where: { parentId: id, isActive: true } }),
      this.prisma.product.count({ where: { categoryId: id, deletedAt: null, status: { in: ['ACTIVE', 'DRAFT'] } } }),
    ]);
    if (children) throw new ConflictException('categories.hasActiveChildren');
    if (products) throw new ConflictException('categories.hasActiveProducts');
    const after = await this.prisma.productCategory.update({ where: { id }, data: { isActive: false, archivedAt: new Date() } });
    await this.audit.log(ctx, 'category.archive', 'ProductCategory', id, { after });
    return after;
  }

  @Post('categories/:id/restore')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async restore(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    const cat = await this.findOrFail(ctx.user.companyId, id);
    if (cat.parentId) {
      const parent = await this.findOrFail(ctx.user.companyId, cat.parentId);
      if (!parent.isActive) throw new ConflictException('categories.parentArchived');
    }
    const after = await this.prisma.productCategory.update({ where: { id }, data: { isActive: true, archivedAt: null } });
    await this.audit.log(ctx, 'category.restore', 'ProductCategory', id, { after });
    return after;
  }

  @Post('categories/:id/image')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ImageUpload('categories'))
  async image(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    await this.findOrFail(ctx.user.companyId, id);
    const f = requireFile(file);
    const after = await this.prisma.productCategory.update({ where: { id }, data: { imageUrl: publicUrl('categories', f.filename) } });
    await this.audit.log(ctx, 'category.image', 'ProductCategory', id, { after: { imageUrl: after.imageUrl } });
    return after;
  }

  @Put('categories/:id/brands')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async assignBrands(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignBrandsDto) {
    const companyId = ctx.user.companyId;
    await this.findOrFail(companyId, id);
    const ids = [...new Set(dto.brandIds)];
    const count = await this.prisma.productBrand.count({ where: { companyId, id: { in: ids } } });
    if (count !== ids.length) throw new BadRequestException('brands.notFound');
    await this.prisma.$transaction(async (tx) => {
      await tx.brandCategory.deleteMany({ where: { categoryId: id } });
      await tx.brandCategory.createMany({ data: ids.map((brandId) => ({ brandId, categoryId: id })) });
      await this.audit.log(ctx, 'category.brands', 'ProductCategory', id, { after: { brandIds: ids } }, tx);
    });
    return { brandIds: ids };
  }

  // ---------------- Attribute definitions ----------------

  /** Effective attribute definitions: own + inherited from ancestors. */
  @Get('categories/:id/attributes')
  @RequirePermissions(P.PRODUCTS_VIEW)
  async attributes(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.findOrFail(user.companyId, id);
    return this.effectiveDefinitions(user.companyId, id);
  }

  async effectiveDefinitions(companyId: string, categoryId: string) {
    const all = await this.prisma.productCategory.findMany({ where: { companyId }, select: { id: true, parentId: true, name: true } });
    const chain = categoryChain(categoryId, all);
    const defs = await this.prisma.attributeDefinition.findMany({
      where: { companyId, categoryId: { in: chain } },
      orderBy: [{ sortOrder: 'asc' }, { labelSr: 'asc' }],
    });
    const names = new Map(all.map((c) => [c.id, c.name]));
    // Root-level definitions first, then more specific ones.
    return defs
      .sort((a, b) => chain.indexOf(b.categoryId) - chain.indexOf(a.categoryId) || a.sortOrder - b.sortOrder)
      .map((d) => ({ ...d, inherited: d.categoryId !== categoryId, categoryName: names.get(d.categoryId) }));
  }

  @Post('categories/:id/attributes')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async createAttribute(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AttributeDefinitionDto) {
    await this.findOrFail(ctx.user.companyId, id);
    this.assertOptions(dto);
    try {
      const created = await this.prisma.attributeDefinition.create({
        data: { ...dto, options: dto.dataType === 'SELECT' ? dto.options : undefined, categoryId: id, companyId: ctx.user.companyId },
      });
      await this.audit.log(ctx, 'attribute.create', 'AttributeDefinition', created.id, { after: created });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('validation.codeExists');
      throw e;
    }
  }

  @Patch('attributes/:id')
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async updateAttribute(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AttributeDefinitionDto) {
    const before = await this.prisma.attributeDefinition.findFirst({ where: { id, companyId: ctx.user.companyId } });
    if (!before) throw new NotFoundException();
    this.assertOptions(dto);
    const used = await this.prisma.productAttribute.count({ where: { definitionId: id } });
    if (used && (dto.dataType !== before.dataType || dto.code !== before.code)) {
      throw new ConflictException('attributes.inUseTypeChange');
    }
    const after = await this.prisma.attributeDefinition.update({
      where: { id },
      data: { ...dto, options: dto.dataType === 'SELECT' ? dto.options : Prisma.DbNull },
    });
    await this.audit.log(ctx, 'attribute.update', 'AttributeDefinition', id, { before, after });
    return after;
  }

  @Delete('attributes/:id')
  @HttpCode(204)
  @RequirePermissions(P.CATEGORIES_MANAGE)
  async deleteAttribute(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.prisma.attributeDefinition.findFirst({ where: { id, companyId: ctx.user.companyId } });
    if (!before) throw new NotFoundException();
    const used = await this.prisma.productAttribute.count({ where: { definitionId: id } });
    if (used) throw new ConflictException('attributes.inUse');
    await this.prisma.attributeDefinition.delete({ where: { id } });
    await this.audit.log(ctx, 'attribute.delete', 'AttributeDefinition', id, { before });
  }

  private assertOptions(dto: AttributeDefinitionDto) {
    if (dto.dataType === 'SELECT' && (!dto.options || dto.options.length === 0)) {
      throw new BadRequestException('attributes.optionsRequired');
    }
  }

  private async findOrFail(companyId: string, id: string) {
    const c = await this.prisma.productCategory.findFirst({ where: { id, companyId } });
    if (!c) throw new NotFoundException('categories.notFound');
    return c;
  }

  private async uniqueSlug(companyId: string, name: string, excludeId?: string) {
    const base = slugify(name) || 'kategorija';
    let slug = base;
    for (let i = 2; ; i++) {
      const exists = await this.prisma.productCategory.findFirst({
        where: { companyId, slug, ...(excludeId && { NOT: { id: excludeId } }) },
        select: { id: true },
      });
      if (!exists) return slug;
      slug = `${base}-${i}`;
    }
  }
}
