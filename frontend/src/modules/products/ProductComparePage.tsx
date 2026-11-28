import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Card } from '@/components/ui/card';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { useFormat } from '@/hooks/useFormat';
import { api } from '@/services/api';
import { attributeLabel, categoryName, type AttributeDefinition, type ProductAttributeValue } from '@/services/catalog';
import { ProductThumb, StockBadge, useOptionLabel } from './shared';

interface CompareProduct {
  id: string;
  name: string;
  model: string | null;
  sku: string;
  retailPrice: string;
  discountPrice: string | null;
  minStock: number;
  available: number;
  warrantyMonths: number | null;
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
  brand: { name: string } | null;
  category: { name: string; nameEn: string | null };
  images: { url: string }[];
  attributes: ProductAttributeValue[];
}

export function ProductComparePage() {
  const { t, i18n } = useTranslation('products');
  const f = useFormat();
  const optionLabel = useOptionLabel();
  const [params] = useSearchParams();
  const ids = params.get('ids') ?? '';
  const { data, isLoading, isError } = useQuery({
    queryKey: ['products', 'compare', ids],
    queryFn: () => api.get<{ definitions: AttributeDefinition[]; products: CompareProduct[] }>('/products/compare', { ids }),
  });

  const back = (
    <Link to="/products" className="inline-flex items-center gap-1 hover:text-ink">
      <ArrowLeft className="size-3" /> {t('title')}
    </Link>
  );
  if (isLoading) return <PageLoader />;
  if (isError || !data) return <EmptyState title={t('compare.error')} description={t('compare.min')} />;

  const value = (p: CompareProduct, d: AttributeDefinition) => {
    const a = p.attributes.find((x) => x.definitionId === d.id);
    if (!a) return '—';
    if (a.valueBoolean !== null) return a.valueBoolean ? t('common:yes') : t('common:no');
    if (a.valueNumber !== null) return `${f.number(a.valueNumber)}${d.unit ? ` ${d.unit}` : ''}`;
    return d.dataType === 'SELECT' ? optionLabel(a.valueText ?? '') : (a.valueText ?? '—');
  };

  const rows: { label: string; cells: React.ReactNode[] }[] = [
    { label: t('fields.brand'), cells: data.products.map((p) => p.brand?.name ?? '—') },
    { label: t('fields.model'), cells: data.products.map((p) => p.model ?? '—') },
    { label: t('fields.category'), cells: data.products.map((p) => categoryName(p.category, i18n.language)) },
    { label: t('fields.retailPrice'), cells: data.products.map((p) => <span className="font-semibold">{f.money(p.discountPrice ?? p.retailPrice)}</span>) },
    { label: t('fields.available'), cells: data.products.map((p) => <StockBadge available={p.available} minStock={p.minStock} />) },
    { label: t('fields.warrantyMonths'), cells: data.products.map((p) => (p.warrantyMonths !== null ? t('detail.months', { count: p.warrantyMonths }) : '—')) },
    { label: t('fields.dimensions'), cells: data.products.map((p) => (p.widthMm ? `${p.widthMm} × ${p.heightMm ?? '—'} × ${p.depthMm ?? '—'} mm` : '—')) },
    ...data.definitions.map((d) => ({ label: attributeLabel(d, i18n.language), cells: data.products.map((p) => value(p, d)) })),
  ];

  return (
    <>
      <PageHeader breadcrumb={back} title={t('compare.title')} description={t('compare.subtitle')} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-48 border-b border-line" />
              {data.products.map((p) => (
                <th key={p.id} className="border-b border-l border-line p-4 text-left align-top font-normal">
                  <ProductThumb url={p.images[0]?.url} alt={p.name} className="mb-2 size-20" />
                  <Link to={`/products/${p.id}`} className="font-semibold text-ink hover:text-brand-600">
                    {p.name}
                  </Link>
                  <p className="font-mono text-xs text-ink-3">{p.sku}</p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const texts = r.cells.map((c) => (typeof c === 'string' ? c : null));
              const differs = texts.every((x) => x !== null) && new Set(texts).size > 1;
              return (
                <tr key={r.label} className={differs ? 'bg-brand-50/40' : ''}>
                  <th className="border-b border-line px-4 py-2.5 text-left text-xs font-medium text-ink-2">{r.label}</th>
                  {r.cells.map((c, i) => (
                    <td key={i} className="border-b border-l border-line px-4 py-2.5 text-ink">
                      {c}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-ink-3">{t('compare.differenceHint')}</p>
    </>
  );
}
