import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Pencil, Plus, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, PageLoader, Table, Tabs, Td, Th } from '@/components/ui/misc';
import { useAuth, useCan, type CurrentUser } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import type { TaxCategory } from '@/services/catalog';

type Tab = 'company' | 'general' | 'locations' | 'tax' | 'users' | 'account';

interface Company {
  id: string;
  name: string;
  legalName: string | null;
  pib: string | null;
  registrationNumber: string | null;
  activityCode: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  bankAccount: string | null;
  logoUrl: string | null;
  settings: {
    defaultLanguage: string;
    costingMethod: 'WEIGHTED_AVERAGE' | 'FIFO';
    defaultWarrantyMonths: number | null;
    lowStockAlertsEnabled: boolean;
    maxDiscountPercent: string;
    receiptFooter: string | null;
  } | null;
}

export function SettingsPage() {
  const { t } = useTranslation('settings');
  const canSettings = useCan('settings.manage');
  const canUsers = useCan('users.manage');
  const [params, setParams] = useSearchParams();
  const tabs: { value: Tab; label: string }[] = [
    ...(canSettings
      ? ([
          { value: 'company', label: t('tabs.company') },
          { value: 'general', label: t('tabs.general') },
          { value: 'locations', label: t('tabs.locations') },
          { value: 'tax', label: t('tabs.tax') },
        ] as const)
      : []),
    ...(canUsers ? [{ value: 'users' as const, label: t('tabs.users') }] : []),
    { value: 'account', label: t('tabs.account') },
  ];
  const requested = params.get('tab') as Tab | null;
  const tab = tabs.some((x) => x.value === requested) ? requested! : tabs[0].value;

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Tabs className="mb-6" value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} items={tabs} />
      {tab === 'company' && <CompanyTab />}
      {tab === 'general' && <GeneralTab />}
      {tab === 'locations' && <LocationsTab />}
      {tab === 'tax' && <TaxTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'account' && <AccountTab />}
    </>
  );
}

const useCompany = () => useQuery({ queryKey: ['company'], queryFn: () => api.get<Company>('/company') });

function CompanyTab() {
  const { t } = useTranslation('settings');
  const qc = useQueryClient();
  const { data } = useCompany();
  const user = useAuth((s) => s.user)!;
  const setUser = useAuth((s) => s.setUser);
  const [form, setForm] = useState<Record<string, string>>({});
  const logoRef = useRef<HTMLInputElement>(null);
  const fields = ['name', 'legalName', 'pib', 'registrationNumber', 'activityCode', 'address', 'city', 'postalCode', 'phone', 'email', 'website', 'bankAccount'] as const;

  useEffect(() => {
    if (data) setForm(Object.fromEntries(fields.map((k) => [k, (data[k] as string | null) ?? ''])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const save = useMutation({
    mutationFn: () => api.patch<Company>('/company', Object.fromEntries(Object.entries(form).map(([k, v]) => [k, k === 'name' ? v.trim() : v.trim() || null]))),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ['company'] });
      setUser({ ...user, company: { ...user.company, name: c.name } });
      toast.success(t('saved'));
    },
  });
  const logo = useMutation({
    mutationFn: (f: File) => api.upload<Company>('/company/logo', f),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ['company'] });
      setUser({ ...user, company: { ...user.company, logoUrl: c.logoUrl } as CurrentUser['company'] });
    },
  });

  if (!data) return <PageLoader />;
  const pibInvalid = !!form.pib && !/^\d{9}$/.test(form.pib);
  const mbInvalid = !!form.registrationNumber && !/^\d{8}$/.test(form.registrationNumber);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader title={t('company.title')} description={t('company.subtitle')} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          {fields.map((k) => (
            <Field
              key={k}
              label={t(`company.fields.${k}`)}
              htmlFor={`c-${k}`}
              required={k === 'name'}
              error={k === 'pib' && pibInvalid ? t('company.pibInvalid') : k === 'registrationNumber' && mbInvalid ? t('company.mbInvalid') : undefined}
              className={k === 'address' ? 'sm:col-span-2' : ''}
            >
              <Input id={`c-${k}`} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} aria-invalid={(k === 'pib' && pibInvalid) || (k === 'registrationNumber' && mbInvalid)} />
            </Field>
          ))}
          <div className="sm:col-span-2 flex justify-end">
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.name?.trim() || pibInvalid || mbInvalid}>
              <Save /> {t('common:actions.save')}
            </Button>
          </div>
        </CardBody>
      </Card>
      <Card className="self-start">
        <CardHeader title={t('company.logo')} description={t('company.logoHint')} />
        <CardBody className="flex flex-col items-center gap-4">
          <div className="rounded-xl bg-navy-900 p-5">
            <Logo logoUrl={data.logoUrl} inverted />
          </div>
          <Button variant="secondary" onClick={() => logoRef.current?.click()} loading={logo.isPending}>
            <ImagePlus /> {t('company.uploadLogo')}
          </Button>
          <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) logo.mutate(f); e.target.value = ''; }} />
          <p className="text-center text-xs text-ink-3">{t('company.legalNote')}</p>
        </CardBody>
      </Card>
    </div>
  );
}

