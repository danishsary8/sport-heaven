export const METHOD: Record<string, string> = { aba_khqr: 'ABA KHQR', card: 'Card', acleda: 'ACLEDA', wing: 'Wing', cash_on_pickup: 'Cash on pickup' };

/** "pending_payment" → "Pending payment" */
export const human = (s: string) => {
  const t = s.replaceAll('_', ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Accepts ISO strings and Postgres text timestamps ("2026-11-26 15:38:53.88+00"). */
export const parseTs = (s: string) => new Date(s.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));

export const dateTime = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }).format(parseTs(iso));

export const methodName = (m: string) => METHOD[m] ?? human(m);
