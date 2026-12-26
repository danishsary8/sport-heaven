import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';

type Row = { page: string; lang: string; visits: number; failures: number; retried: number; p95: number | null };

export function StorefrontLoads() {
  const loads = useQuery({
    queryKey: ['admin', 'storefront-loads'],
    queryFn: () => apiFetch<{ rows: Row[] }>('/v1/admin/system-health/storefront'),
    refetchInterval: 60000,
  });
  return <section className="rounded-xl border border-stone bg-white p-5">
    <h2 className="text-lg font-semibold">Storefront first load</h2>
    <p className="mb-4 text-sm text-graphite">Last hour on this server · Up to 2,000 browser reports · Successful load time includes automatic retries. Unreported visits are excluded.</p>
    {loads.isError ? 'Reports unavailable' : !loads.data?.rows.length ? 'Waiting for reports' :
      <div className="overflow-x-auto"><table className="w-full text-left text-sm tabular-nums">
        <thead><tr>{['Page', 'Language', 'Visits', 'Retried', 'Failed', 'Live data p95'].map(title => <th className="p-2" key={title}>{title}</th>)}</tr></thead>
        <tbody>{loads.data.rows.map(r => <tr key={r.page + r.lang} className="border-t border-stone">
          {[r.page, r.lang.toUpperCase(), r.visits, r.retried, r.failures, r.p95 === null ? '—' : r.p95 + ' ms'].map((v,i) => <td className="p-2" key={i}>{v}</td>)}
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
