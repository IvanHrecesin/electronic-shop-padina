import { FileQuestion, ShieldX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/misc';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <Card>
      <EmptyState icon={<FileQuestion />} title={t('errorsPage.notFound')} description={t('errorsPage.notFoundText')} action={<Link to="/" className={buttonVariants()}>{t('errorsPage.home')}</Link>} />
    </Card>
  );
}

export function ForbiddenPage() {
  const { t } = useTranslation();
  return (
    <Card>
      <EmptyState icon={<ShieldX />} title={t('errorsPage.forbidden')} description={t('errorsPage.forbiddenText')} action={<Link to="/" className={buttonVariants({ variant: 'secondary' })}>{t('errorsPage.home')}</Link>} />
    </Card>
  );
}
