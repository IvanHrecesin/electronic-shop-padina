import { cn } from './ui/utils';

/** Logo placeholder - replace by uploading a company logo in Settings. */
export function Logo({ logoUrl, compact, className, inverted }: { logoUrl?: string | null; compact?: boolean; className?: string; inverted?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      {logoUrl ? (
        <img src={logoUrl} alt="Electronic Shop Padina" className="size-9 rounded-lg bg-white object-contain p-0.5" />
      ) : (
        <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden>
          <rect width="32" height="32" rx="8" fill="#1d5fd1" />
          <path d="M10 8h8.5a5.5 5.5 0 0 1 0 11H14v5h-4z" fill="#fff" />
          <circle cx="18" cy="13.5" r="2" fill="#1d5fd1" />
          <rect x="20" y="21" width="4" height="3" rx="1" fill="#7fb0ff" />
        </svg>
      )}
      {!compact && (
        <div className="leading-tight">
          <div className={cn('text-[15px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-ink')}>Padina</div>
          <div className={cn('text-[11px] font-medium uppercase tracking-[0.12em]', inverted ? 'text-brand-200' : 'text-ink-3')}>Electronic Shop</div>
        </div>
      )}
    </div>
  );
}
