import { CheckCircle2, Construction } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, PageHeader } from '@/components/ui/misc';
import { Card, CardBody } from '@/components/ui/card';
import type { NavItem } from '@/layouts/navigation';

/**
 * Honest status page for modules scheduled for a later development phase.
 * It is explicitly NOT presented as a finished module and has no fake actions.
 */
export function PlannedModulePage({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const scope = t(`planned.scope.${item.key}`, { returnObjects: true }) as string[] | string;
  const list = Array.isArray(scope) ? scope : [];
  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {t(`nav.${item.key}`)}
            <Badge tone="warning">{t('planned.badge', { phase: item.phase })}</Badge>
          </span>
        }
        description={t('planned.description')}
      />
      <Card className="max-w-3xl">
        <CardBody className="flex gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning-600">
            <Construction className="size-5" />
          </div>
          <div>
            <h2 className="font-semibold text-ink">{t('planned.title', { phase: item.phase })}</h2>
            <p className="mt-1 text-sm text-ink-2">{t('planned.text')}</p>
            {list.length > 0 && (
              <>
                <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-3">{t('planned.scopeTitle')}</h3>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {list.map((s) => (
                    <li key={s} className="flex items-start gap-2 text-sm text-ink">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ink-3" />
                      {s}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-5 text-xs text-ink-3">{t('planned.dataNote')}</p>
          </div>
        </CardBody>
      </Card>
    </>
  );
}
