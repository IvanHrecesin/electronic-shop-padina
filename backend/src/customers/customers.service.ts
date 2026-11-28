import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { skipTake } from '../common/pagination';
import { isValidPib } from '../common/utils';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerDto, CustomerQuery } from './customers.dto';

const empty = (v: string | null | undefined) => (v === undefined ? undefined : v === null || v.trim() === '' ? null : v.trim());

/** Normalises and validates customer data according to the customer type. */
export function normaliseCustomer(dto: CustomerDto) {
  const data = {
    type: dto.type,
    firstName: empty(dto.firstName),
    lastName: empty(dto.lastName),
    companyName: empty(dto.companyName),
    pib: empty(dto.pib),
    registrationNumber: empty(dto.registrationNumber),
    address: empty(dto.address),
    city: empty(dto.city),
    postalCode: empty(dto.postalCode),
    phone: empty(dto.phone),
    email: empty(dto.email)?.toLowerCase() ?? (dto.email === undefined ? undefined : null),
    notes: empty(dto.notes),
    marketingConsent: dto.marketingConsent,
  };
  if (data.type === 'INDIVIDUAL') {
    if (!data.firstName || !data.lastName) throw new BadRequestException('customers.nameRequired');
    // Individuals never carry company identifiers.
    data.companyName = null;
    data.pib = null;
    data.registrationNumber = null;
  } else {
    if (!data.companyName) throw new BadRequestException('customers.companyRequired');
    if (!data.pib) throw new BadRequestException('customers.pibRequired');
    if (!isValidPib(data.pib)) throw new BadRequestException('validation.pibChecksum');
  }
  return data;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, q: CustomerQuery) {
    const s = q.search?.trim();
    const where: Prisma.CustomerWhereInput = {
      companyId: user.companyId,
      deletedAt: null,
      type: q.type,
      ...(s && {
        OR: [
          { firstName: { contains: s, mode: 'insensitive' } },
          { lastName: { contains: s, mode: 'insensitive' } },
          { companyName: { contains: s, mode: 'insensitive' } },
          { phone: { contains: s.replace(/\s/g, '') } },
          { phone: { contains: s } },
          { email: { contains: s, mode: 'insensitive' } },
          { pib: { startsWith: s } },
          { city: { contains: s, mode: 'insensitive' } },
          // "Petar Petrović" style full-name search
          ...(s.includes(' ')
            ? [{ AND: [{ firstName: { contains: s.split(' ')[0], mode: 'insensitive' as const } }, { lastName: { contains: s.split(' ').slice(1).join(' '), mode: 'insensitive' as const } }] }]
            : []),
        ],
      }),
    };
    const orderBy: Prisma.CustomerOrderByWithRelationInput[] =
      q.sortBy === 'createdAt' ? [{ createdAt: q.sortDir ?? 'desc' }] : [{ companyName: q.sortDir ?? 'asc' }, { lastName: q.sortDir ?? 'asc' }, { firstName: 'asc' }];
    const [items, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy,
        include: { _count: { select: { sales: true, warranties: true, serviceRequests: true, deliveries: true } } },
        ...skipTake(q),
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  /** Full customer profile. Every access to personal data is recorded in the audit log. */
  async get(ctx: RequestContext, id: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id, companyId: ctx.user.companyId, deletedAt: null } });
    if (!customer) throw new NotFoundException('customers.notFound');

    const [sales, serials, warranties, deliveries, service, totals] = await Promise.all([
      this.prisma.sale.findMany({
        where: { customerId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true, number: true, type: true, status: true, total: true, createdAt: true, completedAt: true,
          _count: { select: { items: true } },
          payments: { select: { method: true, amount: true } },
        },
      }),
      this.prisma.serialNumber.findMany({
        where: { customerId: id },
        orderBy: { saleDate: 'desc' },
        take: 100,
        select: { id: true, serialNumber: true, status: true, saleDate: true, warrantyEnd: true, product: { select: { id: true, name: true, model: true } } },
      }),
      this.prisma.warranty.findMany({
        where: { customerId: id },
        orderBy: { endDate: 'desc' },
        take: 100,
        select: { id: true, number: true, status: true, startDate: true, endDate: true, product: { select: { id: true, name: true } }, serialNumber: { select: { serialNumber: true } } },
      }),
      this.prisma.delivery.findMany({
        where: { customerId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, number: true, status: true, scheduledDate: true, address: true, city: true, deliveredAt: true },
      }),
      this.prisma.serviceRequest.findMany({
        where: { customerId: id },
        orderBy: { reportedAt: 'desc' },
        take: 100,
        select: { id: true, number: true, status: true, reportedAt: true, model: true, faultDescription: true, product: { select: { id: true, name: true } } },
      }),
      this.prisma.sale.groupBy({
        by: ['type'],
        where: { customerId: id, status: 'COMPLETED' },
        _sum: { total: true },
        _count: true,
      }),
    ]);

    await this.audit.log(ctx, 'customer.view', 'Customer', id);
    const sum = (type: string) => totals.find((t) => t.type === type);
    return {
      ...customer,
      stats: {
        purchases: sum('SALE')?._count ?? 0,
        purchaseTotal: sum('SALE')?._sum.total ?? new Prisma.Decimal(0),
        refunds: sum('REFUND')?._count ?? 0,
        refundTotal: sum('REFUND')?._sum.total ?? new Prisma.Decimal(0),
      },
      sales: sales.filter((s) => s.type !== 'REFUND'),
      refunds: sales.filter((s) => s.type === 'REFUND'),
      serials,
      warranties,
      deliveries,
      service,
    };
  }

  async create(ctx: RequestContext, dto: CustomerDto) {
    const data = normaliseCustomer(dto);
    await this.assertUniquePib(ctx.user.companyId, data.pib);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({ data: { ...data, companyId: ctx.user.companyId } });
      await this.audit.log(ctx, 'customer.create', 'Customer', created.id, { after: created }, tx);
      return created;
    });
  }

  async update(ctx: RequestContext, id: string, dto: CustomerDto) {
    const before = await this.prisma.customer.findFirst({ where: { id, companyId: ctx.user.companyId, deletedAt: null } });
    if (!before) throw new NotFoundException('customers.notFound');
    const data = normaliseCustomer(dto);
    await this.assertUniquePib(ctx.user.companyId, data.pib, id);
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.customer.update({ where: { id }, data });
      await this.audit.log(ctx, 'customer.update', 'Customer', id, { before, after }, tx);
      return after;
    });
  }

  /**
   * Deletion request (right to erasure). Records with legally required retention
   * (receipts, warranties) keep their link, so the customer is anonymised instead
   * of being physically removed.
   */
  async remove(ctx: RequestContext, id: string) {
    const before = await this.prisma.customer.findFirst({ where: { id, companyId: ctx.user.companyId, deletedAt: null } });
    if (!before) throw new NotFoundException('customers.notFound');
    const open = await this.prisma.delivery.count({ where: { customerId: id, status: { notIn: ['DELIVERED', 'FAILED', 'RETURNED'] } } })
      + await this.prisma.serviceRequest.count({ where: { customerId: id, status: { notIn: ['RETURNED_TO_CUSTOMER', 'REJECTED', 'CLOSED'] } } });
    if (open) throw new ConflictException('customers.hasOpenDocuments');
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          firstName: before.type === 'INDIVIDUAL' ? '[obrisano]' : before.firstName,
          lastName: before.type === 'INDIVIDUAL' ? '[obrisano]' : before.lastName,
          phone: null,
          email: null,
          address: before.type === 'INDIVIDUAL' ? null : before.address,
          notes: null,
          marketingConsent: false,
        },
      });
      // Erase personal data from earlier audit snapshots; keep only the fact that changes happened.
      await tx.auditLog.updateMany({
        where: { companyId: ctx.user.companyId, entityType: 'Customer', entityId: id },
        data: { before: Prisma.DbNull, after: Prisma.DbNull },
      });
      // The audit log stores only the fact of deletion, not the erased personal data.
      await this.audit.log(ctx, 'customer.delete', 'Customer', id, { before: { type: before.type } }, tx);
    });
  }

  private async assertUniquePib(companyId: string, pib: string | null | undefined, excludeId?: string) {
    if (!pib) return;
    const taken = await this.prisma.customer.findFirst({
      where: { companyId, pib, deletedAt: null, ...(excludeId && { NOT: { id: excludeId } }) },
      select: { id: true },
    });
    if (taken) throw new ConflictException('customers.pibExists');
  }
}
