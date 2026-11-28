import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Pencil, Printer, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, PageHeader, PageLoader, Table, Td, Th } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api } from '@/services/api';
import type { GoodsReceipt } from '@/services/inventory';
import { ReceiptStatusBadge, SerialStatusBadge } from './shared';

export function GoodsReceiptDetailPage() {
  const { id } = useParams() as { id: string };
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const qc = useQueryClient();
  const canReceive = useCan('inventory.receive');
  const canSeeCost = useCan('products.view_cost');
  const [confirm, setConfirm] = useState<'post' | 'cancel' | null>(null);
  const { data: r, isLoading, isError } = useQuery({ queryKey: ['goods-receipt', id], queryFn: () => api.get<GoodsReceipt>(`/goods-receipts/${id}`) });

  const action = useMutation({
    mutationFn: (a: 'post' | 'cancel') => api.post(`/goods-receipts/${id}/${a}`),
    onSuccess: (_d, a) => {
      for (const k of ['goods-receipts', 'goods-receipt', 'products', 'product', 'inventory', 'dashboard', 'serials']) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(a === 'post' ? t('messages.posted') : t('messages.cancelled'));
    },
    onSettled: () => setConfirm(null),
  });

  if (isLoading) return <PageLoader />;
  if (isError || !r) return <EmptyState title={t('messages.notFound')} action={<Link to="/purchases" className={buttonVariants({ variant: 'secondary' })}>{t('receipts.title')}</Link>} />;
  const units = r.items.reduce((a, i) => a + i.quantity, 0);

  return (
    <>
      <PageHeader
        breadcrumb={<Link to="/purchases" className="no-print inline-flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3" /> {t('receipts.title')}</Link>}
        title={<span className="flex items-center gap-3">{t('detail.title', { number: r.number })} <ReceiptStatusBadge status={r.status} /></span>}
        description={`${r.supplier.name} · ${r.warehouse.name}`}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => window.print()}><Printer /> {t('detail.print')}</Button>
            {canReceive && r.status === 'DRAFT' && (
              <>
                <Button variant="secondary" onClick={() => setConfirm('cancel')}><XCircle /> {t('detail.cancel')}</Button>
                <Link to={`/purchases/${r.id}/edit`} className={buttonVariants({ variant: 'secondary' })}><Pencil /> {t('common:actions.edit')}</Link>
                <Button variant="success" onClick={() => setConfirm('post')}><CheckCircle2 /> {t('form.post')}</Button>
              </>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          [t('receipts.date'), f.dateTime(r.status === 'POSTED' ? r.receivedAt : r.createdAt)],
          [t('receipts.invoice'), `${r.supplierInvoiceNumber ?? '—'}${r.supplierInvoiceDate ? ` · ${f.date(r.supplierInvoiceDate)}` : ''}`],
          [t('detail.units'), f.number(units)],
          ...(canSeeCost ? [[t('form.totalNet'), f.money(r.total)]] : []),
        ].map(([k, v]) => (
          <Card key={k} className="p-4"><p className="text-xs text-ink-2">{k}</p><p className="mt-1 font-semibold">{v}</p></Card>
        ))}
      </div>
      {r.status === 'DRAFT' && <div className="mt-4 rounded-lg border border-warning-600/20 bg-warning-50 px-4 py-3 text-sm text-warning-700">{t('detail.draftNote')}</div>}
      <Card className="mt-4">
        <CardHeader title={t('form.items')} />
        <Table>
          <thead>
            <tr>
              <Th>{t('form.product')}</Th>
              <Th className="text-right">{t('form.quantity')}</Th>
              {canSeeCost && <Th className="text-right">{t('form.unitCost')}</Th>}
              {canSeeCost && <Th className="text-right">{t('form.discount')}</Th>}
              {canSeeCost && <Th className="text-right">{t('form.net')}</Th>}
              <Th>{t('form.serials')}</Th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((i) => (
              <tr key={i.id} className="align-top">
                <Td><Link to={`/products/${i.product.id}`} className="font-medium hover:text-brand-600">{i.product.name}</Link><div className="text-xs text-ink-3">{i.product.sku}</div></Td>
                <Td className="tabular text-right">{i.quantity} {i.product.unit}</Td>
                {canSeeCost && <Td className="tabular text-right">{f.money(i.unitCost)}</Td>}
                {canSeeCost && <Td className="tabular text-right">{Number(i.discountPercent)}%</Td>}
                {canSeeCost && <Td className="tabular text-right font-medium">{f.money(i.lineTotal)}</Td>}
                <Td>
                  {i.serialNumbers.length > 0 ? (
                    <div className="flex flex-wrap gap-1">{i.serialNumbers.map((s) => <span key={s.id} className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5 font-mono text-xs">{s.serialNumber} <SerialStatusBadge status={s.status} /></span>)}</div>
                  ) : i.pendingSerials.length > 0 ? (
                    <div className="flex flex-wrap gap-1">{i.pendingSerials.map((s) => <span key={s} className="rounded border border-dashed border-line px-1.5 py-0.5 font-mono text-xs text-ink-2">{s}</span>)}</div>
                  ) : (
                    <span className="text-ink-3">{i.product.trackSerial ? t('detail.serialsMissing') : '—'}</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {r.notes && <CardBody className="border-t border-line text-sm text-ink-2">{r.notes}</CardBody>}
      </Card>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        tone={confirm === 'post' ? 'primary' : 'danger'}
        title={confirm === 'post' ? t('form.postTitle') : t('detail.cancelTitle')}
        message={confirm === 'post' ? t('form.postText', { count: units }) : t('detail.cancelText')}
        confirmLabel={confirm === 'post' ? t('form.post') : t('detail.cancel')}
        onConfirm={() => confirm && action.mutate(confirm)}
        loading={action.isPending}
      />
    </>
  );
}
