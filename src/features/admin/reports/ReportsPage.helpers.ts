export type Preset = 'today' | '7d' | '30d' | 'month' | 'lastMonth' | 'year' | 'custom';

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Phnom Penh calendar day as YYYY-MM-DD. */
export const ppDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(d);

export const PRESETS: [Preset, string][] = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['month', 'This month'],
  ['lastMonth', 'Last month'],
  ['year', 'This year'],
  ['custom', 'Custom'],
];

/** The date range a preset stands for, in Phnom Penh days. */
export function presetRange(p: Exclude<Preset, 'custom'>, now = new Date()): { from: string; to: string } {
  const today = ppDay(now);
  const [y, m] = today.split('-').map(Number) as [number, number];
  const pad = (n: number) => String(n).padStart(2, '0');
  switch (p) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case 'month':
      return { from: `${y}-${pad(m)}-01`, to: today };
    case 'lastMonth': {
      const first = `${m === 1 ? y - 1 : y}-${pad(m === 1 ? 12 : m - 1)}-01`;
      return { from: first, to: addDays(`${y}-${pad(m)}-01`, -1) };
    }
    case 'year':
      return { from: `${y}-01-01`, to: today };
  }
}

/** Match the API's inclusive limit using UTC dates so daylight saving cannot change the day count. */
export function reportRangeError({ from, to }: { from: string; to: string }): string | null {
  if (!from || !to) return 'Choose both dates';
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (!Number.isInteger(days)) return 'Choose valid dates';
  if (days < 1) return 'End date must be on or after the start date';
  return days > 366 ? 'Choose at most 366 days including both dates' : null;
}
