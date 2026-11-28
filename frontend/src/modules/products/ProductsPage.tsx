import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDownUp, GitCompareArrows, PackagePlus, ScanBarcode, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form';
import { EmptyState, PageHeader, Pagination, Skeleton, Table, Td, Th, Tr } from '@/components/ui/misc';
import { useCan } from '@/hooks/useAuth';
import { useFormat } from '@/hooks/useFormat';
import { apiErrorMessage } from '@/i18n';
import { api, ApiError, type Paginated } from '@/services/api';
import { categoryName, categoryOptions, catalogKeys, useAllBrands, useCategories, type ProductListItem, type ProductQuery, type ProductStatus } from '@/services/catalog';
import { ProductStatusBadge, ProductThumb, StockBadge } from './shared';

const STATUSES: ProductStatus[] = ['ACTIVE', 'DRAFT', 'INACTIVE', 'DISCONTINUED'];

export function ProductsPage() {
  const { t, i18n } = useTranslation('products');
  const f = useFormat();
  const navigate = useNavigate();
  const canCreate = useCan('products.create');
  const canSeeCost = useCan('products.view_cost');
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<string[]>([]);

  const query: ProductQuery = {
    page: Number(params.get('page') ?? 1),
    pageSize: 25,
    search: params.get('search') ?? '',
    categoryId: params.get('categoryId') ?? '',
    brandId: params.get('brandId') ?? '',
    status: (params.get('status') as ProductStatus) ?? '',
    stock: (params.get('stock') as ProductQuery['stock']) ?? '',
    sortBy: (params.get('sortBy') as ProductQuery['sortBy']) ?? 'name',
    sortDir: (params.get('sortDir') as 'asc' | 'desc') ?? 'asc',
  };
  const [searchText, setSearchText] = useState(query.search ?? '');
  useEffect(() => setSearchText(query.search ?? ''), [query.search]);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: catalogKeys.products(query),
    queryFn: () => api.get<Paginated<ProductListItem>>('/products', { ...query }),
    placeholderData: keepPreviousData,
  });
  const categories = useCategories();
  const brands = useAllBrands();

  /** Barcode scanners type the code and press Enter: try an exact lookup first. */
  const onSearchSubmit = async () => {
    const value = searchText.trim();
    if (value && /^\S{4,}$/.test(value)) {
      try {
        const res = await api.get<{ product: { id: string } }>('/products/lookup', { code: value });
        toast.success(t('scan.found'));
        navigate(`/products/${res.product.id}`);
        return;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) {
          toast.error(apiErrorMessage(e instanceof ApiError ? e.message : 'errors.network'));
          return;
        }
      }
    }
    setFilter('search', value);
  };

  const toggleSort = (key: NonNullable<ProductQuery['sortBy']>) => {
    const next = new URLSearchParams(params);
    const dir = query.sortBy === key && query.sortDir === 'asc' ? 'desc' : 'asc';
    next.set('sortBy', key);
    next.set('sortDir', dir);
    setParams(next, { replace: true });
  };

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? (toast.info(t('compare.max')), s) : [...s, id]));

  const hasFilters = !!(query.search || query.categoryId || query.brandId || query.status || query.stock);
  const SortHeader = ({ k, children, className }: { k: NonNullable<ProductQuery['sortBy']>; children: React.ReactNode; className?: string }) => (
    <Th className={className}>
      <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-ink" onClick={() => toggleSort(k)}>
        {children}
        <ArrowDownUp className={query.sortBy === k ? 'size-3 text-brand-600' : 'size-3 opacity-40'} />
      </button>
    </Th>
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            {selected.length >= 2 && (
              <Link to={`/products/compare?ids=${selected.join(',')}`} className={buttonVariants({ variant: 'secondary' })}>
                <GitCompareArrows /> {t('compare.action', { count: selected.length })}
              </Link>
            )}
            {canCreate && (
              <Link to="/products/new" className={buttonVariants()}>
                <PackagePlus /> {t('actions.new')}
              </Link>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <form
            className="relative min-w-[260px] flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              void onSearchSubmit();
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder={t('filters.search')} aria-label={t('filters.search')} className="pl-9 pr-9" />
            <ScanBarcode className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          </form>
          <Select className="w-auto min-w-[170px]" value={query.categoryId} onChange={(e) => setFilter('categoryId', e.target.value)} aria-label={t('filters.category')}>
            <option value="">{t('filters.allCategories')}</option>
            {categoryOptions(categories.data ?? [], i18n.language).map((o) => (
              <option key={o.id} value={o.id}>
                {' '.repeat(o.depth)}
                {o.label}
              </option>
            ))}
          </Select>
          <Select className="w-auto min-w-[140px]" value={query.brandId} onChange={(e) => setFilter('brandId', e.target.value)} aria-label={t('filters.brand')}>
            <option value="">{t('filters.allBrands')}</option>
            {brands.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Select className="w-auto" value={query.status} onChange={(e) => setFilter('status', e.target.value)} aria-label={t('filters.status')}>
            <option value="">{t('filters.allStatuses')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </Select>
          <Select className="w-auto" value={query.stock} onChange={(e) => setFilter('stock', e.target.value)} aria-label={t('filters.stock')}>
            <option value="">{t('filters.allStock')}</option>
            <option value="in">{t('filters.inStock')}</option>
            <option value="low">{t('filters.lowStock')}</option>
            <option value="out">{t('filters.outOfStock')}</option>
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              <X /> {t('filters.clear')}
            </Button>
          )}
        </div>

        {isError ? (
          <EmptyState title={t('common:errors.loadFailed')} />
        ) : isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : !data?.items.length ? (
          <EmptyState
            title={hasFilters ? t('empty.filtered') : t('empty.title')}
            description={hasFilters ? t('empty.filteredText') : t('empty.text')}
            action={!hasFilters && canCreate ? <Link to="/products/new" className={buttonVariants()}><PackagePlus /> {t('actions.new')}</Link> : undefined}
          />
        ) : (
          <>
            <Table className={isFetching ? 'opacity-70 transition-opacity' : ''}>
              <thead>
                <tr>
                  <Th className="w-10">
                    <span className="sr-only">{t('compare.select')}</span>
                  </Th>
                  <SortHeader k="name">{t('fields.name')}</SortHeader>
                  <SortHeader k="sku">{t('fields.sku')}</SortHeader>
                  <Th>{t('fields.brand')}</Th>
                  <Th>{t('fields.category')}</Th>
                  <SortHeader k="retailPrice" className="text-right">{t('fields.retailPrice')}</SortHeader>
                  {canSeeCost && <Th className="text-right">{t('fields.purchasePrice')}</Th>}
                  <Th>{t('fields.stock')}</Th>
                  <Th>{t('fields.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <Tr key={p.id} className="cursor-pointer" onClick={() => navigate(`/products/${p.id}`)}>
                    <Td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="size-4 accent-brand-600" checked={selected.includes(p.id)} onChange={() => toggleSelect(p.id)} aria-label={t('compare.selectProduct', { name: p.name })} />
                    </Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        <ProductThumb url={p.imageUrl} alt={p.name} />
                        <div className="min-w-0">
                          <Link to={`/products/${p.id}`} className="block max-w-[320px] truncate font-medium text-ink hover:text-brand-600" onClick={(e) => e.stopPropagation()}>
                            {p.name}
                          </Link>
                          <p className="truncate text-xs text-ink-3">{p.model ?? '—'}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div className="font-mono text-xs">{p.sku}</div>
                      {p.ean && <div className="font-mono text-xs text-ink-3">{p.ean}</div>}
                    </Td>
                    <Td>{p.brand?.name ?? '—'}</Td>
                    <Td className="text-ink-2">{categoryName(p.category, i18n.language)}</Td>
                    <Td className="tabular whitespace-nowrap text-right">
                      {p.discountPrice ? (
                        <>
                          <div className="font-medium text-danger-700">{f.money(p.discountPrice)}</div>
                          <div className="text-xs text-ink-3 line-through">{f.money(p.retailPrice)}</div>
                        </>
                      ) : (
                        <span className="font-medium">{f.money(p.retailPrice)}</span>
                      )}
                    </Td>
                    {canSeeCost && <Td className="tabular whitespace-nowrap text-right text-ink-2">{f.money(p.purchasePrice)}</Td>}
                    <Td>
                      <StockBadge available={p.available} minStock={p.minStock} />
                    </Td>
                    <Td>
                      <ProductStatusBadge status={p.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setFilter('page', String(p))} />
          </>
        )}
      </Card>
    </>
  );
}