function GeneralTab() {
  const { t } = useTranslation('settings');
  const qc = useQueryClient();
  const { data } = useCompany();
  const [form, setForm] = useState({ defaultLanguage: 'sr', costingMethod: 'WEIGHTED_AVERAGE', defaultWarrantyMonths: '', lowStockAlertsEnabled: true, maxDiscountPercent: '0', receiptFooter: '' });
  useEffect(() => {
    const s = data?.settings;
    if (s)
      setForm({
        defaultLanguage: s.defaultLanguage,
        costingMethod: s.costingMethod,
        defaultWarrantyMonths: s.defaultWarrantyMonths === null ? '' : String(s.defaultWarrantyMonths),
        lowStockAlertsEnabled: s.lowStockAlertsEnabled,
        maxDiscountPercent: String(Number(s.maxDiscountPercent)),
        receiptFooter: s.receiptFooter ?? '',
      });
  }, [data]);
  const save = useMutation({
    mutationFn: () =>
      api.patch('/company/settings', {
        defaultLanguage: form.defaultLanguage,
        costingMethod: form.costingMethod,
        defaultWarrantyMonths: form.defaultWarrantyMonths === '' ? null : Number(form.defaultWarrantyMonths),
        lowStockAlertsEnabled: form.lowStockAlertsEnabled,
        maxDiscountPercent: Number(form.maxDiscountPercent.replace(',', '.')) || 0,
        receiptFooter: form.receiptFooter.trim() || null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['company'] });
      toast.success(t('saved'));
    },
  });
  if (!data) return <PageLoader />;
  return (
    <Card className="max-w-3xl">
      <CardHeader title={t('general.title')} />
      <CardBody className="grid gap-4 sm:grid-cols-2">
        <Field label={t('general.defaultLanguage')} htmlFor="g-lang">
          <Select id="g-lang" value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value })}>
            <option value="sr">{t('common:language.sr')}</option>
            <option value="en">{t('common:language.en')}</option>
          </Select>
        </Field>
        <Field label={t('general.costingMethod')} htmlFor="g-cost" hint={t('general.costingHint')}>
          <Select id="g-cost" value={form.costingMethod} onChange={(e) => setForm({ ...form, costingMethod: e.target.value })}>
            <option value="WEIGHTED_AVERAGE">{t('general.costing.WEIGHTED_AVERAGE')}</option>
            <option value="FIFO" disabled>{t('general.costing.FIFO')}</option>
          </Select>
        </Field>
        <Field label={t('general.defaultWarranty')} htmlFor="g-war" hint={t('general.warrantyHint')}>
          <Input id="g-war" inputMode="numeric" value={form.defaultWarrantyMonths} onChange={(e) => setForm({ ...form, defaultWarrantyMonths: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label={t('general.maxDiscount')} htmlFor="g-disc" hint={t('general.maxDiscountHint')}>
          <Input id="g-disc" inputMode="decimal" value={form.maxDiscountPercent} onChange={(e) => setForm({ ...form, maxDiscountPercent: e.target.value })} />
        </Field>
        <Field label={t('general.receiptFooter')} htmlFor="g-foot" className="sm:col-span-2">
          <Textarea id="g-foot" value={form.receiptFooter} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} />
        </Field>
        <Checkbox id="g-low" label={t('general.lowStockAlerts')} checked={form.lowStockAlertsEnabled} onChange={(e) => setForm({ ...form, lowStockAlertsEnabled: e.target.checked })} />
        <div className="flex justify-end sm:col-span-2">
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            <Save /> {t('common:actions.save')}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

interface Location { id: string; code: string; name: string; address: string | null; city: string | null; phone: string | null; isActive: boolean }
interface WarehouseRow { id: string; code: string; name: string; type: string; isDefault: boolean; isActive: boolean; location: { id: string; name: string } | null }

function LocationsTab() {
  const { t } = useTranslation('settings');
  const qc = useQueryClient();
  const locations = useQuery({ queryKey: ['locations'], queryFn: () => api.get<Location[]>('/locations') });
  const warehouses = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<WarehouseRow[]>('/warehouses') });
  const [loc, setLoc] = useState<{ id?: string; code: string; name: string; address: string; city: string; phone: string; isActive: boolean } | null>(null);
  const [wh, setWh] = useState<{ id?: string; code: string; name: string; type: string; locationId: string; isDefault: boolean; isActive: boolean } | null>(null);

  const saveLoc = useMutation({
    mutationFn: () => {
      const { id, ...body } = loc!;
      const payload = { ...body, address: body.address || null, city: body.city || null, phone: body.phone || null };
      return id ? api.patch(`/locations/${id}`, payload) : api.post('/locations', payload);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['locations'] }); setLoc(null); toast.success(t('saved')); },
  });
  const saveWh = useMutation({
    mutationFn: () => {
      const { id, ...body } = wh!;
      const payload = { ...body, locationId: body.locationId || null };
      return id ? api.patch(`/warehouses/${id}`, payload) : api.post('/warehouses', payload);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['warehouses'] }); setWh(null); toast.success(t('saved')); },
  });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title={t('locations.title')} description={t('locations.subtitle')} actions={<Button size="sm" onClick={() => setLoc({ code: '', name: '', address: '', city: '', phone: '', isActive: true })}><Plus /> {t('locations.new')}</Button>} />
        <Table>
          <thead><tr><Th>{t('locations.code')}</Th><Th>{t('locations.name')}</Th><Th>{t('locations.city')}</Th><Th /><Th /></tr></thead>
          <tbody>
            {locations.data?.map((l) => (
              <tr key={l.id}>
                <Td className="font-mono text-xs">{l.code}</Td>
                <Td className="font-medium">{l.name}</Td>
                <Td>{l.city ?? '—'}</Td>
                <Td>{l.isActive ? <Badge tone="success">{t('active')}</Badge> : <Badge tone="warning">{t('inactive')}</Badge>}</Td>
                <Td className="text-right"><Button variant="ghost" size="icon" aria-label={t('common:actions.edit')} onClick={() => setLoc({ id: l.id, code: l.code, name: l.name, address: l.address ?? '', city: l.city ?? '', phone: l.phone ?? '', isActive: l.isActive })}><Pencil /></Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title={t('warehouses.title')} description={t('warehouses.subtitle')} actions={<Button size="sm" onClick={() => setWh({ code: '', name: '', type: 'STORE', locationId: '', isDefault: false, isActive: true })}><Plus /> {t('warehouses.new')}</Button>} />
        <Table>
          <thead><tr><Th>{t('locations.code')}</Th><Th>{t('locations.name')}</Th><Th>{t('warehouses.type')}</Th><Th>{t('warehouses.location')}</Th><Th /></tr></thead>
          <tbody>
            {warehouses.data?.map((w) => (
              <tr key={w.id}>
                <Td className="font-mono text-xs">{w.code}</Td>
                <Td><span className="font-medium">{w.name}</span> {w.isDefault && <Badge tone="brand">{t('warehouses.default')}</Badge>} {!w.isActive && <Badge tone="warning">{t('inactive')}</Badge>}</Td>
                <Td>{t(`warehouses.types.${w.type}`)}</Td>
                <Td>{w.location?.name ?? '—'}</Td>
                <Td className="text-right"><Button variant="ghost" size="icon" aria-label={t('common:actions.edit')} onClick={() => setWh({ id: w.id, code: w.code, name: w.name, type: w.type, locationId: w.location?.id ?? '', isDefault: w.isDefault, isActive: w.isActive })}><Pencil /></Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Dialog open={!!loc} onOpenChange={(o) => !o && setLoc(null)} title={loc?.id ? t('locations.edit') : t('locations.new')}
        footer={<><Button variant="secondary" onClick={() => setLoc(null)}>{t('common:actions.cancel')}</Button><Button loading={saveLoc.isPending} disabled={!loc?.code.trim() || (loc?.name.trim().length ?? 0) < 2} onClick={() => saveLoc.mutate()}>{t('common:actions.save')}</Button></>}>
        {loc && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locations.code')} htmlFor="l-code" required><Input id="l-code" value={loc.code} onChange={(e) => setLoc({ ...loc, code: e.target.value })} /></Field>
            <Field label={t('locations.name')} htmlFor="l-name" required><Input id="l-name" value={loc.name} onChange={(e) => setLoc({ ...loc, name: e.target.value })} /></Field>
            <Field label={t('company.fields.address')} htmlFor="l-addr" className="sm:col-span-2"><Input id="l-addr" value={loc.address} onChange={(e) => setLoc({ ...loc, address: e.target.value })} /></Field>
            <Field label={t('locations.city')} htmlFor="l-city"><Input id="l-city" value={loc.city} onChange={(e) => setLoc({ ...loc, city: e.target.value })} /></Field>
            <Field label={t('company.fields.phone')} htmlFor="l-phone"><Input id="l-phone" value={loc.phone} onChange={(e) => setLoc({ ...loc, phone: e.target.value })} /></Field>
            <Checkbox id="l-act" label={t('active')} checked={loc.isActive} onChange={(e) => setLoc({ ...loc, isActive: e.target.checked })} />
          </div>
        )}
      </Dialog>

      <Dialog open={!!wh} onOpenChange={(o) => !o && setWh(null)} title={wh?.id ? t('warehouses.edit') : t('warehouses.new')}
        footer={<><Button variant="secondary" onClick={() => setWh(null)}>{t('common:actions.cancel')}</Button><Button loading={saveWh.isPending} disabled={!wh?.code.trim() || (wh?.name.trim().length ?? 0) < 2} onClick={() => saveWh.mutate()}>{t('common:actions.save')}</Button></>}>
        {wh && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locations.code')} htmlFor="w-code" required><Input id="w-code" value={wh.code} onChange={(e) => setWh({ ...wh, code: e.target.value })} /></Field>
            <Field label={t('locations.name')} htmlFor="w-name" required><Input id="w-name" value={wh.name} onChange={(e) => setWh({ ...wh, name: e.target.value })} /></Field>
            <Field label={t('warehouses.type')} htmlFor="w-type">
              <Select id="w-type" value={wh.type} onChange={(e) => setWh({ ...wh, type: e.target.value })}>
                {['STORE', 'CENTRAL', 'SERVICE', 'TRANSIT'].map((x) => <option key={x} value={x}>{t(`warehouses.types.${x}`)}</option>)}
              </Select>
            </Field>
            <Field label={t('warehouses.location')} htmlFor="w-loc">
              <Select id="w-loc" value={wh.locationId} onChange={(e) => setWh({ ...wh, locationId: e.target.value })}>
                <option value="">—</option>
                {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            </Field>
            <Checkbox id="w-def" label={t('warehouses.default')} checked={wh.isDefault} onChange={(e) => setWh({ ...wh, isDefault: e.target.checked })} />
            <Checkbox id="w-act" label={t('active')} checked={wh.isActive} onChange={(e) => setWh({ ...wh, isActive: e.target.checked })} />
          </div>
        )}
      </Dialog>
    </div>
  );
}

function TaxTab() {
  const { t } = useTranslation('settings');
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['tax-categories'], queryFn: () => api.get<TaxCategory[]>('/tax-categories') });
  const [edit, setEdit] = useState<{ id?: string; code: string; label: string; name: string; rate: string; isDefault: boolean; isActive: boolean } | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const { id, ...b } = edit!;
      const payload = { ...b, rate: Number(b.rate.replace(',', '.')) };
      return id ? api.patch(`/tax-categories/${id}`, payload) : api.post('/tax-categories', payload);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['tax-categories'] }); setEdit(null); toast.success(t('saved')); },
  });
  return (
    <Card className="max-w-4xl">
      <CardHeader title={t('tax.title')} description={t('tax.subtitle')} actions={<Button size="sm" onClick={() => setEdit({ code: '', label: '', name: '', rate: '', isDefault: false, isActive: true })}><Plus /> {t('tax.new')}</Button>} />
      <div className="border-b border-line bg-warning-50 px-5 py-3 text-xs text-warning-700">{t('tax.warning')}</div>
      <Table>
        <thead><tr><Th>{t('tax.label')}</Th><Th>{t('tax.code')}</Th><Th>{t('tax.name')}</Th><Th className="text-right">{t('tax.rate')}</Th><Th /><Th /></tr></thead>
        <tbody>
          {data?.map((x) => (
            <tr key={x.id}>
              <Td className="text-lg font-semibold">{x.label}</Td>
              <Td className="font-mono text-xs">{x.code}</Td>
              <Td>{x.name}</Td>
              <Td className="tabular text-right">{Number(x.rate)}%</Td>
              <Td>{x.isDefault && <Badge tone="brand">{t('tax.default')}</Badge>} {!x.isActive && <Badge tone="warning">{t('inactive')}</Badge>}</Td>
              <Td className="text-right"><Button variant="ghost" size="icon" aria-label={t('common:actions.edit')} onClick={() => setEdit({ id: x.id, code: x.code, label: x.label, name: x.name, rate: String(Number(x.rate)), isDefault: x.isDefault, isActive: x.isActive })}><Pencil /></Button></Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t('tax.edit') : t('tax.new')}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t('common:actions.cancel')}</Button><Button loading={save.isPending} disabled={!edit?.code || !edit?.label || !edit?.name || edit.rate === '' || Number.isNaN(Number(edit.rate.replace(',', '.')))} onClick={() => save.mutate()}>{t('common:actions.save')}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('tax.label')} htmlFor="t-label" required hint={t('tax.labelHint')}><Input id="t-label" maxLength={4} value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></Field>
            <Field label={t('tax.code')} htmlFor="t-code" required><Input id="t-code" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label={t('tax.name')} htmlFor="t-name" required className="sm:col-span-2"><Input id="t-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label={t('tax.rate')} htmlFor="t-rate" required><Input id="t-rate" inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} /></Field>
            <div className="flex flex-col justify-end gap-2">
              <Checkbox id="t-def" label={t('tax.default')} checked={edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} />
              <Checkbox id="t-act" label={t('active')} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}

