import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PackagePlus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { EmptyState, PageHeader, Pagination, Skeleton, Table, Td, Th, Tr } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import type { GoodsReceiptListItem, ReceiptStatus } from '@/services/inventory';
import { ReceiptStatusBadge } from './shared';

export function GoodsReceiptsPage() {
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const navigate = useNavigate();
  const canReceive = useCan('inventory.receive');
  const canSeeCost = useCan('products.view_cost');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReceiptStatus | ''>('');
  const [page, setPage] = useState(1);
  const query = { search, status, page, pageSize: 25 };
  const { data, isLoading } = useQuery({ queryKey: ['goods-receipts', query], queryFn: () => api.get<Paginated<GoodsReceiptListItem>>('/goods-receipts', query), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader
        title={t('receipts.title')}
        description={t('receipts.subtitle')}
        actions={canReceive && <Link to="/purchases/new" className={buttonVariants()}><PackagePlus /> {t('receipts.new')}</Link>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder={t('receipts.search')} aria-label={t('receipts.search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select className="w-auto" value={status} onChange={(e) => { setStatus(e.target.value as ReceiptStatus | ''); setPage(1); }} aria-label={t('receipts.status')}>
            <option value="">{t('receipts.allStatuses')}</option>
            {(['DRAFT', 'POSTED', 'CANCELLED'] as const).map((s) => <option key={s} value={s}>{t(`receiptStatus.${s}`)}</option>)}
          </Select>
        </div>
        {isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : !data?.items.length ? (
          <EmptyState title={t('receipts.empty')} description={t('receipts.emptyText')} action={canReceive ? <Link to="/purchases/new" className={buttonVariants()}><PackagePlus /> {t('receipts.new')}</Link> : undefined} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>{t('receipts.number')}</Th>
                  <Th>{t('receipts.date')}</Th>
                  <Th>{t('receipts.supplier')}</Th>
                  <Th>{t('receipts.invoice')}</Th>
                  <Th>{t('receipts.warehouse')}</Th>
                  <Th className="text-right">{t('receipts.items')}</Th>
                  {canSeeCost && <Th className="text-right">{t('receipts.total')}</Th>}
                  <Th>{t('receipts.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <Tr key={r.id} className="cursor-pointer" onClick={() => navigate(`/purchases/${r.id}`)}>
                    <Td className="font-mono text-xs"><Link to={`/purchases/${r.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand-600">{r.number}</Link></Td>
                    <Td>{f.date(r.status === 'POSTED' ? r.receivedAt : r.createdAt)}</Td>
                    <Td className="font-medium">{r.supplier.name}</Td>
                    <Td>{r.supplierInvoiceNumber ?? '—'}</Td>
                    <Td>{r.warehouse.name}</Td>
                    <Td className="tabular text-right">{r._count.items}</Td>
                    {canSeeCost && <Td className="tabular text-right">{f.money(r.total)}</Td>}
                    <Td><ReceiptStatusBadge status={r.status} /></Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
