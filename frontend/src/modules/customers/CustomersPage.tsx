import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2, Search, User, UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { Badge, EmptyState, PageHeader, Pagination, Skeleton, Table, Td, Th, Tr } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { api, type Paginated } from '@/services/api';
import { customerName, type Customer, type CustomerType } from '@/services/customers';
import { CustomerFormDialog } from './CustomerFormDialog';

export function CustomersPage() {
  const { t } = useTranslation('customers');
  const f = useFormat();
  const navigate = useNavigate();
  const canManage = useCan('customers.manage');
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const page = Number(params.get('page') ?? 1);
  const search = params.get('search') ?? '';
  const type = (params.get('type') ?? '') as CustomerType | '';
  const [text, setText] = useState(search);
  useEffect(() => setText(search), [search]);

  // Debounced search while typing
  useEffect(() => {
    const h = setTimeout(() => {
      if (text.trim() !== search) setFilter('search', text.trim());
    }, 350);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const query = { page, pageSize: 25, search, type };
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ['customers', query],
    queryFn: () => api.get<Paginated<Customer>>('/customers', query),
    placeholderData: keepPreviousData,
  });
  const filtered = !!(search || type);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={canManage && <Button onClick={() => setCreating(true)}><UserPlus /> {t('actions.new')}</Button>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('filters.search')} aria-label={t('filters.search')} />
          </div>
          <Select className="w-auto" value={type} onChange={(e) => setFilter('type', e.target.value)} aria-label={t('fields.type')}>
            <option value="">{t('filters.allTypes')}</option>
            <option value="INDIVIDUAL">{t('type.INDIVIDUAL')}</option>
            <option value="BUSINESS">{t('type.BUSINESS')}</option>
          </Select>
          {filtered && <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}><X /> {t('products:filters.clear')}</Button>}
        </div>
        {isError ? (
          <EmptyState title={t('common:errors.loadFailed')} />
        ) : isLoading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : !data?.items.length ? (
          <EmptyState
            title={filtered ? t('empty.filtered') : t('empty.title')}
            description={filtered ? undefined : t('empty.text')}
            action={!filtered && canManage ? <Button onClick={() => setCreating(true)}><UserPlus /> {t('actions.new')}</Button> : undefined}
          />
        ) : (
          <>
            <Table className={isFetching ? 'opacity-70' : ''}>
              <thead>
                <tr>
                  <Th>{t('fields.name')}</Th>
                  <Th>{t('fields.type')}</Th>
                  <Th>{t('fields.phone')}</Th>
                  <Th>{t('fields.email')}</Th>
                  <Th>{t('fields.city')}</Th>
                  <Th className="text-right">{t('fields.purchases')}</Th>
                  <Th>{t('fields.createdAt')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <Tr key={c.id} className="cursor-pointer" onClick={() => navigate(`/customers/${c.id}`)}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-canvas text-ink-3">
                          {c.type === 'BUSINESS' ? <Building2 className="size-4" /> : <User className="size-4" />}
                        </span>
                        <div className="min-w-0">
                          <Link to={`/customers/${c.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium hover:text-brand-600">{customerName(c)}</Link>
                          {c.pib && <span className="font-mono text-xs text-ink-3">PIB {c.pib}</span>}
                        </div>
                      </div>
                    </Td>
                    <Td><Badge tone={c.type === 'BUSINESS' ? 'brand' : 'neutral'}>{t(`type.${c.type}`)}</Badge></Td>
                    <Td className="whitespace-nowrap">{c.phone ?? '—'}</Td>
                    <Td className="text-ink-2">{c.email ?? '—'}</Td>
                    <Td>{c.city ?? '—'}</Td>
                    <Td className="tabular text-right">{c._count?.sales ?? 0}</Td>
                    <Td className="text-ink-2">{f.date(c.createdAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setFilter('page', String(p))} />
          </>
        )}
      </Card>
      <CustomerFormDialog open={creating} onOpenChange={setCreating} onSaved={(c) => navigate(`/customers/${c.id}`)} />
    </>
  );
}
