import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PackagePlus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { EmptyState, PageHeader, Pagination, Skeleton, Table, Tabs, Td, Th } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import { categoryName } from '@/services/catalog';
import type { Movement, StockRow, Warehouse } from '@/services/inventory';
import { StockBadge } from '../products/shared';

const MOVEMENT_TYPES = ['GOODS_RECEIPT', 'SALE', 'SALE_RETURN', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'INVENTORY_COUNT', 'WRITE_OFF', 'PURCHASE_RETURN', 'OPENING_BALANCE'];

const documentLink = (m: Movement) => (m.documentType === 'GoodsReceipt' && m.documentId ? `/purchases/${m.documentId}` : null);

export function InventoryPage() {
  const { t, i18n } = useTranslation('inventory');
  const f = useFormat();
  const canSeeCost = useCan('products.view_cost');
  const canReceive = useCan('inventory.receive');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as 'stock' | 'movements') ?? 'stock';
  const [search, setSearch] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Warehouse[]>('/warehouses') });

  const stockQuery = { search, warehouseId, stock: stockFilter, page, pageSize: 50 };
  const stock = useQuery({
    queryKey: ['inventory', 'stock', stockQuery],
    queryFn: () => api.get<Paginated<StockRow> & { summary: { units: number; value: string | null } }>('/inventory/stock', stockQuery),
    enabled: tab === 'stock',
    placeholderData: keepPreviousData,
  });
  const moveQuery = { search, warehouseId, type, page, pageSize: 50 };
  const moves = useQuery({
    queryKey: ['inventory', 'movements', moveQuery],
    queryFn: () => api.get<Paginated<Movement>>('/inventory/movements', moveQuery),
    enabled: tab === 'movements',
    placeholderData: keepPreviousData,
  });

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <>
      <PageHeader
        title={t('stock.title')}
        description={t('stock.subtitle')}
        actions={canReceive && <Link to="/purchases/new" className={buttonVariants()}><PackagePlus /> {t('receipts.new')}</Link>}
      />
      {tab === 'stock' && stock.data && (
        <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Card className="p-4"><p className="text-xs text-ink-2">{t('stock.units')}</p><p className="mt-1 text-lg font-semibold">{f.number(stock.data.summary.units)}</p></Card>
          {stock.data.summary.value !== null && <Card className="p-4"><p className="text-xs text-ink-2">{t('stock.value')}</p><p className="mt-1 text-lg font-semibold">{f.money(stock.data.summary.value)}</p></Card>}
        </div>
      )}
      <Card>
        <Tabs className="px-3" value={tab} onChange={(v) => { setParams({ tab: v }, { replace: true }); setPage(1); }} items={[{ value: 'stock', label: t('stock.tab') }, { value: 'movements', label: t('movements.tab') }]} />
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder={tab === 'stock' ? t('stock.search') : t('movements.search')} aria-label={t('stock.search')} value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} />
          </div>
          <Select className="w-auto" value={warehouseId} onChange={(e) => resetPage(setWarehouseId)(e.target.value)} aria-label={t('receipts.warehouse')}>
            <option value="">{t('stock.allWarehouses')}</option>
            {warehouses.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
          {tab === 'stock' ? (
            <Select className="w-auto" value={stockFilter} onChange={(e) => resetPage(setStockFilter)(e.target.value)} aria-label={t('stock.filter')}>
              <option value="">{t('products:filters.allStock')}</option>
              <option value="in">{t('products:filters.inStock')}</option>
              <option value="low">{t('products:filters.lowStock')}</option>
              <option value="out">{t('products:filters.outOfStock')}</option>
            </Select>
          ) : (
            <Select className="w-auto" value={type} onChange={(e) => resetPage(setType)(e.target.value)} aria-label={t('movements.type')}>
              <option value="">{t('movements.allTypes')}</option>
              {MOVEMENT_TYPES.map((m) => <option key={m} value={m}>{t(`common:movementType.${m}`)}</option>)}
            </Select>
          )}
        </div>

        {tab === 'stock' &&
          (stock.isLoading ? (
            <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : !stock.data?.items.length ? (
            <EmptyState title={t('stock.empty')} description={t('stock.emptyText')} />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>{t('form.product')}</Th>
                    <Th>{t('receipts.warehouse')}</Th>
                    <Th className="text-right">{t('stock.quantity')}</Th>
                    <Th className="text-right">{t('stock.reserved')}</Th>
                    <Th>{t('stock.available')}</Th>
                    {canSeeCost && <Th className="text-right">{t('stock.averageCost')}</Th>}
                    {canSeeCost && <Th className="text-right">{t('stock.value')}</Th>}
                  </tr>
                </thead>
                <tbody>
                  {stock.data.items.map((s) => (
                    <tr key={s.id}>
                      <Td>
                        <Link to={`/products/${s.product.id}`} className="font-medium hover:text-brand-600">{s.product.name}</Link>
                        <div className="text-xs text-ink-3">{s.product.sku} · {s.product.brand?.name ?? '—'} · {categoryName(s.product.category, i18n.language)}</div>
                      </Td>
                      <Td>{s.warehouse.name}</Td>
                      <Td className="tabular text-right">{s.quantity}</Td>
                      <Td className="tabular text-right">{s.reserved}</Td>
                      <Td><StockBadge available={s.available} minStock={s.product.minStock} /></Td>
                      {canSeeCost && <Td className="tabular text-right">{f.money(s.averageCost)}</Td>}
                      {canSeeCost && <Td className="tabular text-right font-medium">{f.money(s.value)}</Td>}
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={stock.data.page} pageSize={stock.data.pageSize} total={stock.data.total} onPage={setPage} />
            </>
          ))}

        {tab === 'movements' &&
          (moves.isLoading ? (
            <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : !moves.data?.items.length ? (
            <EmptyState title={t('movements.empty')} description={t('movements.emptyText')} />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>{t('movements.date')}</Th>
                    <Th>{t('movements.type')}</Th>
                    <Th>{t('form.product')}</Th>
                    <Th>{t('form.serials')}</Th>
                    <Th>{t('movements.document')}</Th>
                    <Th>{t('receipts.warehouse')}</Th>
                    <Th className="text-right">{t('stock.quantity')}</Th>
                    <Th className="text-right">{t('movements.balance')}</Th>
                    <Th>{t('movements.user')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {moves.data.items.map((m) => {
                    const link = documentLink(m);
                    return (
                      <tr key={m.id}>
                        <Td className="whitespace-nowrap">{f.dateTime(m.createdAt)}</Td>
                        <Td>{t(`common:movementType.${m.type}`)}</Td>
                        <Td><Link to={`/products/${m.product.id}`} className="hover:text-brand-600">{m.product.name}</Link></Td>
                        <Td className="font-mono text-xs">{m.serialNumber ? <Link to={`/serials?code=${encodeURIComponent(m.serialNumber.serialNumber)}`} className="hover:text-brand-600">{m.serialNumber.serialNumber}</Link> : '—'}</Td>
                        <Td className="font-mono text-xs">{link ? <Link to={link} className="hover:text-brand-600">{m.documentNumber}</Link> : (m.documentNumber ?? m.documentType)}</Td>
                        <Td>{m.warehouse.name}</Td>
                        <Td className={cn('tabular text-right font-medium', m.quantity > 0 ? 'text-success-700' : 'text-danger-700')}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</Td>
                        <Td className="tabular text-right">{m.balanceAfter}</Td>
                        <Td className="text-ink-2">{m.user ? `${m.user.firstName} ${m.user.lastName}` : '—'}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              <Pagination page={moves.data.page} pageSize={moves.data.pageSize} total={moves.data.total} onPage={setPage} />
            </>
          ))}
      </Card>
    </>
  );
}
