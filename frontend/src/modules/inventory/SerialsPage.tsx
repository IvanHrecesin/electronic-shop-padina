import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ScanBarcode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/form';
import { EmptyState, PageHeader, Pagination, Skeleton, Spinner, Table, Td, Th, Tr } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import { customerName } from '@/services/customers';
import type { SerialDetail, SerialUnit } from '@/services/inventory';
import { SerialStatusBadge } from './shared';

const STATUSES = ['IN_STOCK', 'RESERVED', 'SOLD', 'AWAITING_DELIVERY', 'DELIVERED', 'RETURNED', 'IN_SERVICE', 'REPAIRED', 'WRITTEN_OFF'];

export function SerialsPage() {
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('code') ?? '');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = { search, status, page, pageSize: 50 };
  const { data, isLoading } = useQuery({
    queryKey: ['serials', query],
    queryFn: () => api.get<Paginated<SerialUnit> & { statusCounts: Record<string, number> }>('/serial-numbers', query),
    placeholderData: keepPreviousData,
  });

  // A scanned exact serial opens the unit directly
  useEffect(() => {
    if (data?.items.length === 1 && search.trim().length >= 4 && data.items[0].serialNumber === search.trim().toUpperCase()) setOpenId(data.items[0].id);
  }, [data, search]);

  return (
    <>
      <PageHeader title={t('serials.title')} description={t('serials.subtitle')} />
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => { setStatus(''); setPage(1); }} className={cn('rounded-full border px-3 py-1 text-xs font-medium', status === '' ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-2')}>
          {t('serials.all')} <span className="tabular ml-1 opacity-70">{Object.values(data?.statusCounts ?? {}).reduce((a, b) => a + b, 0)}</span>
        </button>
        {STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }} className={cn('rounded-full border px-3 py-1 text-xs font-medium', status === s ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-2 hover:text-ink')}>
            {t(`common:serialStatus.${s}`)} <span className="tabular ml-1 opacity-70">{data?.statusCounts[s] ?? 0}</span>
          </button>
        ))}
      </div>
      <Card>
        <div className="border-b border-line p-3">
          <div className="relative">
            <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="h-10 pl-9" autoFocus placeholder={t('serials.search')} aria-label={t('serials.search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        {isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : !data?.items.length ? (
          <EmptyState icon={<ScanBarcode />} title={t('serials.empty')} description={t('serials.emptyText')} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>{t('serials.serial')}</Th>
                  <Th>{t('form.product')}</Th>
                  <Th>{t('receipts.status')}</Th>
                  <Th>{t('receipts.warehouse')}</Th>
                  <Th>{t('receipts.supplier')}</Th>
                  <Th>{t('serials.arrival')}</Th>
                  <Th>{t('serials.customer')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((s) => (
                  <Tr key={s.id} className="cursor-pointer" onClick={() => setOpenId(s.id)}>
                    <Td className="font-mono text-xs font-medium">{s.serialNumber}</Td>
                    <Td>{s.product.name}<div className="text-xs text-ink-3">{s.product.brand?.name} {s.product.model}</div></Td>
                    <Td><SerialStatusBadge status={s.status} /></Td>
                    <Td>{s.warehouse?.name ?? '—'}</Td>
                    <Td>{s.supplier?.name ?? '—'}</Td>
                    <Td>{f.date(s.arrivalDate)}</Td>
                    <Td>{s.customer ? customerName(s.customer) : '—'}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <SerialDialog id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function SerialDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const { data, isLoading } = useQuery({ queryKey: ['serials', 'detail', id], queryFn: () => api.get<SerialDetail>(`/serial-numbers/${id}`), enabled: !!id });
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()} size="lg" title={data ? `${t('serials.serial')} ${data.serialNumber}` : t('serials.serial')} description={data?.product.name}>
      {isLoading || !data ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : (
        <div className="space-y-5 text-sm">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <div><dt className="text-xs text-ink-3">{t('receipts.status')}</dt><dd className="mt-1"><SerialStatusBadge status={data.status} /></dd></div>
            <div><dt className="text-xs text-ink-3">{t('form.product')}</dt><dd><Link className="hover:text-brand-600" to={`/products/${data.product.id}`} onClick={onClose}>{data.product.brand?.name} {data.product.model ?? data.product.name}</Link></dd></div>
            <div><dt className="text-xs text-ink-3">{t('receipts.warehouse')}</dt><dd>{data.warehouse?.name ?? '—'}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('receipts.supplier')}</dt><dd>{data.supplier?.name ?? '—'}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('serials.receipt')}</dt><dd>{data.goodsReceiptItem ? <Link className="font-mono text-xs hover:text-brand-600" to={`/purchases/${data.goodsReceiptItem.goodsReceipt.id}`} onClick={onClose}>{data.goodsReceiptItem.goodsReceipt.number}</Link> : '—'}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('serials.arrival')}</dt><dd>{f.date(data.arrivalDate)}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('serials.customer')}</dt><dd>{data.customer ? <Link to={`/customers/${data.customer.id}`} onClick={onClose} className="hover:text-brand-600">{customerName(data.customer)}</Link> : '—'}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('serials.saleDate')}</dt><dd>{f.date(data.saleDate)}</dd></div>
            <div><dt className="text-xs text-ink-3">{t('serials.warrantyEnd')}</dt><dd>{f.date(data.warrantyEnd)}</dd></div>
          </dl>
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">{t('serials.history')}</h4>
            <ol className="relative space-y-3 border-l border-line pl-4">
              {data.movements.map((m) => (
                <li key={m.id}>
                  <span className="absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-white bg-brand-600" />
                  <p className="font-medium">{t(`common:movementType.${m.type}`)} · <span className="font-mono text-xs">{m.documentNumber}</span></p>
                  <p className="text-xs text-ink-3">{f.dateTime(m.createdAt)} · {m.warehouse.name}{m.user ? ` · ${m.user.firstName} ${m.user.lastName}` : ''}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Dialog>
  );
}
