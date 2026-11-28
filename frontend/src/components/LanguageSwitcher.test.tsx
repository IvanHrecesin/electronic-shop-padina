import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { useAuth } from '@/hooks/useAuth';
import { LanguageSwitcher } from './LanguageSwitcher';

describe('LanguageSwitcher', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('sr');
    useAuth.getState().clear();
  });

  it('switches the interface language and remembers it locally', async () => {
    render(<LanguageSwitcher />);
    expect(screen.getByRole('button', { name: 'sr' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'en' }));
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem('padina.language')).toBe('en');
    expect(screen.getByRole('button', { name: 'en' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves the preference on the server for a signed-in user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ language: 'en' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    useAuth.getState().setSession('token', {
      id: 'u1', email: 'a@b.c', firstName: 'A', lastName: 'B', phone: null, language: 'sr', lastLoginAt: null,
      company: { id: 'c', name: 'Electronic Shop Padina', logoUrl: null }, roles: [], permissions: [], locations: [],
    });
    render(<LanguageSwitcher />);
    await userEvent.click(screen.getByRole('button', { name: 'en' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me/preferences', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ language: 'en' }) }));
    expect(useAuth.getState().user?.language).toBe('en');
    vi.unstubAllGlobals();
  });
});
