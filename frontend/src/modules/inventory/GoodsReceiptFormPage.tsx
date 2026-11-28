import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Save, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { EmptyState, PageHeader, PageLoader, Table, Td, Th } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useFormat } from '@/hooks/useFormat';
import { apiErrorMessage } from '@/i18n';
import { api, ApiError, type Paginated } from '@/services/api';
import type { ProductListItem } from '@/services/catalog';
import type { GoodsReceipt, Supplier, Warehouse } from '@/services/inventory';
import { parseDecimal } from '@/services/validation';
import { ProductPicker } from './shared';

interface Line {
  key: string;
  product: { id: string; name: string; sku: string; model: string | null; trackSerial: boolean };
  quantity: string;
  unitCost: string;
  discountPercent: string;
  serials: string;
}

const serialList = (s: string) => s.split(/[\n,;\t]+/).map((x) => x.trim()).filter(Boolean);

/** Client-side estimate for display only; the server calculates the binding totals. */
export function lineNet(l: Pick<Line, 'quantity' | 'unitCost' | 'discountPercent'>) {
  const q = Number(l.quantity) || 0;
  const c = parseDecimal(l.unitCost) ?? 0;
  const d = parseDecimal(l.discountPercent) ?? 0;
  return Number.isFinite(c) && Number.isFinite(d) ? Math.round(q * c * (100 - d)) / 100 : 0;
}

