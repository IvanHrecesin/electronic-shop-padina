import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, KeyRound, LogOut, Menu, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger } from '@/components/ui/dialog';
import { cn } from '@/components/ui/utils';
import { hasPermission, useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { NAV_GROUPS, NAVIGATION } from './navigation';

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const user = useAuth((s) => s.user);
  const items = NAVIGATION.filter((i) => i.permissions.some((p) => hasPermission(user, p)));

  return (
    <nav className="flex h-full flex-col bg-navy-900 text-navy-100" aria-label={t('nav.label')}>
      <div className="flex h-16 items-center border-b border-white/5 px-5">
        <Logo logoUrl={user?.company.logoUrl} inverted />
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (!groupItems.length) return null;
          return (
            <div key={group}>
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/35">{t(`nav.groups.${group}`)}</div>
              <ul className="space-y-0.5">
                {groupItems.map((item) => (
                  <li key={item.key}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-white/70 hover:bg-white/5 hover:text-white',
                        )
                      }
                    >
                      <item.icon className="size-[18px] shrink-0" />
                      <span className="flex-1 truncate">{t(`nav.${item.key}`)}</span>
                      {item.phase && (
                        <span className="rounded bg-white/8 px-1.5 py-px text-[10px] font-semibold text-white/45" title={t('planned.badgeTitle', { phase: item.phase })}>
                          F{item.phase}
                        </span>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="border-t border-white/5 px-5 py-3 text-[11px] text-white/35">v0.1.0 · {user?.company.name}</div>
    </nav>
  );
}

function UserMenu() {
  const { t } = useTranslation();
  const user = useAuth((s) => s.user)!;
  const clear = useAuth((s) => s.clear);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    clear();
    qc.clear();
    navigate('/login', { replace: true });
  };

  const initials = `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase();
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button type="button" className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-canvas">
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{initials}</span>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-medium text-ink">
              {user.firstName} {user.lastName}
            </span>
            <span className="block text-xs text-ink-3">{user.roles.map((r) => t(`roles.${r.code}`, { defaultValue: r.name })).join(', ')}</span>
          </span>
          <ChevronDown className="size-4 text-ink-3" />
        </button>
      </DropdownTrigger>
      <DropdownContent>
        <DropdownLabel>{user.email}</DropdownLabel>
        <DropdownSeparator />
        <DropdownItem onSelect={() => navigate('/settings?tab=account')}>
          <KeyRound /> {t('header.account')}
        </DropdownItem>
        <DropdownItem onSelect={() => void logout()} danger>
          <LogOut /> {t('header.logout')}
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}

function GlobalSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  return (
    <form
      className="relative hidden w-full max-w-md sm:block"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) navigate(`/products?search=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('header.search')}
        aria-label={t('header.search')}
        className="h-9 w-full rounded-lg border border-line bg-canvas/70 pl-9 pr-3 text-sm placeholder:text-ink-3 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      />
    </form>
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useTranslation();

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 w-64">
          <Sidebar />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-xl">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <Button variant="ghost" size="icon" className="absolute right-2 top-3 text-white hover:bg-white/10" onClick={() => setMobileOpen(false)} aria-label={t('actions.close')}>
              <X />
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t('nav.open')}>
            <Menu />
          </Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-3">
            <LanguageSwitcher />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
