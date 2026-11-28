import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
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
import * as bcrypt from 'bcryptjs';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { PASSWORD_RULE } from '../auth/auth.dto';
import { BCRYPT_ROUNDS } from '../auth/auth.service';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, RequirePermissions, type RequestContext } from '../common/auth-user';
import { PaginationQuery, skipTake } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';

class CreateUserDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MinLength(1) @MaxLength(80) firstName: string;
  @IsString() @MinLength(1) @MaxLength(80) lastName: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsIn(['sr', 'en']) language?: string;
  @Matches(PASSWORD_RULE, { message: 'validation.passwordWeak' }) password: string;
  @IsArray() @ArrayMinSize(1) @IsUUID('all', { each: true }) roleIds: string[];
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) locationIds?: string[];
}

class UpdateUserDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() @ArrayMinSize(1) @IsUUID('all', { each: true }) roleIds?: string[];
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) locationIds?: string[];
  @IsOptional() @Matches(PASSWORD_RULE, { message: 'validation.passwordWeak' }) password?: string;
}

const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  language: true,
  isActive: true,
  lastLoginAt: true,
  lockedUntil: true,
  createdAt: true,
  roles: { select: { role: { select: { id: true, code: true, name: true } } } },
  locations: { select: { location: { select: { id: true, name: true } } } },
} satisfies Prisma.UserSelect;

@ApiTags('users')
@ApiBearerAuth()
@Controller()
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('roles')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  roles(@Ctx() ctx: RequestContext) {
    return this.prisma.role.findMany({
      where: { companyId: ctx.user.companyId },
      orderBy: { name: 'asc' },
      include: {
        permissions: { select: { permission: { select: { code: true } } } },
        _count: { select: { users: true } },
      },
    });
  }

  @Get('permissions')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  permissions() {
    return this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] });
  }

  @Get('users')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  async list(@Ctx() ctx: RequestContext, @Query() q: PaginationQuery) {
    const s = q.search?.trim();
    const where: Prisma.UserWhereInput = {
      companyId: ctx.user.companyId,
      deletedAt: null,
      ...(s && {
        OR: [
          { email: { contains: s, mode: 'insensitive' } },
          { firstName: { contains: s, mode: 'insensitive' } },
          { lastName: { contains: s, mode: 'insensitive' } },
        ],
      }),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: userSelect, orderBy: { lastName: 'asc' }, ...skipTake(q) }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  @Post('users')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateUserDto) {
    const companyId = ctx.user.companyId;
    await this.assertRoles(companyId, dto.roleIds);
    await this.assertLocations(companyId, dto.locationIds ?? []);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            companyId,
            email: dto.email.toLowerCase().trim(),
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone,
            language: dto.language ?? 'sr',
            passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
            roles: { create: dto.roleIds.map((roleId) => ({ roleId })) },
            locations: { create: (dto.locationIds ?? []).map((locationId) => ({ locationId })) },
          },
          select: userSelect,
        });
        await this.audit.log(ctx, 'user.create', 'User', user.id, { after: user }, tx);
        return user;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('validation.emailExists');
      }
      throw e;
    }
  }

  @Patch('users/:id')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  async update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    const companyId = ctx.user.companyId;
    const before = await this.prisma.user.findFirst({ where: { id, companyId, deletedAt: null }, select: userSelect });
    if (!before) throw new NotFoundException();
    if (id === ctx.user.id && dto.isActive === false) throw new BadRequestException('users.cannotDisableSelf');
    if (dto.roleIds) await this.assertRoles(companyId, dto.roleIds);
    if (dto.locationIds) await this.assertLocations(companyId, dto.locationIds);

    return this.prisma.$transaction(async (tx) => {
      if (dto.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({ data: dto.roleIds.map((roleId) => ({ userId: id, roleId })) });
      }
      if (dto.locationIds) {
        await tx.userLocation.deleteMany({ where: { userId: id } });
        await tx.userLocation.createMany({ data: dto.locationIds.map((locationId) => ({ userId: id, locationId })) });
      }
      const after = await tx.user.update({
        where: { id },
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          isActive: dto.isActive,
          ...(dto.password && {
            passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
            passwordChangedAt: new Date(),
            failedLoginCount: 0,
            lockedUntil: null,
          }),
        },
        select: userSelect,
      });
      // Disabling a user or resetting the password ends all their sessions.
      if (dto.isActive === false || dto.password) {
        await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.audit.log(ctx, 'user.update', 'User', id, { before, after }, tx);
      return after;
    });
  }

  private async assertRoles(companyId: string, roleIds: string[]) {
    const count = await this.prisma.role.count({ where: { companyId, id: { in: roleIds } } });
    if (count !== new Set(roleIds).size) throw new BadRequestException('users.invalidRole');
  }

  private async assertLocations(companyId: string, ids: string[]) {
    if (!ids.length) return;
    const count = await this.prisma.businessLocation.count({ where: { companyId, id: { in: ids } } });
    if (count !== new Set(ids).size) throw new BadRequestException('validation.locationNotFound');
  }
}

@Module({ controllers: [UsersController] })
export class UsersModule {}
