import {
  AlertTriangle,
  Boxes,
  CalendarDays,
  CalendarRange,
  Coins,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wallet,
  Warehouse,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardHeader } from '@/components/ui/card';
import { Badge, EmptyState, PageHeader, Skeleton, Tabs } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useAuth } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { categoryName } from '@/services/catalog';
import { useDashboardActivity, useDashboardCharts, useDashboardSummary, type DashboardActivity } from '@/services/dashboard';
import { axisProps, CHART, ChartCard, ChartTooltip, RankedBars } from './charts';

type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
const toneClass: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-600',
  success: 'bg-success-50 text-success-600',
  warning: 'bg-warning-50 text-warning-600',
  danger: 'bg-danger-50 text-danger-600',
  neutral: 'bg-canvas text-ink-2',
};

function Kpi({ icon: Icon, label, value, hint, tone = 'brand', to, loading }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; to?: string; loading?: boolean }) {
  const body = (
    <Card className={cn('h-full p-4 transition-shadow', to && 'hover:shadow-md')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink-2">{label}</p>
          {loading ? <Skeleton className="mt-2 h-7 w-28" /> : <p className="mt-1 truncate text-xl font-semibold tracking-tight text-ink">{value}</p>}
          {hint && <p className="mt-1 truncate text-xs text-ink-3">{hint}</p>}
        </div>
        <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', toneClass[tone])}>
          <Icon className="size-[18px]" />
        </div>
      </div>
    </Card>
  );
  return to ? (
    <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

const RANGES = [7, 30, 90, 365] as const;

export function DashboardPage() {
  const { t, i18n } = useTranslation('dashboard');
  const f = useFormat();
  const user = useAuth((s) => s.user)!;
  const [days, setDays] = useState<number>(30);
  const summary = useDashboardSummary();
  const charts = useDashboardCharts(days);
  const s = summary.data;
  const c = charts.data;
  const lang = i18n.language;

  const money = (v: number) => f.money(v);
  const axisMoney = (v: number) => f.moneyShort(v);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('welcome', { name: user.firstName })}
        actions={
          <div role="group" aria-label={t('range.label')} className="inline-flex rounded-lg border border-line bg-white p-0.5">
            {RANGES.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={cn('rounded-md px-3 py-1.5 text-xs font-medium', days === d ? 'bg-navy-900 text-white' : 'text-ink-2 hover:text-ink')}
              >
                {t(`range.d${d}`)}
              </button>
            ))}
          </div>
        }
      />

      {summary.isError && (
        <div className="mb-4 rounded-lg border border-danger-600/20 bg-danger-50 px-4 py-3 text-sm text-danger-700">{t('loadError')}</div>
      )}

      <section aria-label={t('kpi.section')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Coins} label={t('kpi.todaySales')} value={money(s?.todaySales ?? 0)} hint={t('kpi.receiptsToday', { count: s?.receiptsToday ?? 0 })} loading={summary.isLoading} />
        <Kpi icon={CalendarDays} label={t('kpi.monthSales')} value={money(s?.monthSales ?? 0)} hint={t('kpi.receiptsMonth', { count: s?.receiptsMonth ?? 0 })} loading={summary.isLoading} />
        <Kpi icon={CalendarRange} label={t('kpi.yearSales')} value={money(s?.yearSales ?? 0)} loading={summary.isLoading} />
        <Kpi icon={ShoppingBag} label={t('kpi.averageOrder')} value={money(s?.averageOrderValue ?? 0)} hint={t('kpi.thisMonth')} loading={summary.isLoading} />

        <Kpi icon={Receipt} label={t('kpi.receipts')} value={f.number(s?.receiptsMonth ?? 0)} hint={t('kpi.thisMonth')} tone="neutral" loading={summary.isLoading} />
        {s?.grossProfitMonth !== null && (
          <Kpi icon={TrendingUp} label={t('kpi.grossProfit')} value={money(s?.grossProfitMonth ?? 0)} hint={t('kpi.grossProfitHint')} tone="success" loading={summary.isLoading} />
        )}
        {s?.inventoryValue !== null && (
          <Kpi icon={Warehouse} label={t('kpi.inventoryValue')} value={money(s?.inventoryValue ?? 0)} hint={t('kpi.units', { count: s?.inventoryUnits ?? 0 })} tone="neutral" loading={summary.isLoading} />
        )}
        <Kpi icon={Package} label={t('kpi.products')} value={f.number(s?.productCount ?? 0)} hint={t('kpi.activeProducts')} tone="neutral" to="/products" loading={summary.isLoading} />

        <Kpi
          icon={AlertTriangle}
          label={t('kpi.lowStock')}
          value={f.number(s?.lowStockCount ?? 0)}
          hint={s?.lowStockCount ? t('kpi.lowStockHint') : t('kpi.allGood')}
          tone={s?.lowStockCount ? 'warning' : 'success'}
          to="/products?stock=low"
          loading={summary.isLoading}
        />
        <Kpi icon={Truck} label={t('kpi.awaitingDelivery')} value={f.number(s?.awaitingDelivery ?? 0)} tone="neutral" loading={summary.isLoading} />
        <Kpi icon={ShieldCheck} label={t('kpi.activeWarranties')} value={f.number(s?.activeWarranties ?? 0)} tone="neutral" loading={summary.isLoading} />
        <Kpi icon={Wrench} label={t('kpi.awaitingService')} value={f.number(s?.awaitingService ?? 0)} tone={s?.awaitingService ? 'warning' : 'neutral'} loading={summary.isLoading} />
        <Kpi icon={Wallet} label={t('kpi.cashBalance')} value={money(s?.cashBalance ?? 0)} hint={t('kpi.openShifts', { count: s?.openShifts ?? 0 })} tone="neutral" loading={summary.isLoading} />
      </section>

      <section className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartCard
            title={t('charts.dailyRevenue')}
            description={t('charts.dailyRevenueHint')}
            loading={charts.isLoading}
            empty={!c?.daily.some((r) => r.revenue !== 0)}
            rows={c?.daily ?? []}
            columns={[
              { key: 'd', header: t('table.day'), cell: (r) => f.date(r.day) },
              { key: 'r', header: t('table.receipts'), cell: (r) => f.number(r.receipts), align: 'right' },
              { key: 'v', header: t('table.revenue'), cell: (r) => money(r.revenue), align: 'right' },
            ]}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={c?.daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CHART.series1} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={CHART.series1} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="day" {...axisProps} tickFormatter={f.dayLabel} minTickGap={24} />
                <YAxis {...axisProps} axisLine={false} tickFormatter={axisMoney} width={56} />
                <Tooltip cursor={{ stroke: CHART.axis }} content={<ChartTooltip formatLabel={f.date} formatValue={money} />} />
                <Area type="monotone" dataKey="revenue" name={t('table.revenue')} stroke={CHART.series1} strokeWidth={2} fill="url(#rev)" activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
        <ChartCard
          title={t('charts.paymentMethods')}
          description={t('charts.lastDays', { count: days })}
          loading={charts.isLoading}
          empty={!c?.byPaymentMethod.length}
          rows={c?.byPaymentMethod ?? []}
          columns={[
            { key: 'm', header: t('table.method'), cell: (r) => t(`common:paymentMethods.${r.method}`) },
            { key: 'c', header: t('table.count'), cell: (r) => f.number(r.count), align: 'right' },
            { key: 'a', header: t('table.amount'), cell: (r) => money(r.amount), align: 'right' },
          ]}
        >
          <RankedBars
            data={(c?.byPaymentMethod ?? []).map((r) => ({ ...r, label: t(`common:paymentMethods.${r.method}`) }))}
            labelKey="label"
            valueKey="amount"
            name={t('table.amount')}
            formatValue={money}
            formatAxis={axisMoney}
          />
        </ChartCard>
      </section>

      <section className="mt-4">
        <ChartCard
          title={t('charts.monthlyRevenue')}
          description={t('charts.monthlyRevenueHint')}
          loading={charts.isLoading}
          empty={!c?.monthly.some((r) => r.revenue !== 0 || r.previous !== 0)}
          rows={c?.monthly ?? []}
          height={240}
          columns={[
            { key: 'm', header: t('table.month'), cell: (r) => f.monthLabel(r.month) },
            { key: 'r', header: t('charts.thisPeriod'), cell: (r) => money(r.revenue), align: 'right' },
            { key: 'p', header: t('charts.previousYear'), cell: (r) => money(r.previous), align: 'right' },
          ]}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={c?.monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="month" {...axisProps} tickFormatter={f.monthLabel} />
              <YAxis {...axisProps} axisLine={false} tickFormatter={axisMoney} width={56} />
              <Tooltip cursor={{ stroke: CHART.axis }} content={<ChartTooltip formatLabel={f.monthLabel} formatValue={money} />} />
              <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: CHART.ink2, paddingBottom: 8 }} />
              <Line type="monotone" dataKey="revenue" name={t('charts.thisPeriod')} stroke={CHART.series1} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
              <Line type="monotone" dataKey="previous" name={t('charts.previousYear')} stroke={CHART.series2} strokeWidth={2} strokeDasharray="4 3" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title={t('charts.byCategory')}
          description={t('charts.lastDays', { count: days })}
          loading={charts.isLoading}
          empty={!c?.byCategory.length}
          rows={c?.byCategory ?? []}
          columns={[
            { key: 'n', header: t('table.category'), cell: (r) => categoryName(r, lang) },
            { key: 'q', header: t('table.quantity'), cell: (r) => f.number(r.quantity), align: 'right' },
            { key: 'v', header: t('table.revenue'), cell: (r) => money(r.revenue), align: 'right' },
          ]}
        >
          <RankedBars data={(c?.byCategory ?? []).map((r) => ({ ...r, label: categoryName(r, lang) }))} labelKey="label" valueKey="revenue" name={t('table.revenue')} formatValue={money} formatAxis={axisMoney} />
        </ChartCard>
        <ChartCard
          title={t('charts.byBrand')}
          description={t('charts.lastDays', { count: days })}
          loading={charts.isLoading}
          empty={!c?.byBrand.length}
          rows={c?.byBrand ?? []}
          columns={[
            { key: 'n', header: t('table.brand'), cell: (r) => r.name ?? t('noBrand') },
            { key: 'q', header: t('table.quantity'), cell: (r) => f.number(r.quantity), align: 'right' },
            { key: 'v', header: t('table.revenue'), cell: (r) => money(r.revenue), align: 'right' },
          ]}
        >
          <RankedBars data={(c?.byBrand ?? []).map((r) => ({ ...r, label: r.name ?? t('noBrand') }))} labelKey="label" valueKey="revenue" name={t('table.revenue')} formatValue={money} formatAxis={axisMoney} />
        </ChartCard>
        <ChartCard
          title={t('charts.topProducts')}
          description={t('charts.lastDays', { count: days })}
          loading={charts.isLoading}
          empty={!c?.topProducts.length}
          rows={c?.topProducts ?? []}
          columns={[
            { key: 'n', header: t('table.product'), cell: (r) => <Link className="text-brand-600 hover:underline" to={`/products/${r.id}`}>{r.name}</Link> },
            { key: 'q', header: t('table.quantity'), cell: (r) => f.number(r.quantity), align: 'right' },
            { key: 'v', header: t('table.revenue'), cell: (r) => money(r.revenue), align: 'right' },
          ]}
        >
          <RankedBars data={c?.topProducts ?? []} labelKey="name" valueKey="quantity" name={t('table.quantity')} formatValue={f.number} formatAxis={f.number} />
        </ChartCard>
        {s?.grossProfitMonth !== null ? (
          <ChartCard
            title={t('charts.profitByCategory')}
            description={t('charts.profitHint')}
            loading={charts.isLoading}
            empty={!c?.byCategory.length}
            rows={c?.byCategory ?? []}
            columns={[
              { key: 'n', header: t('table.category'), cell: (r) => categoryName(r, lang) },
              { key: 'p', header: t('table.profit'), cell: (r) => money(r.profit ?? 0), align: 'right' },
            ]}
          >
            <RankedBars data={(c?.byCategory ?? []).map((r) => ({ ...r, label: categoryName(r, lang) }))} labelKey="label" valueKey="profit" name={t('table.profit')} formatValue={money} formatAxis={axisMoney} />
          </ChartCard>
        ) : (
          <div />
        )}
      </section>

      {s?.inventoryValue !== null && (
        <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title={t('charts.inventoryValue')}
            description={t('charts.inventoryValueHint')}
            loading={charts.isLoading}
            empty={!c?.inventoryByCategory.length}
            rows={c?.inventoryByCategory ?? []}
            columns={[
              { key: 'n', header: t('table.category'), cell: (r) => categoryName(r, lang) },
              { key: 'u', header: t('table.units'), cell: (r) => f.number(r.units), align: 'right' },
              { key: 'v', header: t('table.value'), cell: (r) => money(r.value), align: 'right' },
            ]}
          >
            <RankedBars data={(c?.inventoryByCategory ?? []).map((r) => ({ ...r, label: categoryName(r, lang) }))} labelKey="label" valueKey="value" name={t('table.value')} formatValue={money} formatAxis={axisMoney} />
          </ChartCard>
          <RecentActivity />
        </section>
      )}
      {s?.inventoryValue === null && (
        <section className="mt-4">
          <RecentActivity />
        </section>
      )}
    </>
  );
}

