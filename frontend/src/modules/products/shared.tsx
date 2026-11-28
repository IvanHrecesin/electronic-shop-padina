import { ImageOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import type { ProductStatus } from '@/services/catalog';

const statusTone: Record<ProductStatus, 'success' | 'neutral' | 'warning' | 'danger'> = {
  ACTIVE: 'success',
  DRAFT: 'neutral',
  INACTIVE: 'warning',
  DISCONTINUED: 'danger',
};

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const { t } = useTranslation('products');
  return <Badge tone={statusTone[status]}>{t(`status.${status}`)}</Badge>;
}

export function ProductThumb({ url, alt, className }: { url: string | null | undefined; alt: string; className?: string }) {
  return (
    <div className={cn('flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white', className)}>
      {url ? <img src={url} alt={alt} className="h-full w-full object-contain" loading="lazy" /> : <ImageOff className="size-4 text-ink-3" />}
    </div>
  );
}

/** Stock indicator: colour + text, never colour alone. */
export function StockBadge({ available, minStock }: { available: number; minStock: number }) {
  const { t } = useTranslation('products');
  if (available <= 0) return <Badge tone="danger">{t('stock.out')}</Badge>;
  if (minStock > 0 && available <= minStock) return <Badge tone="warning">{t('stock.lowCount', { count: available })}</Badge>;
  return <Badge tone="success">{t('stock.inCount', { count: available })}</Badge>;
}

/** Translates SELECT option values that are codes (e.g. "built_in"); other values are shown as-is. */
export function useOptionLabel() {
  const { t } = useTranslation('products');
  return (value: string) => t(`attributeOptions.${value}`, { defaultValue: value });
}
