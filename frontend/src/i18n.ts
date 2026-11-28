import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Eagerly bundle every namespace for both languages (small JSON files).
const modules = import.meta.glob('./locales/*/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>;

export const LANGUAGES = ['sr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const NAMESPACES = ['common', 'dashboard', 'pos', 'products', 'inventory', 'customers', 'warranties', 'deliveries', 'service', 'finance', 'reports', 'settings', 'suppliers'] as const;

const resources: Record<string, Record<string, Record<string, unknown>>> = {};
for (const [path, data] of Object.entries(modules)) {
  const [, lang, ns] = path.match(/\.\/locales\/(\w+)\/(\w+)\.json$/)!;
  (resources[lang] ??= {})[ns] = data;
}

const STORAGE_KEY = 'padina.language';

export function storedLanguage(): Language {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'sr' || v === 'en') return v;
  } catch {
    /* storage unavailable */
  }
  return 'sr';
}

export function rememberLanguage(lang: Language) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage unavailable */
  }
}

void i18n.use(initReactI18next).init({
  resources,
  lng: storedLanguage(),
  fallbackLng: 'sr',
  supportedLngs: LANGUAGES,
  ns: NAMESPACES,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnNull: false,
});

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng === 'sr' ? 'sr-Latn' : 'en';
});

/** Translates an API error key such as "products.skuExists" or "auth.forbidden:x". */
export function apiErrorMessage(key: string | undefined): string {
  const clean = (key ?? 'errors.internal').split(':')[0];
  return i18n.t(`common:apiErrors.${clean}`, { defaultValue: i18n.t('common:apiErrors.errors.internal') });
}

export default i18n;