type ActivityTab = keyof DashboardActivity;

function RecentActivity() {
  const { t } = useTranslation('dashboard');
  const f = useFormat();
  const { data, isLoading } = useDashboardActivity();
  const [tab, setTab] = useState<ActivityTab>('sales');
  const tabs: ActivityTab[] = ['sales', 'purchases', 'deliveries', 'refunds', 'warranties', 'service', 'movements'];

  const rows: { id: string; title: ReactNode; meta: ReactNode; right?: ReactNode; date: string }[] = [];
  if (data) {
    const person = (p: { firstName: string | null; lastName: string | null; companyName?: string | null } | null) =>
      p ? p.companyName || [p.firstName, p.lastName].filter(Boolean).join(' ') : t('activity.walkIn');
    if (tab === 'sales') data.sales.forEach((r) => rows.push({ id: r.id, title: r.number, meta: person(r.customer), right: f.money(r.total), date: r.createdAt }));
    if (tab === 'refunds') data.refunds.forEach((r) => rows.push({ id: r.id, title: r.number, meta: t(`common:saleStatus.${r.status}`), right: f.money(r.total), date: r.createdAt }));
    if (tab === 'purchases') data.purchases.forEach((r) => rows.push({ id: r.id, title: r.number, meta: r.supplier.name, right: f.money(r.total), date: r.receivedAt }));
    if (tab === 'deliveries') data.deliveries.forEach((r) => rows.push({ id: r.id, title: `${r.number} · ${r.city}`, meta: r.contactName, right: <Badge>{t(`common:deliveryStatus.${r.status}`)}</Badge>, date: r.updatedAt }));
    if (tab === 'warranties') data.warranties.forEach((r) => rows.push({ id: r.id, title: r.number, meta: r.product.name, right: f.date(r.endDate), date: r.createdAt }));
    if (tab === 'service') data.service.forEach((r) => rows.push({ id: r.id, title: r.number, meta: r.product?.name ?? r.model, right: <Badge>{t(`common:serviceStatus.${r.status}`)}</Badge>, date: r.createdAt }));
    if (tab === 'movements')
      data.movements.forEach((r) =>
        rows.push({
          id: r.id,
          title: <Link to={`/products/${r.product.id}`} className="hover:underline">{r.product.name}</Link>,
          meta: `${t(`common:movementType.${r.type}`)} · ${r.warehouse.name}`,
          right: <span className={cn('tabular font-medium', r.quantity > 0 ? 'text-success-700' : 'text-danger-700')}>{r.quantity > 0 ? `+${r.quantity}` : r.quantity}</span>,
          date: r.createdAt,
        }),
      );
  }

  return (
    <Card className="flex flex-col">
      <CardHeader title={t('activity.title')} />
      <Tabs className="px-3" value={tab} onChange={setTab} items={tabs.map((k) => ({ value: k, label: t(`activity.${k}`) }))} />
      <div className="max-h-[300px] flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Boxes />} title={t('activity.empty')} description={t(`activity.emptyHint.${tab}`)} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{r.title}</p>
                  <p className="truncate text-xs text-ink-3">
                    {r.meta} · {f.dateTime(r.date)}
                  </p>
                </div>
                {r.right && <div className="shrink-0 text-sm">{r.right}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
