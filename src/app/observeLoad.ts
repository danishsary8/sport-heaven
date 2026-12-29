import type { QueryClient } from '@tanstack/react-query';
import { buildUrl } from '../lib/api';

type Sample = { page: string; lang: string; ms: number; retries: number; failed: boolean };

function report(sample: Sample) {
  void fetch(buildUrl('/v1/storefront/load'), {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sample),
  }).catch(() => {});
}

// One anonymous catalog outcome per page load. Never include URLs, query text or user IDs.
export function observeLoad(client: QueryClient, send = report) {
  let retries = 0;
  const stop = client.getQueryCache().subscribe(event => {
    if (event.type !== 'updated') return;
    const [scope, page, third, fourth] = event.query.queryKey;
    if (scope !== 'catalog' || (page !== 'home' && page !== 'product' && page !== 'products')) return;
    const action = event.action.type;
    if (action === 'failed') retries++;
    if (action !== 'success' && (action !== 'error' || event.query.state.status !== 'error')) return;
    stop();
    const lang = (page === 'home' ? third : fourth) === 'km' ? 'km' : 'en';
    send({ page, lang, ms: Math.min(600000, Math.round(performance.now())), retries: Math.min(20, retries), failed: action === 'error' });
  });
  return stop;
}
