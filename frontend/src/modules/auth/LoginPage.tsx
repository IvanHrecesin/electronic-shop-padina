import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { useAuth, type CurrentUser } from '@/hooks/useAuth';
import { apiErrorMessage } from '@/i18n';
import { api, ApiError } from '@/services/api';

const schema = z.object({
  email: z.string().trim().min(1, 'validation.required').email('validation.email'),
  password: z.string().min(1, 'validation.required'),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { t } = useTranslation();
  const user = useAuth((s) => s.user);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      const res = await api.post<{ accessToken: string; user: CurrentUser }>('/auth/login', values);
      setSession(res.accessToken, res.user);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (e) {
      setError(apiErrorMessage(e instanceof ApiError ? e.message : 'errors.network'));
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-900 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(43,116,228,0.35),transparent_55%),radial-gradient(circle_at_80%_90%,rgba(43,116,228,0.2),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo inverted />
          <div className="max-w-md">
            <h2 className="text-3xl font-semibold leading-tight text-white">{t('login.heroTitle')}</h2>
            <p className="mt-4 text-base text-white/65">{t('login.heroText')}</p>
            <ul className="mt-8 grid grid-cols-2 gap-3 text-sm text-white/75">
              {(['pos', 'fiscal', 'serials', 'warranty'] as const).map((k) => (
                <li key={k} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                  {t(`login.features.${k}`)}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-white/35">© Electronic Shop Padina</p>
        </div>
      </div>

      <div className="flex flex-col bg-white">
        <div className="flex justify-end p-4">
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">
            <Logo className="mb-8 lg:hidden" />
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('login.title')}</h1>
            <p className="mt-1 text-sm text-ink-2">{t('login.subtitle')}</p>

            <form className="mt-8 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Field label={t('login.email')} htmlFor="email" error={formState.errors.email && t(formState.errors.email.message!)}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                  <Input id="email" type="email" autoComplete="username" className="h-10 pl-9" aria-invalid={!!formState.errors.email} {...register('email')} />
                </div>
              </Field>
              <Field label={t('login.password')} htmlFor="password" error={formState.errors.password && t(formState.errors.password.message!)}>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                  <Input id="password" type="password" autoComplete="current-password" className="h-10 pl-9" aria-invalid={!!formState.errors.password} {...register('password')} />
                </div>
              </Field>
              {error && (
                <div role="alert" className="rounded-lg border border-danger-600/20 bg-danger-50 px-3 py-2 text-sm text-danger-700">
                  {error}
                </div>
              )}
              <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
                {t('login.submit')}
              </Button>
            </form>
            <p className="mt-6 text-xs text-ink-3">{t('login.securityNote')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
