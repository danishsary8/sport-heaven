import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, EmptyState, Field, QueryView, Select, Skeleton, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { useIsAdmin } from '../AdminLayout.helpers';
import { useAdminQuery } from '../api';
import { AdminPage, Pill } from '../ui';
import { runsOutThisWeek, urgency, type ReorderItem } from './ReorderPage.helpers';

/** Sizes running low, fastest to run out first, with a suggested quantity to order. */

interface ReorderData {
  items: ReorderItem[];
  threshold: number;
  days: number;
  cover: number;
  branch: string | null;
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');

export function ReorderPage() {
  const toast = useToast();
  const admin = useIsAdmin();
  const branches = useBranches();
  const [branch, setBranch] = useState('');
  const [days, setDays] = useState('30');
  const [cover, setCover] = useState('30');
  const [threshold, setThreshold] = useState('');
  const [downloading, setDownloading] = useState(false);
  const query = { branch: branch || undefined, days, cover, threshold: threshold || undefined };
  const data = useAdminQuery<ReorderData>(['reorder'], '/v1/admin/stock/reorder', query);

  const download = async () => {
    setDownloading(true);
    try {
      const text = await apiFetch<string>('/v1/admin/stock/reorder', { as: 'text', query: { ...query, format: 'csv' } });
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `sport-heaven-reorder-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AdminPage
      title="Reorder"
      description={data.data ? `Sizes with ${data.data.threshold} or fewer left to sell${data.data.branch ? ` at ${data.data.branch}` : ' across all stores'}. Suggested amounts cover the next ${data.data.cover} days of sales.` : undefined}
      actions={
        <Button size="sm" variant="secondary" loading={downloading} onClick={() => void download()}>
          <Download aria-hidden className="size-4" /> Download full order list
        </Button>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        {admin && (
          <Select label="Store" value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">All stores</option>
            {(branches.data?.branches ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.shortName}
              </option>
            ))}
          </Select>
        )}
        <Select label="Sales speed from the last" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="14">14 days</option>
          <option value="30">30 days</option>
          <option value="60">60 days</option>
          <option value="90">90 days</option>
        </Select>
        <Select label="Order enough for" value={cover} onChange={(e) => setCover(e.target.value)}>
          <option value="14">2 weeks</option>
          <option value="30">1 month</option>
          <option value="60">2 months</option>
          <option value="90">3 months</option>
        </Select>
        <Field label="Low when at or under" type="number" min={0} max={100} inputMode="numeric" value={threshold} placeholder={String(data.data?.threshold ?? 2)} onChange={(e) => setThreshold(e.target.value)} className="w-40" />
      </div>
      <QueryView query={data} skeleton={<Skeleton className="h-96 w-full" />} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="Nothing to reorder" body="Every size is above the low-stock line." />}>
        {(d) => <Priorities data={d} branch={branch} />}
      </QueryView>
    </AdminPage>
  );
}

const filters = {
  'All sizes': () => true,
  'Sold out': (item: ReorderItem) => item.available === 0,
  'Up to 7 days left': runsOutThisWeek,
  'No recent sales': (item: ReorderItem) => item.sold === 0,
};

function Priorities({ data: d, branch }: { data: ReorderData; branch: string }) {
  const [filter, setFilter] = useState<keyof typeof filters>('All sizes');
  const visible = d.items.filter(filters[filter]);
  return (
    <>
      <div role="group" aria-label="Restock priorities" className="flex flex-wrap gap-2">
        {(Object.keys(filters) as Array<keyof typeof filters>).map((label) => (
          <button
            type="button"
            key={label}
            aria-pressed={filter === label}
            className="rounded-lg border border-stone px-3 py-2 text-sm font-semibold aria-pressed:bg-obsidian aria-pressed:text-paper"
            onClick={() => setFilter(label)}
          >
            {label} ({d.items.filter(filters[label]).length})
          </button>
        ))}
      </div>
      <p role="status" className="text-sm text-graphite">
        {visible.length ? `${visible.reduce((sum, item) => sum + item.suggested, 0)} units suggested for the sizes shown` : 'No sizes match this priority.'}
      </p>
      {visible.length > 0 && (
        <div className="overflow-x-auto rounded-[8px] border border-stone">
          <table className="w-full min-w-[720px] text-[15px]">
            <thead className="bg-chalk text-left text-sm text-graphite">
              <tr>
                <th className="px-3 py-2 font-semibold">Product</th>
                <th className="px-3 py-2 font-semibold">Size</th>
                <th className="px-3 py-2 text-right font-semibold">Left</th>
                <th className="px-3 py-2 text-right font-semibold">Sold ({d.days}d)</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 text-right font-semibold">Order</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone">
              {visible.map((i) => {
                const u = urgency(i);
                return (
                  <tr key={i.variantId} aria-label={`${i.name} ${i.size}`}>
                    <td className="px-3 py-2">
                      <span className="block font-semibold">{i.name}</span>
                      <span className="block font-mono text-xs text-graphite">
                        {i.brand ? `${i.brand} · ` : ''}
                        {i.sku}
                      </span>
                    </td>
                    <td className="px-3 py-2">{i.size}</td>
                    <td className={cx('px-3 py-2 text-right font-semibold tabular', i.available === 0 && 'text-vermilion')}>{i.available}</td>
                    <td className="px-3 py-2 text-right tabular">{i.sold}</td>
                    <td className="px-3 py-2">
                      <Pill tone={u.tone}>{u.label}</Pill>
                    </td>
                    <td className="px-3 py-2 text-right font-display text-xl font-bold tabular">{i.suggested}</td>
                    <td className="px-3 py-2 text-right">
                      <Link to={`/admin/stock?q=${encodeURIComponent(i.sku)}${branch ? `&branch=${encodeURIComponent(branch)}` : ''}`} className="whitespace-nowrap text-sm font-semibold underline underline-offset-4">
                        Restock
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
