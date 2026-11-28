import { ScanBarcode, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Input } from '@/components/ui/form';
import { Badge } from '@/components/ui/misc';
import { cn } from '@/components/ui/utils';
import { useFormat } from '@/hooks/useFormat';
import { api, ApiError, type Paginated } from '@/services/api';
import type { ProductListItem } from '@/services/catalog';
import type { ReceiptStatus } from '@/services/inventory';

export function ReceiptStatusBadge({ status }: { status: ReceiptStatus }) {
  const { t } = useTranslation('inventory');
  return <Badge tone={status === 'POSTED' ? 'success' : status === 'DRAFT' ? 'warning' : 'neutral'}>{t(`receiptStatus.${status}`)}</Badge>;
}

export function SerialStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const tone = status === 'IN_STOCK' ? 'success' : status === 'RESERVED' || status === 'AWAITING_DELIVERY' || status === 'IN_SERVICE' ? 'warning' : status === 'WRITTEN_OFF' ? 'danger' : 'neutral';
  return <Badge tone={tone}>{t(`serialStatus.${status}`)}</Badge>;
}

/**
 * Product search with keyboard navigation. A barcode scanner (types + Enter)
 * resolves an exact EAN/SKU match immediately.
 */
export function ProductPicker({ onPick, autoFocus }: { onPick: (p: ProductListItem) => void; autoFocus?: boolean }) {
  const { t } = useTranslation('inventory');
  const f = useFormat();
  const [text, setText] = useState('');
  const [results, setResults] = useState<ProductListItem[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const h = setTimeout(async () => {
      const res = await api.get<Paginated<ProductListItem>>('/products', { search: q, pageSize: 8 }).catch(() => null);
      setResults(res?.items ?? []);
      setActive(0);
      setOpen(true);
    }, 200);
    return () => clearTimeout(h);
  }, [text]);

  const pick = (p: ProductListItem) => {
    onPick(p);
    setText('');
    setResults([]);
    setOpen(false);
    ref.current?.focus();
  };

  const onEnter = async () => {
    const code = text.trim();
    if (open && results[active]) return pick(results[active]);
    if (!code) return;
    // Clear immediately so rapid consecutive scans are never overwritten by a pending lookup.
    setText('');
    setResults([]);
    setOpen(false);
    try {
      const res = await api.get<{ product: ProductListItem }>('/products/lookup', { code });
      onPick(res.product);
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 404 ? t('picker.notFound', { code }) : t('common:apiErrors.errors.internal'));
    }
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      <Input
        ref={ref}
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => results.length && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); void onEnter(); }
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder={t('picker.placeholder')}
        aria-label={t('picker.placeholder')}
        role="combobox"
        aria-expanded={open}
        aria-controls="product-picker-list"
        className="h-10 pl-9 pr-9"
      />
      <ScanBarcode className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      {open && results.length > 0 && (
        <ul id="product-picker-list" role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg">
          {results.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }}
              onMouseEnter={() => setActive(i)}
              className={cn('flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm', i === active && 'bg-brand-50')}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-ink-3">{p.sku}{p.model ? ` · ${p.model}` : ''}{p.ean ? ` · ${p.ean}` : ''}</span>
              </span>
              <span className="shrink-0 text-right text-xs text-ink-2">
                {p.trackSerial && <Badge className="mb-0.5">{t('picker.serial')}</Badge>}
                <span className="block">{t('picker.stock', { count: p.available })} · {f.money(p.retailPrice)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
