import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { rememberLanguage, type Language } from '@/i18n';
import { api } from '@/services/api';
import { cn } from './ui/utils';

/**
 * Changes only the interface language. Stored per user on the server and
 * locally for the login screen. Never touches fiscal, legal or financial data.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { i18n, t } = useTranslation();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);

  const change = async (lang: Language) => {
    if (lang === i18n.language) return;
    await i18n.changeLanguage(lang);
    rememberLanguage(lang);
    if (user) {
      setUser({ ...user, language: lang });
      await api.patch('/auth/me/preferences', { language: lang }).catch(() => undefined);
    }
  };

  return (
    <div role="group" aria-label={t('language.label')} className={cn('inline-flex items-center rounded-lg border border-line bg-white p-0.5', className)}>
      <Languages className="mx-1.5 size-4 text-ink-3" aria-hidden />
      {(['sr', 'en'] as const).map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => void change(lang)}
          aria-pressed={i18n.language === lang}
          title={t(`language.${lang}`)}
          className={cn(
            'rounded-md px-2 py-1 text-xs font-semibold uppercase transition-colors',
            i18n.language === lang ? 'bg-navy-900 text-white' : 'text-ink-2 hover:text-ink',
          )}
        >
          {lang}
        </button>
      ))}
    </div>
  );
}
