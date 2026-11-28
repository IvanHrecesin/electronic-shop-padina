import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ImagePlus, Pencil, Plus, Search, Tag } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, Pagination, Skeleton, Table, Td, Th, Tr } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { api, type Paginated } from '@/services/api';
import { categoryName, type Brand } from '@/services/catalog';

const emptyForm = { name: '', website: '', description: '', serviceContact: '', servicePhone: '', serviceEmail: '' };

export function BrandsPage() {
  const { t, i18n } = useTranslation('products');
  const qc = useQueryClient();
  const canManage = useCan('brands.manage');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [editing, setEditing] = useState<Brand | 'new' | null>(null);
  const [form, setForm] = useState(emptyForm);
  const logoRef = useRef<HTMLInputElement>(null);
  const [logoTarget, setLogoTarget] = useState<string | null>(null);

  const query = { search, page, pageSize: 25, includeArchived };
  const { data, isLoading } = useQuery({
    queryKey: ['brands', query],
    queryFn: () => api.get<Paginated<Brand>>('/brands', query),
    placeholderData: keepPreviousData,
  });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ['brands'] });

  const save = useMutation({
    mutationFn: (payload: typeof emptyForm) => {
      const body = Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, k === 'name' ? v.trim() : v.trim() || null]));
      return editing === 'new' ? api.post('/brands', body) : api.patch(`/brands/${(editing as Brand).id}`, body);
    },
    onSuccess: () => {
      invalidate();
      setEditing(null);
      toast.success(t('brands.saved'));
    },
  });
  const archive = useMutation({
    mutationFn: (b: Brand) => api.post(`/brands/${b.id}/${b.isActive ? 'archive' : 'restore'}`),
    onSuccess: invalidate,
  });
  const logo = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => api.upload(`/brands/${id}/logo`, file),
    onSuccess: invalidate,
  });

  const open = (b: Brand | 'new') => {
    setEditing(b);
    setForm(b === 'new' ? emptyForm : { name: b.name, website: b.website ?? '', description: b.description ?? '', serviceContact: b.serviceContact ?? '', servicePhone: b.servicePhone ?? '', serviceEmail: b.serviceEmail ?? '' });
  };

  return (
    <>
      <PageHeader
        title={t('brands.title')}
        description={t('brands.subtitle')}
        actions={canManage && <Button onClick={() => open('new')}><Plus /> {t('brands.new')}</Button>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder={t('brands.search')} aria-label={t('brands.search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Checkbox id="barch" label={t('brands.showArchived')} checked={includeArchived} onChange={(e) => { setIncludeArchived(e.target.checked); setPage(1); }} />
        </div>
        {isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : !data?.items.length ? (
          <EmptyState icon={<Tag />} title={t('brands.empty')} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>{t('brands.name')}</Th>
                  <Th>{t('brands.categories')}</Th>
                  <Th>{t('brands.serviceContact')}</Th>
                  <Th className="text-right">{t('brands.products')}</Th>
                  <Th>{t('fields.status')}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((b) => (
                  <Tr key={b.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white">
                          {b.logoUrl ? <img src={b.logoUrl} alt={b.name} className="h-full w-full object-contain p-1" /> : <span className="text-xs font-semibold text-ink-3">{b.name.slice(0, 2).toUpperCase()}</span>}
                        </div>
                        <div>
                          <div className="font-medium">{b.name}</div>
                          {b.website && <a href={b.website.startsWith('http') ? b.website : `https://${b.website}`} target="_blank" rel="noreferrer noopener" className="text-xs text-brand-600 hover:underline">{b.website}</a>}
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {b.categories.length ? b.categories.slice(0, 4).map((c) => <Badge key={c.id}>{categoryName(c, i18n.language)}</Badge>) : <span className="text-ink-3">—</span>}
                        {b.categories.length > 4 && <Badge>+{b.categories.length - 4}</Badge>}
                      </div>
                    </Td>
                    <Td className="text-ink-2">{[b.serviceContact, b.servicePhone].filter(Boolean).join(' · ') || '—'}</Td>
                    <Td className="tabular text-right">
                      <Link to={`/products?brandId=${b.id}`} className="text-brand-600 hover:underline">{b._count.products}</Link>
                    </Td>
                    <Td>{b.isActive ? <Badge tone="success">{t('brands.active')}</Badge> : <Badge tone="warning">{t('brands.archived')}</Badge>}</Td>
                    <Td className="whitespace-nowrap text-right">
                      {canManage && (
                        <>
                          <Button variant="ghost" size="icon" aria-label={t('brands.logo')} title={t('brands.logo')} onClick={() => { setLogoTarget(b.id); logoRef.current?.click(); }}><ImagePlus /></Button>
                          <Button variant="ghost" size="icon" aria-label={t('common:actions.edit')} onClick={() => open(b)}><Pencil /></Button>
                          <Button variant="ghost" size="icon" aria-label={b.isActive ? t('common:actions.archive') : t('common:actions.restore')} title={b.isActive ? t('common:actions.archive') : t('common:actions.restore')} onClick={() => archive.mutate(b)}>
                            {b.isActive ? <Archive /> : <ArchiveRestore />}
                          </Button>
                        </>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f && logoTarget) logo.mutate({ id: logoTarget, file: f }); e.target.value = ''; }} />

      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === 'new' ? t('brands.new') : t('brands.edit')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t('common:actions.cancel')}</Button>
            <Button loading={save.isPending} disabled={!form.name.trim()} onClick={() => save.mutate(form)}>{t('common:actions.save')}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('brands.name')} htmlFor="bname" required>
            <Input id="bname" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t('brands.website')} htmlFor="bweb">
            <Input id="bweb" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </Field>
          <Field label={t('fields.description')} htmlFor="bdesc" className="sm:col-span-2">
            <Textarea id="bdesc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-3 sm:col-span-2">{t('brands.serviceSection')}</h4>
          <Field label={t('brands.serviceContact')} htmlFor="bsc" className="sm:col-span-2" hint={t('brands.serviceHint')}>
            <Input id="bsc" value={form.serviceContact} onChange={(e) => setForm({ ...form, serviceContact: e.target.value })} />
          </Field>
          <Field label={t('brands.servicePhone')} htmlFor="bsp">
            <Input id="bsp" value={form.servicePhone} onChange={(e) => setForm({ ...form, servicePhone: e.target.value })} />
          </Field>
          <Field label={t('brands.serviceEmail')} htmlFor="bse">
            <Input id="bse" type="email" value={form.serviceEmail} onChange={(e) => setForm({ ...form, serviceEmail: e.target.value })} />
          </Field>
        </div>
      </Dialog>
    </>
  );
}
