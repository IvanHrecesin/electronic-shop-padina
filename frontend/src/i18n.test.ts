import { describe, expect, it } from 'vitest';
import i18n, { apiErrorMessage, NAMESPACES } from './i18n';

const files = import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>;

/** Flattens nested keys and drops i18next plural suffixes (languages have different plural forms). */
function keys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) return keys(v as Record<string, unknown>, key);
    return [key.replace(/_(zero|one|two|few|many|other)$/, '')];
  });
}

describe('translations', () => {
  it.each(NAMESPACES)('namespace "%s" exists in Serbian and English with identical keys', (ns) => {
    const sr = files[`./locales/sr/${ns}.json`];
    const en = files[`./locales/en/${ns}.json`];
    expect(sr, `missing sr/${ns}.json`).toBeDefined();
    expect(en, `missing en/${ns}.json`).toBeDefined();
    expect([...new Set(keys(sr))].sort()).toEqual([...new Set(keys(en))].sort());
  });

  it('has no empty strings', () => {
    for (const [path, data] of Object.entries(files)) {
      const empty = JSON.stringify(data).match(/:""/g);
      expect(empty, path).toBeNull();
    }
  });

  it('defaults to Serbian', () => {
    expect(i18n.options.fallbackLng).toEqual(['sr']);
    expect(i18n.language).toBe('sr');
  });

  it('uses Serbian plural forms', async () => {
    await i18n.changeLanguage('sr');
    expect(i18n.t('dashboard:kpi.units', { count: 1 })).toBe('1 komad');
    expect(i18n.t('dashboard:kpi.units', { count: 3 })).toBe('3 komada');
    expect(i18n.t('dashboard:kpi.units', { count: 5 })).toBe('5 komada');
    expect(i18n.t('products:detail.months', { count: 24 })).toBe('24 meseca');
    expect(i18n.t('products:detail.months', { count: 12 })).toBe('12 meseci');
  });

  it('translates API error keys and falls back for unknown ones', async () => {
    await i18n.changeLanguage('en');
    expect(apiErrorMessage('products.skuExists')).toBe('The SKU is already in use.');
    expect(apiErrorMessage('auth.forbidden:products.create')).toBe('You do not have permission for this action.');
    expect(apiErrorMessage('something.unknown')).toBe('A server error occurred. Please try again.');
    await i18n.changeLanguage('sr');
    expect(apiErrorMessage('products.skuExists')).toBe('Šifra (SKU) je već u upotrebi.');
  });
});