export function GoodsReceiptFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();

  const existing = useQuery({ queryKey: ['goods-receipt', id], queryFn: () => api.get<GoodsReceipt>(`/goods-receipts/${id}`), enabled: isEdit });
  const suppliers = useQuery({ queryKey: ['suppliers', 'all'], queryFn: () => api.get<Paginated<Supplier>>('/suppliers', { pageSize: 100 }) });
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Warehouse[]>('/warehouses') });

  const [supplierId, setSupplierId] = useState(params.get('supplierId') ?? '');
  const [warehouseId, setWarehouseId] = useState('');
  const [invoice, setInvoice] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [confirmPost, setConfirmPost] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!warehouseId && warehouses.data) setWarehouseId(warehouses.data.find((w) => w.isDefault && w.isActive)?.id ?? warehouses.data[0]?.id ?? '');
  }, [warehouses.data, warehouseId]);

  useEffect(() => {
    const r = existing.data;
    if (!r) return;
    setSupplierId(r.supplier.id);
    setWarehouseId(r.warehouse.id);
    setInvoice(r.supplierInvoiceNumber ?? '');
    setInvoiceDate(r.supplierInvoiceDate?.slice(0, 10) ?? '');
    setNotes(r.notes ?? '');
    setLines(r.items.map((i) => ({ key: i.id, product: i.product, quantity: String(i.quantity), unitCost: String(Number(i.unitCost)), discountPercent: String(Number(i.discountPercent)), serials: i.pendingSerials.join('\n') })));
  }, [existing.data]);

  const addProduct = (p: ProductListItem) => {
    setLines((ls) => {
      const found = ls.find((l) => l.product.id === p.id);
      if (found) return ls.map((l) => (l === found ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l));
      return [...ls, { key: crypto.randomUUID(), product: p, quantity: '1', unitCost: p.purchasePrice ? String(Number(p.purchasePrice)) : '', discountPercent: '0', serials: '' }];
    });
  };
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const lineErrors = (l: Line) => {
    const e: string[] = [];
    if (!/^\d+$/.test(l.quantity) || Number(l.quantity) < 1) e.push(t('form.errors.quantity'));
    const c = parseDecimal(l.unitCost);
    if (c === null || Number.isNaN(c) || c < 0) e.push(t('form.errors.cost'));
    const d = parseDecimal(l.discountPercent);
    if (d === null || Number.isNaN(d) || d < 0 || d > 100) e.push(t('form.errors.discount'));
    const s = serialList(l.serials);
    if (new Set(s.map((x) => x.toUpperCase())).size !== s.length) e.push(t('form.errors.serialDuplicate'));
    if (s.length > Number(l.quantity)) e.push(t('form.errors.serialTooMany'));
    return e;
  };
  const headerValid = !!supplierId && !!warehouseId && lines.length > 0;
  const linesValid = lines.every((l) => lineErrors(l).length === 0);
  const serialsComplete = lines.every((l) => !l.product.trackSerial || serialList(l.serials).length === Number(l.quantity));
  const total = lines.reduce((a, l) => a + lineNet(l), 0);

  const payload = () => ({
    supplierId,
    warehouseId,
    supplierInvoiceNumber: invoice.trim() || null,
    supplierInvoiceDate: invoiceDate || null,
    notes: notes.trim() || null,
    items: lines.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity), unitCost: parseDecimal(l.unitCost), discountPercent: parseDecimal(l.discountPercent) ?? 0, serialNumbers: serialList(l.serials) })),
  });

  const save = useMutation({
    meta: { silent: true },
    mutationFn: async (post: boolean) => {
      const saved = isEdit ? await api.patch<{ id: string }>(`/goods-receipts/${id}`, payload()) : await api.post<{ id: string }>('/goods-receipts', payload());
      if (post) {
        try {
          await api.post(`/goods-receipts/${saved.id}/post`);
        } catch (e) {
          // The draft is saved - continue editing it instead of creating a duplicate.
          throw Object.assign(e as object, { savedId: saved.id });
        }
      }
      return { id: saved.id, post };
    },
    onSuccess: ({ id: rid, post }) => {
      for (const k of ['goods-receipts', 'goods-receipt', 'products', 'product', 'inventory', 'dashboard', 'serials', 'suppliers', 'supplier']) void qc.invalidateQueries({ queryKey: [k] });
      toast.success(post ? t('messages.posted') : t('messages.draftSaved'));
      navigate(`/purchases/${rid}`);
    },
    onError: (e) => {
      setConfirmPost(false);
      const savedId = (e as { savedId?: string }).savedId;
      if (savedId && !isEdit) navigate(`/purchases/${savedId}/edit`, { replace: true });
      void qc.invalidateQueries({ queryKey: ['goods-receipts'] });
      const detail = e instanceof ApiError && Array.isArray(e.errors) ? ` ${e.errors.map((x) => (typeof x === 'string' ? x : (x as { sku?: string }).sku)).join(', ')}` : '';
      toast.error(apiErrorMessage(e instanceof ApiError ? e.message : 'errors.network') + detail);
    },
  });

  if (isEdit && existing.isLoading) return <PageLoader />;
  if (isEdit && existing.data && existing.data.status !== 'DRAFT') return <EmptyState title={t('messages.notEditable')} action={<Link className={buttonVariants({ variant: 'secondary' })} to={`/purchases/${id}`}>{t('common:actions.close')}</Link>} />;

  const submit = (post: boolean) => {
    setSubmitted(true);
    if (!headerValid || !linesValid) return toast.error(t('form.errors.fix'));
    if (post) {
      if (!serialsComplete) return toast.error(t('form.errors.serialsIncomplete'));
      return setConfirmPost(true);
    }
    save.mutate(false);
  };

  return (
    <>
      <PageHeader
        breadcrumb={<Link to="/purchases" className="inline-flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3" /> {t('receipts.title')}</Link>}
        title={isEdit ? t('form.editTitle', { number: existing.data?.number }) : t('form.newTitle')}
        description={t('form.subtitle')}
        actions={
          <>
            <Button variant="secondary" onClick={() => submit(false)} loading={save.isPending && !confirmPost}><Save /> {t('form.saveDraft')}</Button>
            <Button variant="success" onClick={() => submit(true)}><CheckCircle2 /> {t('form.post')}</Button>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <CardHeader title={t('form.items')} description={t('form.itemsHint')} />
          <CardBody className="space-y-4">
            <ProductPicker onPick={addProduct} autoFocus />
            {lines.length === 0 ? (
              <EmptyState title={t('form.noItems')} description={t('form.noItemsText')} />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{t('form.product')}</Th>
                    <Th className="w-24">{t('form.quantity')}</Th>
                    <Th className="w-36">{t('form.unitCost')}</Th>
                    <Th className="w-24">{t('form.discount')}</Th>
                    <Th className="w-32 text-right">{t('form.net')}</Th>
                    <Th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const errs = submitted ? lineErrors(l) : [];
                    const serials = serialList(l.serials);
                    const need = Number(l.quantity) || 0;
                    const detailRow = l.product.trackSerial || errs.length > 0;
                    return (
                      <Fragment key={l.key}>
                        <tr className="align-top">
                          <Td className={cn('min-w-[220px]', detailRow && 'border-b-0')}>
                            <div className="font-medium">{l.product.name}</div>
                            <div className="text-xs text-ink-3">{l.product.sku}{l.product.model ? ` · ${l.product.model}` : ''}</div>
                          </Td>
                          <Td className={cn(detailRow && 'border-b-0')}><Input aria-label={t('form.quantity')} inputMode="numeric" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} /></Td>
                          <Td className={cn(detailRow && 'border-b-0')}><Input aria-label={t('form.unitCost')} inputMode="decimal" value={l.unitCost} onChange={(e) => update(l.key, { unitCost: e.target.value })} /></Td>
                          <Td className={cn(detailRow && 'border-b-0')}><Input aria-label={t('form.discount')} inputMode="decimal" value={l.discountPercent} onChange={(e) => update(l.key, { discountPercent: e.target.value })} /></Td>
                          <Td className={cn('tabular pt-5 text-right font-medium', detailRow && 'border-b-0')}>{f.money(lineNet(l))}</Td>
                          <Td className={cn(detailRow && 'border-b-0')}><Button variant="ghost" size="icon" aria-label={t('common:actions.delete')} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button></Td>
                        </tr>
                        {detailRow && (
                          <tr>
                            <Td colSpan={6} className="pt-0">
                              {l.product.trackSerial && (
                                <>
                                  <label className="mb-1 flex items-center gap-3 text-xs font-medium text-ink-2" htmlFor={`sn-${l.key}`}>
                                    {t('form.serials')}
                                    <span className={cn('tabular rounded-full px-2 py-0.5', serials.length === need ? 'bg-success-50 text-success-700' : 'bg-warning-50 text-warning-700')}>{serials.length} / {need}</span>
                                  </label>
                                  <Textarea id={`sn-${l.key}`} rows={Math.min(6, Math.max(2, need))} className="font-mono text-xs" placeholder={t('form.serialsPlaceholder')} value={l.serials} onChange={(e) => update(l.key, { serials: e.target.value })} />
                                </>
                              )}
                              {errs.length > 0 && <p className="mt-1 text-xs text-danger-600">{errs.join(' · ')}</p>}
                            </Td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('form.document')} />
            <CardBody className="space-y-4">
              <Field label={t('receipts.supplier')} htmlFor="gr-sup" required error={submitted && !supplierId ? t('common:validation.required') : undefined}>
                <Select id="gr-sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">—</option>
                  {suppliers.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              {suppliers.data && suppliers.data.items.length === 0 && <p className="text-xs text-warning-700">{t('form.noSuppliers')} <Link to="/suppliers" className="underline">{t('form.addSupplier')}</Link></p>}
              <Field label={t('receipts.warehouse')} htmlFor="gr-wh" required>
                <Select id="gr-wh" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                  {warehouses.data?.filter((w) => w.isActive).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
              <Field label={t('receipts.invoice')} htmlFor="gr-inv"><Input id="gr-inv" value={invoice} onChange={(e) => setInvoice(e.target.value)} /></Field>
              <Field label={t('form.invoiceDate')} htmlFor="gr-invd"><Input id="gr-invd" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} /></Field>
              <Field label={t('form.notes')} htmlFor="gr-notes"><Textarea id="gr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </CardBody>
          </Card>
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink-2">{t('form.totalNet')}</span>
              <span className="text-xl font-semibold">{f.money(total)}</span>
            </div>
            <p className="mt-2 text-xs text-ink-3">{t('form.totalHint')}</p>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={confirmPost}
        onOpenChange={setConfirmPost}
        tone="primary"
        title={t('form.postTitle')}
        message={t('form.postText', { count: lines.reduce((a, l) => a + (Number(l.quantity) || 0), 0) })}
        confirmLabel={t('form.post')}
        onConfirm={() => save.mutate(true)}
        loading={save.isPending}
      />
    </>
  );
}
