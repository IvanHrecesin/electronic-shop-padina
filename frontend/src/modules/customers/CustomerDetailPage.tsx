import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Building2, Mail, MapPin, Pencil, Phone, Trash2, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Badge, EmptyState, PageHeader, PageLoader, Table, Tabs, Td, Th } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api } from '@/services/api';
import { customerName, type CustomerDetail } from '@/services/customers';
import { CustomerFormDialog } from './CustomerFormDialog';

type Tab = 'sales' | 'products' | 'warranties' | 'deliveries' | 'service' | 'refunds';

export function CustomerDetailPage() {
  const { id } = useParams() as { id: string };
  const { t } = useTranslation('customers');
  const f = useFormat();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canManage = useCan('customers.manage');
  const [tab, setTab] = useState<Tab>('sales');
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: c, isLoading, isError } = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<CustomerDetail>(`/customers/${id}`) });
  const remove = useMutation({
    mutationFn: () => api.delete(`/customers/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] });
      toast.success(t('messages.deleted'));
      navigate('/customers');
    },
    onSettled: () => setDeleting(false),
  });

  if (isLoading) return <PageLoader />;
  if (isError || !c) return <EmptyState title={t('messages.notFound')} action={<Link to="/customers" className={buttonVariants({ variant: 'secondary' })}>{t('title')}</Link>} />;

  const empty = (key: Tab) => <EmptyState title={t(`tabs.empty.${key}`)} description={t(`tabs.emptyHint.${key}`)} />;
  const tabs: { value: Tab; label: string; count: number }[] = [
    { value: 'sales', label: t('tabs.sales'), count: c.sales.length },
    { value: 'products', label: t('tabs.products'), count: c.serials.length },
    { value: 'warranties', label: t('tabs.warranties'), count: c.warranties.length },
    { value: 'deliveries', label: t('tabs.deliveries'), count: c.deliveries.length },
    { value: 'service', label: t('tabs.service'), count: c.service.length },
    { value: 'refunds', label: t('tabs.refunds'), count: c.refunds.length },
  ];

  const info: [ReactNode, ReactNode, ReactNode][] = [
    [<Phone key="i" />, t('fields.phone'), c.phone ? <a href={`tel:${c.phone}`} className="hover:text-brand-600">{c.phone}</a> : '—'],
    [<Mail key="i" />, t('fields.email'), c.email ? <a href={`mailto:${c.email}`} className="hover:text-brand-600">{c.email}</a> : '—'],
    [<MapPin key="i" />, t('fields.address'), [c.address, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'],
  ];

  return (
    <>
      <PageHeader
        breadcrumb={<Link to="/customers" className="inline-flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3" /> {t('title')}</Link>}
        title={
          <span className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">{c.type === 'BUSINESS' ? <Building2 className="size-5" /> : <User className="size-5" />}</span>
            {customerName(c)}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={c.type === 'BUSINESS' ? 'brand' : 'neutral'}>{t(`type.${c.type}`)}</Badge>
            {c.pib && <span className="font-mono text-xs">PIB {c.pib}</span>}
            {c.registrationNumber && <span className="font-mono text-xs">MB {c.registrationNumber}</span>}
            <span className="text-ink-3">· {t('fields.createdAt')} {f.date(c.createdAt)}</span>
          </span>
        }
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setDeleting(true)}><Trash2 /> {t('common:actions.delete')}</Button>
              <Button onClick={() => setEditing(true)}><Pencil /> {t('common:actions.edit')}</Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title={t('detail.contact')} />
          <CardBody className="space-y-4 text-sm">
            {info.map(([icon, label, value], i) => (
              <div key={i} className="flex gap-3">
                <span className="mt-0.5 text-ink-3 [&_svg]:size-4">{icon}</span>
                <div>
                  <p className="text-xs text-ink-3">{label}</p>
                  <p className="text-ink">{value}</p>
                </div>
              </div>
            ))}
            {c.type === 'BUSINESS' && (c.firstName || c.lastName) && (
              <div className="flex gap-3">
                <User className="mt-0.5 size-4 text-ink-3" />
                <div><p className="text-xs text-ink-3">{t('fields.contactPerson')}</p><p>{[c.firstName, c.lastName].filter(Boolean).join(' ')}</p></div>
              </div>
            )}
            {c.notes && <p className="whitespace-pre-line rounded-lg bg-canvas px-3 py-2 text-ink-2">{c.notes}</p>}
            <p className="text-xs text-ink-3">{c.marketingConsent ? t('detail.consentYes') : t('detail.consentNo')}</p>
          </CardBody>
        </Card>
        <div className="grid grid-cols-2 gap-4 self-start xl:col-span-2 md:grid-cols-4">
          {[
            [t('detail.purchases'), f.number(c.stats.purchases)],
            [t('detail.purchaseTotal'), f.money(c.stats.purchaseTotal)],
            [t('detail.activeWarranties'), f.number(c.warranties.filter((w) => w.status === 'ACTIVE').length)],
            [t('detail.refunds'), `${f.number(c.stats.refunds)} · ${f.money(c.stats.refundTotal)}`],
          ].map(([label, value]) => (
            <Card key={label} className="p-4">
              <p className="text-xs text-ink-2">{label}</p>
              <p className="mt-1 text-lg font-semibold">{value}</p>
            </Card>
          ))}
        </div>
      </div>

      <Card className="mt-4">
        <Tabs className="px-3" value={tab} onChange={setTab} items={tabs} />
        {(tab === 'sales' || tab === 'refunds') &&
          ((tab === 'sales' ? c.sales : c.refunds).length ? (
            <Table>
              <thead><tr><Th>{t('table.number')}</Th><Th>{t('table.date')}</Th><Th>{t('table.status')}</Th><Th className="text-right">{t('table.items')}</Th><Th>{t('table.payment')}</Th><Th className="text-right">{t('table.total')}</Th></tr></thead>
              <tbody>
                {(tab === 'sales' ? c.sales : c.refunds).map((s) => (
                  <tr key={s.id}>
                    <Td className="font-mono text-xs">{s.number}</Td>
                    <Td>{f.dateTime(s.completedAt ?? s.createdAt)}</Td>
                    <Td><Badge tone={s.status === 'COMPLETED' ? 'success' : s.status === 'FISCAL_FAILED' ? 'danger' : 'neutral'}>{t(`common:saleStatus.${s.status}`)}</Badge></Td>
                    <Td className="tabular text-right">{s._count.items}</Td>
                    <Td className="text-ink-2">{s.payments.map((p) => t(`common:paymentMethods.${p.method}`)).join(', ') || '—'}</Td>
                    <Td className="tabular text-right font-medium">{f.money(s.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : empty(tab))}
        {tab === 'products' &&
          (c.serials.length ? (
            <Table>
              <thead><tr><Th>{t('table.product')}</Th><Th>{t('table.serial')}</Th><Th>{t('table.saleDate')}</Th><Th>{t('table.warrantyEnd')}</Th><Th>{t('table.status')}</Th></tr></thead>
              <tbody>
                {c.serials.map((s) => (
                  <tr key={s.id}>
                    <Td><Link to={`/products/${s.product.id}`} className="hover:text-brand-600">{s.product.name}</Link></Td>
                    <Td className="font-mono text-xs">{s.serialNumber}</Td>
                    <Td>{f.date(s.saleDate)}</Td>
                    <Td>{f.date(s.warrantyEnd)}</Td>
                    <Td><Badge>{t(`common:serialStatus.${s.status}`)}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : empty('products'))}
        {tab === 'warranties' &&
          (c.warranties.length ? (
            <Table>
              <thead><tr><Th>{t('table.number')}</Th><Th>{t('table.product')}</Th><Th>{t('table.serial')}</Th><Th>{t('table.validity')}</Th><Th>{t('table.status')}</Th></tr></thead>
              <tbody>
                {c.warranties.map((w) => (
                  <tr key={w.id}>
                    <Td className="font-mono text-xs">{w.number}</Td>
                    <Td>{w.product.name}</Td>
                    <Td className="font-mono text-xs">{w.serialNumber?.serialNumber ?? '—'}</Td>
                    <Td>{f.date(w.startDate)} – {f.date(w.endDate)}</Td>
                    <Td><Badge tone={w.status === 'ACTIVE' ? 'success' : 'neutral'}>{t(`warrantyStatus.${w.status}`)}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : empty('warranties'))}
        {tab === 'deliveries' &&
          (c.deliveries.length ? (
            <Table>
              <thead><tr><Th>{t('table.number')}</Th><Th>{t('table.scheduled')}</Th><Th>{t('fields.address')}</Th><Th>{t('table.status')}</Th></tr></thead>
              <tbody>
                {c.deliveries.map((d) => (
                  <tr key={d.id}>
                    <Td className="font-mono text-xs">{d.number}</Td>
                    <Td>{f.date(d.scheduledDate)}</Td>
                    <Td>{d.address}, {d.city}</Td>
                    <Td><Badge>{t(`common:deliveryStatus.${d.status}`)}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : empty('deliveries'))}
        {tab === 'service' &&
          (c.service.length ? (
            <Table>
              <thead><tr><Th>{t('table.number')}</Th><Th>{t('table.date')}</Th><Th>{t('table.product')}</Th><Th>{t('table.fault')}</Th><Th>{t('table.status')}</Th></tr></thead>
              <tbody>
                {c.service.map((s) => (
                  <tr key={s.id}>
                    <Td className="font-mono text-xs">{s.number}</Td>
                    <Td>{f.date(s.reportedAt)}</Td>
                    <Td>{s.product?.name ?? s.model ?? '—'}</Td>
                    <Td className="max-w-xs truncate text-ink-2">{s.faultDescription}</Td>
                    <Td><Badge>{t(`common:serviceStatus.${s.status}`)}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : empty('service'))}
      </Card>

      <CustomerFormDialog open={editing} onOpenChange={setEditing} customer={c} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('messages.deleteTitle')}
        message={t('messages.deleteText', { name: customerName(c) })}
        confirmLabel={t('common:actions.delete')}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
      />
    </>
  );
}