interface UserRow { id: string; email: string; firstName: string; lastName: string; phone: string | null; isActive: boolean; lastLoginAt: string | null; lockedUntil: string | null; roles: { role: { id: string; code: string; name: string } }[]; locations: { location: { id: string; name: string } }[] }
interface Role { id: string; code: string; name: string; description: string | null; _count: { users: number }; permissions: { permission: { code: string } }[] }

function UsersTab() {
  const { t } = useTranslation('settings');
  const f = useFormat();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user)!;
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get<Paginated<UserRow>>('/users', { pageSize: 100 }) });
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<Role[]>('/roles') });
  const locations = useQuery({ queryKey: ['locations'], queryFn: () => api.get<Location[]>('/locations') });
  const [edit, setEdit] = useState<{ id?: string; email: string; firstName: string; lastName: string; phone: string; password: string; roleIds: string[]; locationIds: string[]; isActive: boolean } | null>(null);
  const strong = (p: string) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/.test(p);

  const save = useMutation({
    mutationFn: () => {
      const { id, email, password, ...rest } = edit!;
      const base = { ...rest, phone: rest.phone || undefined };
      return id ? api.patch(`/users/${id}`, { ...base, ...(password && { password }) }) : api.post('/users', { ...base, email, password, isActive: undefined });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['users'] }); setEdit(null); toast.success(t('saved')); },
  });

  if (users.isLoading) return <PageLoader />;
  const valid = edit && edit.firstName.trim() && edit.lastName.trim() && edit.roleIds.length > 0 && (edit.id ? !edit.password || strong(edit.password) : /\S+@\S+\.\S+/.test(edit.email) && strong(edit.password));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <Card>
      <CardHeader title={t('users.title')} description={t('users.subtitle')} actions={<Button size="sm" onClick={() => setEdit({ email: '', firstName: '', lastName: '', phone: '', password: '', roleIds: [], locationIds: [], isActive: true })}><Plus /> {t('users.new')}</Button>} />
      {!users.data?.items.length ? (
        <EmptyState title={t('users.empty')} />
      ) : (
        <Table>
          <thead><tr><Th>{t('users.name')}</Th><Th>{t('users.email')}</Th><Th>{t('users.roles')}</Th><Th>{t('users.locations')}</Th><Th>{t('users.lastLogin')}</Th><Th /><Th /></tr></thead>
          <tbody>
            {users.data.items.map((u) => (
              <tr key={u.id}>
                <Td className="font-medium">{u.firstName} {u.lastName}</Td>
                <Td className="text-ink-2">{u.email}</Td>
                <Td><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r.role.id} tone="brand">{t(`common:roles.${r.role.code}`, { defaultValue: r.role.name })}</Badge>)}</div></Td>
                <Td className="text-ink-2">{u.locations.length ? u.locations.map((l) => l.location.name).join(', ') : t('users.allLocations')}</Td>
                <Td className="text-ink-2">{f.dateTime(u.lastLoginAt)}</Td>
                <Td>{!u.isActive ? <Badge tone="danger">{t('users.disabled')}</Badge> : u.lockedUntil && new Date(u.lockedUntil) > new Date() ? <Badge tone="warning">{t('users.locked')}</Badge> : <Badge tone="success">{t('active')}</Badge>}</Td>
                <Td className="text-right"><Button variant="ghost" size="icon" aria-label={t('common:actions.edit')} onClick={() => setEdit({ id: u.id, email: u.email, firstName: u.firstName, lastName: u.lastName, phone: u.phone ?? '', password: '', roleIds: u.roles.map((r) => r.role.id), locationIds: u.locations.map((l) => l.location.id), isActive: u.isActive })}><Pencil /></Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} size="lg" title={edit?.id ? t('users.edit') : t('users.new')}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t('common:actions.cancel')}</Button><Button loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>{t('common:actions.save')}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('users.firstName')} htmlFor="u-fn" required><Input id="u-fn" value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} /></Field>
            <Field label={t('users.lastName')} htmlFor="u-ln" required><Input id="u-ln" value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} /></Field>
            <Field label={t('users.email')} htmlFor="u-em" required={!edit.id}><Input id="u-em" type="email" disabled={!!edit.id} value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label={t('company.fields.phone')} htmlFor="u-ph"><Input id="u-ph" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label={edit.id ? t('users.resetPassword') : t('users.password')} htmlFor="u-pw" required={!edit.id} hint={t('users.passwordHint')} error={edit.password && !strong(edit.password) ? t('users.passwordWeak') : undefined} className="sm:col-span-2">
              <Input id="u-pw" type="password" autoComplete="new-password" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-medium">{t('users.roles')} <span className="text-danger-600">*</span></p>
              <div className="grid gap-2 sm:grid-cols-2">
                {roles.data?.map((r) => (
                  <label key={r.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2.5 hover:bg-canvas">
                    <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={edit.roleIds.includes(r.id)} onChange={() => setEdit({ ...edit, roleIds: toggle(edit.roleIds, r.id) })} />
                    <span>
                      <span className="block text-sm font-medium">{t(`common:roles.${r.code}`, { defaultValue: r.name })}</span>
                      <span className="block text-xs text-ink-3">{t('users.permissionCount', { count: r.permissions.length })}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm font-medium">{t('users.locations')}</p>
              <p className="mb-2 text-xs text-ink-3">{t('users.locationsHint')}</p>
              <div className="flex flex-wrap gap-4">
                {locations.data?.map((l) => <Checkbox key={l.id} id={`u-l-${l.id}`} label={l.name} checked={edit.locationIds.includes(l.id)} onChange={() => setEdit({ ...edit, locationIds: toggle(edit.locationIds, l.id) })} />)}
              </div>
            </div>
            {edit.id && edit.id !== me.id && <Checkbox id="u-act" label={t('users.activeAccount')} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />}
          </div>
        )}
      </Dialog>
    </Card>
  );
}

