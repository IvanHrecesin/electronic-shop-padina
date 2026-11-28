import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, Truck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Input } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, PageLoader, Pagination, Skeleton, Table, Tabs, Td, Th, Tr } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import type { Supplier, SupplierDetail } from '@/services/inventory';
import { ReceiptStatusBadge } from '../inventory/shared';
import { SupplierFormDialog } from './SupplierFormDialog';

export function SuppliersPage() {
  const { t } = useTranslation('suppliers');
  const f = useFormat();
  const navigate = useNavigate();
  const canManage = useCan('suppliers.manage');
  const canSeeCost = useCan('products.view_cost');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [creating, setCreating] = useState(false);
  const query = { search, page, pageSize: 25, includeInactive };
  const { data, isLoading } = useQuery({ queryKey: ['suppliers', query], queryFn: () => api.get<Paginated<Supplier>>('/suppliers', query), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} actions={canManage && <Button onClick={() => setCreating(true)}><Plus /> {t('actions.new')}</Button>} />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder={t('search')} aria-label={t('search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Checkbox id="sup-inactive" label={t('showInactive')} checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} />
        </div>
        {isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : !data?.items.length ? (
          <EmptyState icon={<Truck />} title={search ? t('empty.filtered') : t('empty.title')} description={search ? undefined : t('empty.text')} action={!search && canManage ? <Button onClick={() => setCreating(true)}><Plus /> {t('actions.new')}</Button> : undefined} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>{t('fields.name')}</Th>
                  <Th>{t('fields.pib')}</Th>
                  <Th>{t('fields.contactPerson')}</Th>
                  <Th>{t('fields.phone')}</Th>
                  <Th className="text-right">{t('table.receipts')}</Th>
                  {canSeeCost && <Th className="text-right">{t('table.purchaseTotal')}</Th>}
                  <Th>{t('table.lastReceipt')}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((s) => (
                  <Tr key={s.id} className="cursor-pointer" onClick={() => navigate(`/suppliers/${s.id}`)}>
                    <Td><Link to={`/suppliers/${s.id}`} className="font-medium hover:text-brand-600" onClick={(e) => e.stopPropagation()}>{s.name}</Link><div className="text-xs text-ink-3">{s.city ?? ''}</div></Td>
                    <Td className="font-mono text-xs">{s.pib ?? '—'}</Td>
                    <Td>{s.contactPerson ?? '—'}</Td>
                    <Td className="whitespace-nowrap">{s.phone ?? '—'}</Td>
                    <Td className="tabular text-right">{s._count?.goodsReceipts ?? 0}</Td>
                    {canSeeCost && <Td className="tabular text-right">{f.money(s.purchaseTotal)}</Td>}
                    <Td className="text-ink-2">{f.date(s.lastReceiptAt)}</Td>
                    <Td>{!s.isActive && <Badge tone="warning">{t('inactive')}</Badge>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <SupplierFormDialog open={creating} onOpenChange={setCreating} onSaved={(s) => navigate(`/suppliers/${s.id}`)} />
    </>
  );
}

export function SupplierDetailPage() {
  const { id } = useParams() as { id: string };
  const { t } = useTranslation('suppliers');
  const f = useFormat();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canManage = useCan('suppliers.manage');
  const canSeeCost = useCan('products.view_cost');
  const canReceive = useCan('inventory.receive');
  const [tab, setTab] = useState<'receipts' | 'products'>('receipts');
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { data: s, isLoading, isError } = useQuery({ queryKey: ['supplier', id], queryFn: () => api.get<SupplierDetail>(`/suppliers/${id}`) });
  const remove = useMutation({
    mutationFn: () => api.delete(`/suppliers/${id}`),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['suppliers'] }); toast.success(t('messages.deleted')); navigate('/suppliers'); },
    onSettled: () => setDeleting(false),
  });

  if (isLoading) return <PageLoader />;
  if (isError || !s) return <EmptyState title={t('messages.notFound')} action={<Link to="/suppliers" className={buttonVariants({ variant: 'secondary' })}>{t('title')}</Link>} />;

  return (
    <>
      <PageHeader
        breadcrumb={<Link to="/suppliers" className="inline-flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3" /> {t('title')}</Link>}
        title={s.name}
        description={<span className="flex flex-wrap gap-3 text-sm">{s.pib && <span className="font-mono">PIB {s.pib}</span>}{s.registrationNumber && <span className="font-mono">MB {s.registrationNumber}</span>}{!s.isActive && <Badge tone="warning">{t('inactive')}</Badge>}</span>}
        actions={
          <>
            {canReceive && <Link to={`/purchases/new?supplierId=${s.id}`} className={buttonVariants({ variant: 'secondary' })}><Truck /> {t('actions.newReceipt')}</Link>}
            {canManage && <Button variant="secondary" onClick={() => setDeleting(true)}><Trash2 /> {t('common:actions.delete')}</Button>}
            {canManage && <Button onClick={() => setEditing(true)}><Pencil /> {t('common:actions.edit')}</Button>}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title={t('detail.contact')} />
          <CardBody className="space-y-3 text-sm">
            <p className="flex gap-2"><Phone className="size-4 text-ink-3" /> {s.phone ?? '—'} {s.contactPerson && <span className="text-ink-3">· {s.contactPerson}</span>}</p>
            <p className="flex gap-2"><Mail className="size-4 text-ink-3" /> {s.email ? <a className="hover:text-brand-600" href={`mailto:${s.email}`}>{s.email}</a> : '—'}</p>
            <p className="flex gap-2"><MapPin className="size-4 text-ink-3" /> {[s.address, s.city].filter(Boolean).join(', ') || '—'}</p>
            <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
              <div><p className="text-xs text-ink-3">{t('fields.bankAccount')}</p><p className="font-mono text-xs">{s.bankAccount ?? '—'}</p></div>
              <div><p className="text-xs text-ink-3">{t('fields.paymentTermsDays')}</p><p>{s.paymentTermsDays ?? '—'}</p></div>
            </div>
            {s.notes && <p className="whitespace-pre-line rounded-lg bg-canvas px-3 py-2 text-ink-2">{s.notes}</p>}
          </CardBody>
        </Card>
        <div className="grid grid-cols-2 gap-4 self-start xl:col-span-2">
          <Card className="p-4"><p className="text-xs text-ink-2">{t('detail.receipts')}</p><p className="mt-1 text-lg font-semibold">{f.number(s.stats.receipts)}</p></Card>
          {canSeeCost && <Card className="p-4"><p className="text-xs text-ink-2">{t('table.purchaseTotal')}</p><p className="mt-1 text-lg font-semibold">{f.money(s.stats.purchaseTotal)}</p></Card>}
        </div>
      </div>
      <Card className="mt-4">
        <Tabs className="px-3" value={tab} onChange={setTab} items={[{ value: 'receipts', label: t('detail.tabs.receipts'), count: s.receipts.length }, { value: 'products', label: t('detail.tabs.products'), count: s.products.length }]} />
        {tab === 'receipts' &&
          (s.receipts.length ? (
            <Table>
              <thead><tr><Th>{t('table.number')}</Th><Th>{t('table.date')}</Th><Th>{t('table.invoice')}</Th><Th>{t('table.warehouse')}</Th><Th>{t('table.status')}</Th>{canSeeCost && <Th className="text-right">{t('table.total')}</Th>}</tr></thead>
              <tbody>
                {s.receipts.map((r) => (
                  <Tr key={r.id} className="cursor-pointer" onClick={() => navigate(`/purchases/${r.id}`)}>
                    <Td className="font-mono text-xs">{r.number}</Td>
                    <Td>{f.date(r.receivedAt)}</Td>
                    <Td>{r.supplierInvoiceNumber ?? '—'}</Td>
                    <Td>{r.warehouse.name}</Td>
                    <Td><ReceiptStatusBadge status={r.status} /></Td>
                    {canSeeCost && <Td className="tabular text-right">{f.money(r.total)}</Td>}
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : <EmptyState title={t('detail.noReceipts')} />)}
        {tab === 'products' &&
          (s.products.length ? (
            <Table>
              <thead><tr><Th>{t('table.product')}</Th><Th>SKU</Th>{canSeeCost && <Th className="text-right">{t('table.lastPrice')}</Th>}<Th>{t('table.updated')}</Th></tr></thead>
              <tbody>
                {s.products.map((p) => (
                  <tr key={p.id}>
                    <Td><Link to={`/products/${p.product.id}`} className="hover:text-brand-600">{p.product.name}</Link></Td>
                    <Td className="font-mono text-xs">{p.product.sku}</Td>
                    {canSeeCost && <Td className="tabular text-right">{f.money(p.price)}</Td>}
                    <Td className="text-ink-2">{f.date(p.updatedAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : <EmptyState title={t('detail.noProducts')} description={t('detail.noProductsText')} />)}
      </Card>
      <SupplierFormDialog open={editing} onOpenChange={setEditing} supplier={s} />
      <ConfirmDialog open={deleting} onOpenChange={setDeleting} title={t('messages.deleteTitle')} message={t('messages.deleteText', { name: s.name })} confirmLabel={t('common:actions.delete')} onConfirm={() => remove.mutate()} loading={remove.isPending} />
    </>
  );
}
