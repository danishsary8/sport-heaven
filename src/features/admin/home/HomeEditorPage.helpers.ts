export type SectionType = 'hero' | 'product_rail' | 'category_grid' | 'brand_row';

export interface AdminSection {
  id: string;
  type: SectionType;
  payload: Record<string, unknown>;
  sort: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }).format(new Date(iso));

/** Live, off, waiting for its start, or past its end. */
export function sectionStatus(s: Pick<AdminSection, 'active' | 'startsAt' | 'endsAt'>, now = Date.now()): { label: string; tone: 'good' | 'neutral' | 'info' | 'warn' } {
  if (!s.active) return { label: 'Off', tone: 'neutral' };
  if (s.startsAt && new Date(s.startsAt).getTime() > now) return { label: `Starts ${shortDate(s.startsAt)}`, tone: 'info' };
  if (s.endsAt && new Date(s.endsAt).getTime() <= now) return { label: 'Ended', tone: 'warn' };
  return { label: s.endsAt ? `Live until ${shortDate(s.endsAt)}` : 'Live', tone: 'good' };
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
