import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nContext, type I18nValue } from './context';
import { en } from './dict.en';
import { interpolate, khmerDict, loadLang, STORAGE_KEY, storedLang } from './lang';
import type { Lang } from './types';

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initial ?? storedLang() ?? 'en');
  // Re-render once the Khmer copy arrives (when switching to Khmer for the first time).
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (lang === 'km' && !khmerDict()) void loadLang('km').then(() => setLoaded((n) => n + 1));
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // private mode: the choice lasts for this visit only
    }
  }, []);

  // Module state: setLoaded re-renders once it arrives, and a new km here rebuilds t().
  const km = khmerDict();
  const value = useMemo<I18nValue>(
    // Until the Khmer copy has loaded, English stands in (only on the very first switch to Khmer).
    () => ({ lang, setLang, t: (key, vars) => interpolate((lang === 'km' && km ? km[key] : undefined) ?? en[key], vars) }),
    [lang, setLang, km],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
