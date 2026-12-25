import { createContext, useContext } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { siteText } from '../text/site';

export const SiteContext = createContext(null);
/** { shops, venues, market, error, now } — loaded once by App. */
export const useSite = () => useContext(SiteContext);

export const LOCALES = { en: 'en-GB', th: 'th-TH', zh: 'zh-CN', ko: 'ko-KR' };

export function useText() {
  const { language, setLanguage } = useLanguage();
  const locale = LOCALES[language] || LOCALES.en;
  return {
    language, setLanguage, locale, text: siteText[language] || siteText.en,
    num: (value) => Number(value).toLocaleString(locale),
    day: (value) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }),
    /** "3 hours ago" while that helps, then the date. */
    ago: (value, now = Date.now()) => {
      const minutes = Math.round((now - new Date(value)) / 60_000);
      const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      if (minutes < 60) return relative.format(-Math.max(minutes, 0), 'minute');
      if (minutes < 60 * 36) return relative.format(-Math.round(minutes / 60), 'hour');
      if (minutes < 60 * 24 * 10) return relative.format(-Math.round(minutes / 1440), 'day');
      return new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
    },
  };
}
