import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Printer, Star, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, PageLoader, Table, Tabs, Td, Th } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useAuth, useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api } from '@/services/api';
import { attributeLabel, categoryName, type ProductAttributeValue, type ProductDetail } from '@/services/catalog';
import { barcodeSvg, printLabel } from './ProductLabel';
import { ProductStatusBadge, StockBadge, useOptionLabel } from './shared';

type Tab = 'specs' | 'stock' | 'prices' | 'movements' | 'purchases' | 'serials';

function useAttributeText() {
  const { t, i18n } = useTranslation('products');
  const optionLabel = useOptionLabel();
  const f = useFormat();
  return (a: ProductAttributeValue) => {
    const d = a.definition;
    let v: string;
    if (a.valueBoolean !== null) v = a.valueBoolean ? t('common:yes') : t('common:no');
    else if (a.valueNumber !== null) v = `${f.number(a.valueNumber)}${d.unit ? ` ${d.unit}` : ''}`;
    else v = d.dataType === 'SELECT' ? optionLabel(a.valueText ?? '') : (a.valueText ?? '');
    return { label: attributeLabel(d, i18n.language), value: v };
  };
}

export function ProductDetailPage() {
  const { id } = useParams() as { id: string };
  const { t, i18n } = useTranslation('products');
  const f = useFormat();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const company = useAuth((s) => s.user?.company.name) ?? 'Electronic Shop Padina';
  const canUpdate = useCan('products.update');
  const canDelete = useCan('products.delete');
  const canSeeCost = useCan('products.view_cost');
  const attrText = useAttributeText();
  const [tab, setTab] = useState<Tab>('specs');
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);
  const [copies, setCopies] = useState('1');
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: p, isLoading, isError } = useQuery({ queryKey: ['product', id], queryFn: () => api.get<ProductDetail>(`/products/${id}`) });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['product', id] });
    void qc.invalidateQueries({ queryKey: ['products'] });
  };

  const upload = useMutation({
    mutationFn: (file: File) => api.upload(`/products/${id}/images`, file),
    onSuccess: () => {
      refresh();
      toast.success(t('images.uploaded'));
    },
  });
  const setPrimary = useMutation({ mutationFn: (imageId: string) => api.patch(`/products/${id}/images/${imageId}`, { isPrimary: true }), onSuccess: refresh });
  const removeImage = useMutation({
    mutationFn: (imageId: string) => api.delete(`/products/${id}/images/${imageId}`),
    onSuccess: () => {
      setActiveImage(null);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/products/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast.success(t('messages.deleted'));
      navigate('/products');
    },
    onSettled: () => setConfirmDelete(false),
  });

  if (isLoading) return <PageLoader />;
  if (isError || !p) return <EmptyState title={t('messages.notFound')} action={<Link className={buttonVariants({ variant: 'secondary' })} to="/products">{t('title')}</Link>} />;

  const image = p.images.find((i) => i.id === activeImage) ?? p.images[0];
  const specs = [...p.attributes].sort((a, b) => a.definition.sortOrder - b.definition.sortOrder).map(attrText);
  const serialTotal = Object.values(p.serialCounts).reduce((a, b) => a + b, 0);

  const doPrint = () => {
    const ok = printLabel(
      {
        name: p.name,
        brand: p.brand?.name,
        model: p.model,
        sku: p.sku,
        ean: p.ean,
        price: f.money(p.discountPrice ?? p.retailPrice),
        oldPrice: p.discountPrice ? f.money(p.retailPrice) : null,
        specs: specs.map((s) => `${s.label}: ${s.value}`),
        company,
      },
      Number(copies) || 1,
    );
    if (!ok) toast.error(t('label.popupBlocked'));
    setLabelOpen(false);
  };

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'specs', label: t('detail.tabs.specs'), count: specs.length },
    { value: 'stock', label: t('detail.tabs.stock') },
    { value: 'prices', label: t('detail.tabs.prices') },
    { value: 'movements', label: t('detail.tabs.movements'), count: p.stockMovements.length },
    ...(canSeeCost ? [{ value: 'purchases' as const, label: t('detail.tabs.purchases'), count: p.purchaseHistory.length }] : []),
    { value: 'serials', label: t('detail.tabs.serials'), count: serialTotal },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link to="/products" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="size-3" /> {t('title')}
          </Link>
        }
        title={p.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ProductStatusBadge status={p.status} />
            <span>{[p.brand?.name, p.model].filter(Boolean).join(' · ') || '—'}</span>
            <span className="text-ink-3">·</span>
            <span>{categoryName(p.category, i18n.language)}</span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setLabelOpen(true)}>
              <Printer /> {t('label.print')}
            </Button>
            {canDelete && (
              <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> {t('common:actions.delete')}
              </Button>
            )}
            {canUpdate && (
              <Link to={`/products/${id}/edit`} className={buttonVariants()}>
                <Pencil /> {t('common:actions.edit')}
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardBody>
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-line bg-white">
              {image ? <img src={image.url} alt={image.alt ?? p.name} className="h-full w-full object-contain" /> : <span className="text-sm text-ink-3">{t('images.none')}</span>}
            </div>
            {(p.images.length > 0 || canUpdate) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {p.images.map((img) => (
                  <div key={img.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => setActiveImage(img.id)}
                      className={cn('size-16 overflow-hidden rounded-md border bg-white', image?.id === img.id ? 'border-brand-600 ring-2 ring-brand-500/20' : 'border-line')}
                      aria-label={img.fileName}
                    >
                      <img src={img.url} alt="" className="h-full w-full object-contain" />
                    </button>
                    {img.isPrimary && <Star className="absolute -right-1 -top-1 size-4 fill-warning-600 text-warning-600" aria-label={t('images.primary')} />}
                  </div>
                ))}
                {canUpdate && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex size-16 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line text-[10px] text-ink-3 hover:border-brand-500 hover:text-brand-600"
                      disabled={upload.isPending}
                    >
                      <Upload className="size-4" />
                      {t('images.add')}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        for (const file of Array.from(e.target.files ?? [])) upload.mutate(file);
                        e.target.value = '';
                      }}
                    />
                  </>
                )}
              </div>
            )}
            {canUpdate && image && (
              <div className="mt-3 flex gap-2">
                {!image.isPrimary && (
                  <Button variant="secondary" size="sm" onClick={() => setPrimary.mutate(image.id)} loading={setPrimary.isPending}>
                    <Star /> {t('images.setPrimary')}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => removeImage.mutate(image.id)} loading={removeImage.isPending}>
                  <Trash2 /> {t('images.remove')}
                </Button>
              </div>
            )}
            <p className="mt-2 text-xs text-ink-3">{t('images.hint')}</p>
          </CardBody>
        </Card>

        <div className="space-y-4 xl:col-span-2">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-ink-2">{t('fields.retailPrice')}</p>
              <p className={cn('mt-1 text-lg font-semibold', p.discountPrice && 'text-ink-3 line-through text-sm')}>{f.money(p.retailPrice)}</p>
              {p.discountPrice && <p className="text-lg font-semibold text-danger-700">{f.money(p.discountPrice)}</p>}
            </Card>
            {canSeeCost && (
              <Card className="p-4">
                <p className="text-xs text-ink-2">{t('fields.purchasePrice')}</p>
                <p className="mt-1 text-lg font-semibold">{f.money(p.purchasePrice)}</p>
              </Card>
            )}
            <Card className="p-4">
              <p className="text-xs text-ink-2">{t('fields.available')}</p>
              <p className="mt-1 text-lg font-semibold">{f.number(p.available)}</p>
              <div className="mt-1">
                <StockBadge available={p.available} minStock={p.minStock} />
              </div>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-ink-2">{t('detail.sold')}</p>
              <p className="mt-1 text-lg font-semibold">{f.number(p.soldQuantity)}</p>
              <p className="text-xs text-ink-3">{f.money(p.soldValue)}</p>
            </Card>
          </div>

          <Card>
            <CardHeader title={t('detail.identification')} />
            <CardBody className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-3">
              {[
                [t('fields.sku'), <span className="font-mono">{p.sku}</span>],
                [t('fields.ean'), p.ean ? <span className="font-mono">{p.ean}</span> : '—'],
                [t('fields.internalCode'), p.internalCode ?? '—'],
                [t('fields.taxCategory'), `${p.taxCategory.label} · ${Number(p.taxCategory.rate)}%`],
                [t('fields.unit'), p.unit],
                [t('fields.minStock'), f.number(p.minStock)],
                [t('fields.warrantyMonths'), p.warrantyMonths !== null ? t('detail.months', { count: p.warrantyMonths }) : t('detail.warrantyNotSet')],
                [t('fields.trackSerial'), p.trackSerial ? t('common:yes') : t('common:no')],
                [t('detail.activeWarranties'), f.number(p.activeWarranties)],
                [t('fields.dimensions'), p.widthMm || p.heightMm || p.depthMm ? `${p.widthMm ?? '—'} × ${p.heightMm ?? '—'} × ${p.depthMm ?? '—'} mm` : '—'],
                [t('fields.weightKg'), p.weightKg ? `${f.number(p.weightKg)} kg` : '—'],
                [t('fields.color'), p.color ?? '—'],
              ].map(([k, v], i) => (
                <div key={i}>
                  <dt className="text-xs text-ink-3">{k}</dt>
                  <dd className="mt-0.5 text-ink">{v}</dd>
                </div>
              ))}
              {p.description && (
                <div className="col-span-full">
                  <dt className="text-xs text-ink-3">{t('fields.description')}</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-ink">{p.description}</dd>
                </div>
              )}
              {p.brand?.serviceContact && (
                <div className="col-span-full">
                  <dt className="text-xs text-ink-3">{t('brands.serviceContact')}</dt>
                  <dd className="mt-0.5 text-ink">
                    {p.brand.serviceContact} {p.brand.servicePhone && `· ${p.brand.servicePhone}`} {p.brand.serviceEmail && `· ${p.brand.serviceEmail}`}
                  </dd>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <Tabs className="px-3" value={tab} onChange={setTab} items={tabs} />
        {tab === 'specs' &&
          (specs.length ? (
            <dl className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-y-0">
              {specs.map((s, i) => (
                <div key={i} className="flex justify-between gap-4 border-line px-5 py-3 text-sm md:border-b">
                  <dt className="text-ink-2">{s.label}</dt>
                  <dd className="text-right font-medium text-ink">{s.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <EmptyState title={t('detail.noSpecs')} />
          ))}
        {tab === 'stock' &&
          (p.stocks.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('detail.warehouse')}</Th>
                  <Th className="text-right">{t('fields.quantity')}</Th>
                  <Th className="text-right">{t('fields.reserved')}</Th>
                  <Th className="text-right">{t('fields.available')}</Th>
                  {canSeeCost && <Th className="text-right">{t('detail.averageCost')}</Th>}
                </tr>
              </thead>
              <tbody>
                {p.stocks.map((s) => (
                  <tr key={s.id}>
                    <Td>{s.warehouse.name}</Td>
                    <Td className="tabular text-right">{s.quantity}</Td>
                    <Td className="tabular text-right">{s.reserved}</Td>
                    <Td className="tabular text-right font-medium">{s.quantity - s.reserved}</Td>
                    {canSeeCost && <Td className="tabular text-right">{f.money(s.averageCost)}</Td>}
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title={t('detail.noStock')} description={t('detail.noStockText')} />
          ))}
        {tab === 'prices' &&
          (p.prices.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('detail.priceType')}</Th>
                  <Th className="text-right">{t('detail.amount')}</Th>
                  <Th>{t('detail.validFrom')}</Th>
                  <Th>{t('detail.validTo')}</Th>
                  <Th>{t('detail.reason')}</Th>
                  <Th>{t('detail.changedBy')}</Th>
                </tr>
              </thead>
              <tbody>
                {p.prices.map((pr) => (
                  <tr key={pr.id}>
                    <Td><Badge tone={pr.priceType === 'RETAIL' ? 'brand' : pr.priceType === 'DISCOUNT' ? 'danger' : 'neutral'}>{t(`priceType.${pr.priceType}`)}</Badge></Td>
                    <Td className="tabular text-right">{pr.amount === null ? t('detail.removed') : f.money(pr.amount)}</Td>
                    <Td>{f.dateTime(pr.validFrom)}</Td>
                    <Td>{pr.validTo ? f.dateTime(pr.validTo) : <Badge tone="success">{t('detail.current')}</Badge>}</Td>
                    <Td className="text-ink-2">{pr.reason === 'initial' ? t('detail.initialPrice') : (pr.reason ?? '—')}</Td>
                    <Td className="text-ink-2">{pr.changedBy ? `${pr.changedBy.firstName} ${pr.changedBy.lastName}` : '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title={t('detail.noPrices')} />
          ))}
        {tab === 'movements' &&
          (p.stockMovements.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('detail.date')}</Th>
                  <Th>{t('detail.movementType')}</Th>
                  <Th>{t('detail.document')}</Th>
                  <Th>{t('detail.warehouse')}</Th>
                  <Th className="text-right">{t('fields.quantity')}</Th>
                  <Th className="text-right">{t('detail.balance')}</Th>
                  <Th>{t('detail.user')}</Th>
                </tr>
              </thead>
              <tbody>
                {p.stockMovements.map((m) => (
                  <tr key={m.id}>
                    <Td>{f.dateTime(m.createdAt)}</Td>
                    <Td>{t(`common:movementType.${m.type}`)}</Td>
                    <Td className="font-mono text-xs">{m.documentNumber ?? m.documentType}</Td>
                    <Td>{m.warehouse.name}</Td>
                    <Td className={cn('tabular text-right font-medium', m.quantity > 0 ? 'text-success-700' : 'text-danger-700')}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</Td>
                    <Td className="tabular text-right">{m.balanceAfter}</Td>
                    <Td className="text-ink-2">{m.user ? `${m.user.firstName} ${m.user.lastName}` : '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title={t('detail.noMovements')} description={t('detail.noMovementsText')} />
          ))}
        {tab === 'purchases' &&
          (p.purchaseHistory.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>{t('detail.date')}</Th>
                  <Th>{t('detail.document')}</Th>
                  <Th>{t('detail.supplier')}</Th>
                  <Th className="text-right">{t('fields.quantity')}</Th>
                  <Th className="text-right">{t('detail.unitCost')}</Th>
                </tr>
              </thead>
              <tbody>
                {p.purchaseHistory.map((r) => (
                  <tr key={r.id}>
                    <Td>{f.date(r.goodsReceipt.receivedAt)}</Td>
                    <Td className="font-mono text-xs">{r.goodsReceipt.number}</Td>
                    <Td>{r.goodsReceipt.supplier.name}</Td>
                    <Td className="tabular text-right">{r.quantity}</Td>
                    <Td className="tabular text-right">{f.money(r.unitCost)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState title={t('detail.noPurchases')} />
          ))}
        {tab === 'serials' &&
          (serialTotal ? (
            <div className="flex flex-wrap gap-3 p-5">
              {Object.entries(p.serialCounts).map(([status, count]) => (
                <div key={status} className="rounded-lg border border-line px-4 py-3">
                  <p className="text-xs text-ink-2">{t(`common:serialStatus.${status}`)}</p>
                  <p className="text-lg font-semibold">{count}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title={t('detail.noSerials')} description={t('detail.noSerialsText')} />
          ))}
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('messages.deleteTitle')}
        message={t('messages.deleteText', { name: p.name })}
        confirmLabel={t('common:actions.delete')}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
      />

      <Dialog
        open={labelOpen}
        onOpenChange={setLabelOpen}
        title={t('label.title')}
        description={t('label.description')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLabelOpen(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button onClick={doPrint}>
              <Printer /> {t('label.print')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-full max-w-[300px] rounded-lg border border-line p-3">
            <p className="text-sm font-semibold">{p.name}</p>
            <p className="text-xs text-ink-3">{p.model}</p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <div className="w-36 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: barcodeSvg(p.ean || p.sku) }} />
              <p className="text-lg font-bold">{f.money(p.discountPrice ?? p.retailPrice)}</p>
            </div>
          </div>
          <Field label={t('label.copies')} htmlFor="copies" className="w-32">
            <Input id="copies" type="number" min={1} max={50} value={copies} onChange={(e) => setCopies(e.target.value)} />
          </Field>
        </div>
      </Dialog>
    </>
  );
}
