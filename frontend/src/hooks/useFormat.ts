import { useTranslation } from 'react-i18next';

const TZ = 'Europe/Belgrade';
const localeOf = (lang: string) => (lang === 'en' ? 'en-GB' : 'sr-Latn-RS');

type Numeric = number | string | null | undefined;

export function toNumber(v: Numeric): number {
  if (v === null || v === undefined || v === '') return 0;
  return typeof v === 'number' ? v : Number(v);
}

/** Display formatting only - never used for fiscal or financial calculations. */
export function formatters(lang: string) {
  const locale = localeOf(lang);
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'RSD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const moneyShort = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const date = new Intl.DateTimeFormat(locale, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
  const dateTime = new Intl.DateTimeFormat(locale, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const month = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', year: '2-digit' });
  const day = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  return {
    money: (v: Numeric) => (v === null || v === undefined ? '—' : money.format(toNumber(v))),
    moneyShort: (v: Numeric) => moneyShort.format(toNumber(v)),
    number: (v: Numeric) => (v === null || v === undefined ? '—' : number.format(toNumber(v))),
    date: (v: string | Date | null | undefined) => (v ? date.format(new Date(v)) : '—'),
    dateTime: (v: string | Date | null | undefined) => (v ? dateTime.format(new Date(v)) : '—'),
    /** "2026-11" -> "nov 26" */
    monthLabel: (ym: string) => month.format(new Date(`${ym}-01T00:00:00Z`)),
    /** "2026-11-28" -> "28. nov" */
    dayLabel: (ymd: string) => day.format(new Date(`${ymd}T00:00:00Z`)),
  };
}

export function useFormat() {
  const { i18n } = useTranslation();
  return formatters(i18n.language);
}
