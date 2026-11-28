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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { ImageUpload, publicUrl, requireFile } from '../common/uploads';
import { definedOnly } from '../common/utils';
import { PrismaService } from '../prisma/prisma.service';
import { LocationDto, TaxCategoryDto, UpdateCompanyDto, UpdateSettingsDto, WarehouseDto } from './company.dto';

const P = PERMISSIONS;

function rethrowUnique(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
    throw new ConflictException('validation.codeExists');
  }
  throw e;
}

@ApiTags('company')
@ApiBearerAuth()
@Controller()
export class CompanyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---------------- Company ----------------

  @Get('company')
  async company(@CurrentUser() user: AuthUser) {
    return this.prisma.company.findUniqueOrThrow({
      where: { id: user.companyId },
      include: { settings: true },
    });
  }

  @Patch('company')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async updateCompany(@Ctx() ctx: RequestContext, @Body() dto: UpdateCompanyDto) {
    const data = definedOnly(dto);
    for (const k of Object.keys(data) as (keyof typeof data)[]) {
      if (data[k] === '') (data as Record<string, unknown>)[k] = null;
    }
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.company.findUniqueOrThrow({ where: { id: ctx.user.companyId } });
      const after = await tx.company.update({ where: { id: ctx.user.companyId }, data });
      await this.audit.log(ctx, 'company.update', 'Company', after.id, { before, after }, tx);
      return after;
    });
  }

  @Post('company/logo')
  @RequirePermissions(P.SETTINGS_MANAGE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ImageUpload('company'))
  async uploadLogo(@Ctx() ctx: RequestContext, @UploadedFile() file?: Express.Multer.File) {
    const f = requireFile(file);
    const company = await this.prisma.company.update({
      where: { id: ctx.user.companyId },
      data: { logoUrl: publicUrl('company', f.filename) },
    });
    await this.audit.log(ctx, 'company.logo', 'Company', company.id, { after: { logoUrl: company.logoUrl } });
    return company;
  }

  @Patch('company/settings')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async updateSettings(@Ctx() ctx: RequestContext, @Body() dto: UpdateSettingsDto) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.companySettings.findUnique({ where: { companyId: ctx.user.companyId } });
      const after = await tx.companySettings.upsert({
        where: { companyId: ctx.user.companyId },
        create: { companyId: ctx.user.companyId, ...definedOnly(dto) },
        update: definedOnly(dto),
      });
      await this.audit.log(ctx, 'settings.update', 'CompanySettings', after.id, { before, after }, tx);
      return after;
    });
  }

  // ---------------- Locations ----------------

  @Get('locations')
  locations(@CurrentUser() user: AuthUser) {
    return this.prisma.businessLocation.findMany({
      where: { companyId: user.companyId },
      orderBy: { code: 'asc' },
      include: { _count: { select: { warehouses: true } } },
    });
  }

  @Post('locations')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async createLocation(@Ctx() ctx: RequestContext, @Body() dto: LocationDto) {
    const loc = await this.prisma.businessLocation
      .create({ data: { ...dto, companyId: ctx.user.companyId } })
      .catch(rethrowUnique);
    await this.audit.log(ctx, 'location.create', 'BusinessLocation', loc.id, { after: loc });
    return loc;
  }

  @Patch('locations/:id')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async updateLocation(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LocationDto) {
    const before = await this.prisma.businessLocation.findFirst({ where: { id, companyId: ctx.user.companyId } });
    if (!before) throw new NotFoundException();
    const after = await this.prisma.businessLocation.update({ where: { id }, data: dto }).catch(rethrowUnique);
    await this.audit.log(ctx, 'location.update', 'BusinessLocation', id, { before, after });
    return after;
  }

  // ---------------- Warehouses ----------------

  @Get('warehouses')
  warehouses(@CurrentUser() user: AuthUser) {
    return this.prisma.warehouse.findMany({
      where: { companyId: user.companyId },
      orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
      include: { location: { select: { id: true, name: true } } },
    });
  }

  @Post('warehouses')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async createWarehouse(@Ctx() ctx: RequestContext, @Body() dto: WarehouseDto) {
    const companyId = ctx.user.companyId;
    await this.assertLocation(companyId, dto.locationId);
    const wh = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.warehouse.updateMany({ where: { companyId }, data: { isDefault: false } });
      const created = await tx.warehouse.create({ data: { ...dto, companyId } }).catch(rethrowUnique);
      await this.audit.log(ctx, 'warehouse.create', 'Warehouse', created.id, { after: created }, tx);
      return created;
    });
    return wh;
  }

  @Patch('warehouses/:id')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async updateWarehouse(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WarehouseDto) {
    const companyId = ctx.user.companyId;
    const before = await this.prisma.warehouse.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException();
    await this.assertLocation(companyId, dto.locationId);
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.warehouse.updateMany({ where: { companyId, NOT: { id } }, data: { isDefault: false } });
      const after = await tx.warehouse.update({ where: { id }, data: dto }).catch(rethrowUnique);
      await this.audit.log(ctx, 'warehouse.update', 'Warehouse', id, { before, after }, tx);
      return after;
    });
  }

  // ---------------- Tax categories ----------------

  @Get('tax-categories')
  taxCategories(@CurrentUser() user: AuthUser) {
    return this.prisma.taxCategory.findMany({
      where: { companyId: user.companyId },
      orderBy: [{ isDefault: 'desc' }, { rate: 'desc' }],
    });
  }

  @Post('tax-categories')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async createTax(@Ctx() ctx: RequestContext, @Body() dto: TaxCategoryDto) {
    const companyId = ctx.user.companyId;
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.taxCategory.updateMany({ where: { companyId }, data: { isDefault: false } });
      const created = await tx.taxCategory.create({ data: { ...dto, companyId } }).catch(rethrowUnique);
      await this.audit.log(ctx, 'tax.create', 'TaxCategory', created.id, { after: created }, tx);
      return created;
    });
  }

  @Patch('tax-categories/:id')
  @RequirePermissions(P.SETTINGS_MANAGE)
  async updateTax(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TaxCategoryDto) {
    const companyId = ctx.user.companyId;
    const before = await this.prisma.taxCategory.findFirst({ where: { id, companyId } });
    if (!before) throw new NotFoundException();
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.taxCategory.updateMany({ where: { companyId, NOT: { id } }, data: { isDefault: false } });
      const after = await tx.taxCategory.update({ where: { id }, data: dto }).catch(rethrowUnique);
      await this.audit.log(ctx, 'tax.update', 'TaxCategory', id, { before, after }, tx);
      return after;
    });
  }

  private async assertLocation(companyId: string, locationId?: string | null) {
    if (!locationId) return;
    const loc = await this.prisma.businessLocation.findFirst({ where: { id: locationId, companyId } });
    if (!loc) throw new NotFoundException('validation.locationNotFound');
  }
}