function AccountTab() {
  const { t } = useTranslation('settings');
  const user = useAuth((s) => s.user)!;
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const strong = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/.test(pw.newPassword);
  const change = useMutation({
    mutationFn: () => api.post('/auth/me/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '', confirm: '' }); toast.success(t('account.passwordChanged')); },
  });
  return (
    <div className="grid max-w-4xl grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title={t('account.profile')} />
        <CardBody className="space-y-3 text-sm">
          <div><p className="text-xs text-ink-3">{t('users.name')}</p><p className="font-medium">{user.firstName} {user.lastName}</p></div>
          <div><p className="text-xs text-ink-3">{t('users.email')}</p><p>{user.email}</p></div>
          <div><p className="text-xs text-ink-3">{t('users.roles')}</p><div className="mt-1 flex flex-wrap gap-1">{user.roles.map((r) => <Badge key={r.code} tone="brand">{t(`common:roles.${r.code}`, { defaultValue: r.name })}</Badge>)}</div></div>
          <div><p className="text-xs text-ink-3">{t('account.permissions')}</p><p>{t('users.permissionCount', { count: user.permissions.length })}</p></div>
          <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink-2">{t('account.languageNote')}</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t('account.changePassword')} description={t('account.changePasswordHint')} />
        <CardBody className="space-y-4">
          <Field label={t('account.currentPassword')} htmlFor="a-cur"><Input id="a-cur" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label={t('account.newPassword')} htmlFor="a-new" hint={t('users.passwordHint')} error={pw.newPassword && !strong ? t('users.passwordWeak') : undefined}><Input id="a-new" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <Field label={t('account.confirmPassword')} htmlFor="a-conf" error={pw.confirm && pw.confirm !== pw.newPassword ? t('account.mismatch') : undefined}><Input id="a-conf" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
          <Button onClick={() => change.mutate()} loading={change.isPending} disabled={!pw.currentPassword || !strong || pw.confirm !== pw.newPassword}>{t('account.changePassword')}</Button>
        </CardBody>
      </Card>
    </div>
  );
}
