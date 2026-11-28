import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '../auth/permissions';
import type { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/**
 * All figures are computed live from PostgreSQL.
 * Revenue = completed SALE receipts minus completed REFUND receipts (VAT included).
 * Gross profit = (line total - VAT - acquisition cost snapshot).
 * Advance receipts are excluded from revenue until the final receipt is issued.
 */
const local = (col: Prisma.Sql, tz: string) => Prisma.sql`((${col}) AT TIME ZONE 'UTC') AT TIME ZONE ${tz}`;
const nowLocal = (tz: string) => Prisma.sql`(now() AT TIME ZONE ${tz})`;

type Num = Prisma.Decimal | number | bigint | null;
const n = (v: Num) => (v === null ? 0 : Number(v));

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private async tz(companyId: string) {
    const s = await this.prisma.companySettings.findUnique({ where: { companyId }, select: { timezone: true } });
    return s?.timezone ?? 'Europe/Belgrade';
  }

  async summary(user: AuthUser) {
    const companyId = user.companyId;
    const tz = await this.tz(companyId);
    const completedAt = local(Prisma.sql`s."completedAt"`, tz);
    const now = nowLocal(tz);

    const [sales] = await this.prisma.$queryRaw<
      { today: Num; month: Num; year: Num; receipts_today: Num; receipts_month: Num; sales_month: Num }[]
    >`
      SELECT
        COALESCE(SUM(CASE WHEN ${completedAt} >= date_trunc('day', ${now}) THEN signed END), 0) AS today,
        COALESCE(SUM(CASE WHEN ${completedAt} >= date_trunc('month', ${now}) THEN signed END), 0) AS month,
        COALESCE(SUM(signed), 0) AS year,
        COUNT(*) FILTER (WHERE s.type = 'SALE' AND ${completedAt} >= date_trunc('day', ${now})) AS receipts_today,
        COUNT(*) FILTER (WHERE s.type = 'SALE' AND ${completedAt} >= date_trunc('month', ${now})) AS receipts_month,
        COALESCE(SUM(CASE WHEN s.type = 'SALE' AND ${completedAt} >= date_trunc('month', ${now}) THEN s.total END), 0) AS sales_month
      FROM (
        SELECT *, CASE WHEN type = 'REFUND' THEN -total ELSE total END AS signed FROM "Sale"
      ) s
      WHERE s."companyId" = ${companyId}::uuid
        AND s.status = 'COMPLETED' AND s.type IN ('SALE', 'REFUND')
        AND ${completedAt} >= date_trunc('year', ${now})`;

    const [profit] = await this.prisma.$queryRaw<{ gross: Num }[]>`
      SELECT COALESCE(SUM(
        (CASE WHEN s.type = 'REFUND' THEN -1 ELSE 1 END) *
        (i."lineTotal" - i."taxAmount" - i."unitCost" * i.quantity)
      ), 0) AS gross
      FROM "SaleItem" i JOIN "Sale" s ON s.id = i."saleId"
      WHERE s."companyId" = ${companyId}::uuid AND s.status = 'COMPLETED' AND s.type IN ('SALE', 'REFUND')
        AND ${completedAt} >= date_trunc('month', ${now})`;

    const [inventory] = await this.prisma.$queryRaw<{ value: Num; units: Num }[]>`
      SELECT COALESCE(SUM(st.quantity * st."averageCost"), 0) AS value, COALESCE(SUM(st.quantity), 0) AS units
      FROM "Stock" st JOIN "Product" p ON p.id = st."productId"
      WHERE p."companyId" = ${companyId}::uuid AND p."deletedAt" IS NULL`;

    const [lowStock] = await this.prisma.$queryRaw<{ count: Num }[]>`
      SELECT COUNT(*) AS count FROM (
        SELECT p.id FROM "Product" p LEFT JOIN "Stock" st ON st."productId" = p.id
        WHERE p."companyId" = ${companyId}::uuid AND p."deletedAt" IS NULL AND p.status = 'ACTIVE' AND p."minStock" > 0
        GROUP BY p.id, p."minStock"
        HAVING COALESCE(SUM(st.quantity), 0) <= p."minStock"
      ) x`;

    const [cash] = await this.prisma.$queryRaw<{ balance: Num; open_shifts: Num }[]>`
      SELECT COALESCE(SUM(m.amount) FILTER (WHERE m.method = 'CASH'), 0) AS balance, COUNT(DISTINCT sh.id) AS open_shifts
      FROM "CashShift" sh
      JOIN "CashRegister" r ON r.id = sh."cashRegisterId"
      LEFT JOIN "CashMovement" m ON m."cashShiftId" = sh.id
      WHERE r."companyId" = ${companyId}::uuid AND sh.status = 'OPEN'`;

    const [products, awaitingDelivery, activeWarranties, awaitingService] = await Promise.all([
      this.prisma.product.count({ where: { companyId, deletedAt: null, status: 'ACTIVE' } }),
      this.prisma.deliveryItem.aggregate({
        where: { delivery: { companyId, status: { notIn: ['DELIVERED', 'RETURNED', 'FAILED'] } } },
        _sum: { quantity: true },
      }),
      this.prisma.warranty.count({ where: { companyId, status: 'ACTIVE', endDate: { gte: new Date() } } }),
      this.prisma.serviceRequest.count({
        where: { companyId, status: { notIn: ['RETURNED_TO_CUSTOMER', 'REJECTED', 'CLOSED'] } },
      }),
    ]);

    const canSeeCost = user.permissions.has(PERMISSIONS.PRODUCTS_VIEW_COST);
    const receiptsMonth = n(sales.receipts_month);
    return {
      todaySales: n(sales.today),
      monthSales: n(sales.month),
      yearSales: n(sales.year),
      receiptsToday: n(sales.receipts_today),
      receiptsMonth,
      averageOrderValue: receiptsMonth ? n(sales.sales_month) / receiptsMonth : 0,
      productCount: products,
      inventoryValue: canSeeCost ? n(inventory.value) : null,
      inventoryUnits: n(inventory.units),
      grossProfitMonth: canSeeCost ? n(profit.gross) : null,
      lowStockCount: n(lowStock.count),
      awaitingDelivery: awaitingDelivery._sum.quantity ?? 0,
      activeWarranties,
      awaitingService,
      cashBalance: n(cash.balance),
      openShifts: n(cash.open_shifts),
    };
  }

  async charts(user: AuthUser, days: number) {
    const companyId = user.companyId;
    const tz = await this.tz(companyId);
    const completedAt = local(Prisma.sql`s."completedAt"`, tz);
    const now = nowLocal(tz);
    const since = Prisma.sql`date_trunc('day', ${now}) - make_interval(days => ${days - 1}::int)`;
    const signed = Prisma.sql`(CASE WHEN s.type = 'REFUND' THEN -1 ELSE 1 END)`;
    const baseSale = Prisma.sql`s."companyId" = ${companyId}::uuid AND s.status = 'COMPLETED' AND s.type IN ('SALE', 'REFUND')`;

    const daily = await this.prisma.$queryRaw<{ day: string; revenue: Num; receipts: Num }[]>`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
             COALESCE(SUM(${signed} * s.total), 0) AS revenue,
             COUNT(s.id) FILTER (WHERE s.type = 'SALE') AS receipts
      FROM generate_series(date_trunc('day', ${now}) - interval '29 days', date_trunc('day', ${now}), interval '1 day') d(day)
      LEFT JOIN "Sale" s ON ${baseSale} AND date_trunc('day', ${completedAt}) = d.day
      GROUP BY d.day ORDER BY d.day`;

    const monthly = await this.prisma.$queryRaw<{ month: string; revenue: Num; previous: Num }[]>`
      SELECT to_char(m.month, 'YYYY-MM') AS month,
             COALESCE((SELECT SUM(${signed} * s.total) FROM "Sale" s
                       WHERE ${baseSale} AND date_trunc('month', ${completedAt}) = m.month), 0) AS revenue,
             COALESCE((SELECT SUM(${signed} * s.total) FROM "Sale" s
                       WHERE ${baseSale} AND date_trunc('month', ${completedAt}) = m.month - interval '1 year'), 0) AS previous
      FROM generate_series(date_trunc('month', ${now}) - interval '11 months', date_trunc('month', ${now}), interval '1 month') m(month)
      ORDER BY m.month`;

    const itemsJoin = Prisma.sql`
      FROM "SaleItem" i
      JOIN "Sale" s ON s.id = i."saleId"
      JOIN "Product" p ON p.id = i."productId"`;
    const itemsWhere = Prisma.sql`${baseSale} AND ${completedAt} >= ${since}`;

    const [byCategory, byBrand, topProducts, byPayment, inventoryByCategory] = await Promise.all([
      this.prisma.$queryRaw<{ id: string; name: string; name_en: string | null; revenue: Num; profit: Num; quantity: Num }[]>`
        SELECT c.id, c.name, c."nameEn" AS name_en,
               SUM(${signed} * i."lineTotal") AS revenue,
               SUM(${signed} * (i."lineTotal" - i."taxAmount" - i."unitCost" * i.quantity)) AS profit,
               SUM(${signed} * i.quantity) AS quantity
        ${itemsJoin} JOIN "ProductCategory" c ON c.id = p."categoryId"
        WHERE ${itemsWhere}
        GROUP BY c.id ORDER BY revenue DESC LIMIT 10`,
      this.prisma.$queryRaw<{ id: string | null; name: string | null; revenue: Num; quantity: Num }[]>`
        SELECT b.id, b.name, SUM(${signed} * i."lineTotal") AS revenue, SUM(${signed} * i.quantity) AS quantity
        ${itemsJoin} LEFT JOIN "ProductBrand" b ON b.id = p."brandId"
        WHERE ${itemsWhere}
        GROUP BY b.id ORDER BY revenue DESC LIMIT 10`,
      this.prisma.$queryRaw<{ id: string; name: string; sku: string; revenue: Num; quantity: Num }[]>`
        SELECT p.id, p.name, p.sku, SUM(${signed} * i."lineTotal") AS revenue, SUM(${signed} * i.quantity) AS quantity
        ${itemsJoin}
        WHERE ${itemsWhere}
        GROUP BY p.id ORDER BY quantity DESC, revenue DESC LIMIT 10`,
      this.prisma.$queryRaw<{ method: string; amount: Num; count: Num }[]>`
        SELECT pay.method::text AS method, SUM(${signed} * pay.amount) AS amount, COUNT(*) AS count
        FROM "SalePayment" pay JOIN "Sale" s ON s.id = pay."saleId"
        WHERE ${baseSale} AND ${completedAt} >= ${since}
        GROUP BY pay.method ORDER BY amount DESC`,
      this.prisma.$queryRaw<{ id: string; name: string; name_en: string | null; value: Num; units: Num }[]>`
        SELECT c.id, c.name, c."nameEn" AS name_en,
               SUM(st.quantity * st."averageCost") AS value, SUM(st.quantity) AS units
        FROM "Stock" st
        JOIN "Product" p ON p.id = st."productId"
        JOIN "ProductCategory" c ON c.id = p."categoryId"
        WHERE p."companyId" = ${companyId}::uuid AND p."deletedAt" IS NULL AND st.quantity <> 0
        GROUP BY c.id ORDER BY value DESC LIMIT 10`,
    ]);

    const canSeeCost = user.permissions.has(PERMISSIONS.PRODUCTS_VIEW_COST);
    return {
      days,
      daily: daily.map((r) => ({ day: r.day, revenue: n(r.revenue), receipts: n(r.receipts) })),
      monthly: monthly.map((r) => ({ month: r.month, revenue: n(r.revenue), previous: n(r.previous) })),
      byCategory: byCategory.map((r) => ({
        id: r.id,
        name: r.name,
        nameEn: r.name_en,
        revenue: n(r.revenue),
        profit: canSeeCost ? n(r.profit) : null,
        quantity: n(r.quantity),
      })),
      byBrand: byBrand.map((r) => ({ id: r.id, name: r.name, revenue: n(r.revenue), quantity: n(r.quantity) })),
      topProducts: topProducts.map((r) => ({ id: r.id, name: r.name, sku: r.sku, revenue: n(r.revenue), quantity: n(r.quantity) })),
      byPaymentMethod: byPayment.map((r) => ({ method: r.method, amount: n(r.amount), count: n(r.count) })),
      inventoryByCategory: canSeeCost
        ? inventoryByCategory.map((r) => ({ id: r.id, name: r.name, nameEn: r.name_en, value: n(r.value), units: n(r.units) }))
        : [],
    };
  }

  async activity(user: AuthUser) {
    const companyId = user.companyId;
    const take = 8;
    const [sales, refunds, purchases, deliveries, warranties, service, movements] = await Promise.all([
      this.prisma.sale.findMany({
        where: { companyId, type: 'SALE', status: { in: ['COMPLETED', 'PENDING_FISCAL', 'FISCAL_FAILED'] } },
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true, number: true, total: true, status: true, createdAt: true,
          customer: { select: { firstName: true, lastName: true, companyName: true } },
          user: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.sale.findMany({
        where: { companyId, type: 'REFUND' },
        orderBy: { createdAt: 'desc' },
        take,
        select: { id: true, number: true, total: true, status: true, createdAt: true },
      }),
      this.prisma.goodsReceipt.findMany({
        where: { companyId, status: 'POSTED' },
        orderBy: { receivedAt: 'desc' },
        take,
        select: { id: true, number: true, total: true, receivedAt: true, supplier: { select: { name: true } } },
      }),
      this.prisma.delivery.findMany({
        where: { companyId },
        orderBy: { updatedAt: 'desc' },
        take,
        select: { id: true, number: true, status: true, scheduledDate: true, city: true, contactName: true, updatedAt: true },
      }),
      this.prisma.warranty.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take,
        select: { id: true, number: true, endDate: true, createdAt: true, product: { select: { name: true } } },
      }),
      this.prisma.serviceRequest.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take,
        select: { id: true, number: true, status: true, createdAt: true, model: true, product: { select: { name: true } } },
      }),
      this.prisma.stockMovement.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true, type: true, quantity: true, documentNumber: true, createdAt: true,
          product: { select: { id: true, name: true } },
          warehouse: { select: { name: true } },
        },
      }),
    ]);
    return { sales, refunds, purchases, deliveries, warranties, service, movements };
  }
}
