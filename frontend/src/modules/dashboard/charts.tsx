import { BarChart3, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, Skeleton, Table, Td, Th } from '@/components/ui/misc';

export const CHART = {
  series1: '#257de0',
  series2: '#f47230',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  ink2: '#666666',
};

export const axisProps = {
  tick: { fill: CHART.ink2, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: CHART.axis },
} as const;

export function ChartTooltip({
  active,
  payload,
  label,
  formatLabel,
  formatValue,
}: TooltipProps<number, string> & { formatLabel?: (l: string) => string; formatValue: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium text-ink">{formatLabel ? formatLabel(String(label)) : label}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="tabular ml-auto pl-3 font-medium text-ink">{formatValue(Number(p.value))}</span>
        </div>
      ))}
    </div>
  );
}

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'right';
}

/** Card with a chart and an accessible table view toggle. */
export function ChartCard<T>({
  title,
  description,
  loading,
  empty,
  rows,
  columns,
  height = 260,
  children,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  loading?: boolean;
  empty?: boolean;
  rows: T[];
  columns: Column<T>[];
  height?: number;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { t } = useTranslation('dashboard');
  const [table, setTable] = useState(false);
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            <Button variant="ghost" size="icon" onClick={() => setTable((v) => !v)} aria-label={table ? t('showChart') : t('showTable')} title={table ? t('showChart') : t('showTable')}>
              {table ? <BarChart3 /> : <Table2 />}
            </Button>
          </>
        }
      />
      <div className="flex-1 p-4">
        {loading ? (
          <div style={{ height }}>
            <Skeleton className="h-full w-full" />
          </div>
        ) : empty ? (
          <div style={{ minHeight: height }} className="flex items-center justify-center">
            <EmptyState title={t('noData')} description={t('noDataText')} />
          </div>
        ) : table ? (
          <div style={{ maxHeight: height + 40 }} className="overflow-y-auto">
            <Table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <Th key={c.key} className={c.align === 'right' ? 'text-right' : ''}>
                      {c.header}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <Td key={c.key} className={c.align === 'right' ? 'tabular text-right' : ''}>
                        {c.cell(r)}
                      </Td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <div style={{ height }}>{children}</div>
        )}
      </div>
    </Card>
  );
}

/** Ranked horizontal bar chart - single series, single hue. */
export function RankedBars<T extends Record<string, unknown>>({
  data,
  labelKey,
  valueKey,
  name,
  formatValue,
  formatAxis,
  color = CHART.series1,
}: {
  data: T[];
  labelKey: keyof T & string;
  valueKey: keyof T & string;
  name: string;
  formatValue: (v: number) => string;
  formatAxis: (v: number) => string;
  color?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke={CHART.grid} />
        <XAxis type="number" {...axisProps} tickFormatter={formatAxis} />
        <YAxis type="category" dataKey={labelKey} {...axisProps} width={130} interval={0} tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)} />
        <Tooltip cursor={{ fill: 'rgba(37,125,224,0.06)' }} content={<ChartTooltip formatValue={formatValue} />} />
        <Bar dataKey={valueKey} name={name} fill={color} radius={[0, 4, 4, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
