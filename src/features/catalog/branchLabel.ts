import type { Lang } from '../../lib/i18n';
import type { Branch } from './api';

/** The directory supplies translated short names. Keep the official name as a fallback. */
export function branchLabel(lang: Lang, official: string, branch?: Branch) {
  const local = branch?.shortName?.trim();
  return lang === 'km' && local && /[\u1780-\u17ff]/.test(local)
    ? (local.startsWith('សាខា') ? local : `សាខា${local}`)
    : official.trim();
}
