import { Controller, Get, Global, Injectable, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { IsOptional, IsString } from 'class-validator';
import { CurrentUser, RequestContext, RequirePermissions, type AuthUser } from '../common/auth-user';
import { PaginationQuery, skipTake } from '../common/pagination';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { PERMISSIONS } from '../auth/permissions';

const SENSITIVE_KEYS = new Set(['passwordHash', 'password', 'refreshTokenHash', 'credentialsRef']);

function sanitize(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, v) => (SENSITIVE_KEYS.has(key) ? '[redacted]' : v)),
  ) as Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes an audit record. Pass `tx` to make it part of the business transaction. */
  async log(
    ctx: RequestContext,
    action: string,
    entityType: string,
    entityId: string | null,
    data: { before?: unknown; after?: unknown } = {},
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        companyId: ctx.user.companyId,
        userId: ctx.user.id,
        action,
        entityType,
        entityId,
        before: sanitize(data.before),
        after: sanitize(data.after),
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
    });
  }
}

class AuditQuery extends PaginationQuery {
  @IsOptional() @IsString() entityType?: string;
  @IsOptional() @IsString() entityId?: string;
}

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_VIEW)
  async list(@CurrentUser() user: AuthUser, @Query() q: AuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      companyId: user.companyId,
      entityType: q.entityType,
      entityId: q.entityId,
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
        ...skipTake(q),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }
}

@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
