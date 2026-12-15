import type { Dict } from './dict.en';
import type { Lang } from './types';

export const STORAGE_KEY = 'sc.lang';

/**
 * Khmer copy is loaded on demand: English readers never download it (it is a large share of the first
 * page's JavaScript). main.tsx loads it before the first render when Khmer is the saved choice, so
 * Khmer readers don't see English first.
 */
let khmer: typeof import('./dict.km') | undefined;
let kmLoading: Promise<void> | undefined;

export function khmerDict(): Dict | null {
  return khmer?.km ?? null;
}

export function khmerApiMessage(code: string, original: string): string {
  return khmer?.khmerApiMessage(code, original) ?? original;
}

export function loadLang(lang: Lang): Promise<void> {
  if (lang !== 'km' || khmer) return Promise.resolve();
  kmLoading ??= import('./dict.km').then((m) => {
    khmer = m;
  });
  return kmLoading;
}

/** The saved language, if any (shared with main.tsx). */
export function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'en' || v === 'km' ? v : null;
  } catch {
    return null;
  }
}

export function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
