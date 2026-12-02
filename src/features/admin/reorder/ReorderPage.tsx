import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, EmptyState, Field, QueryView, Select, Skeleton, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { useIsAdmin } from '../AdminLayout';
import { useAdminQuery } from '../api';
import { AdminPage, Pill } from '../ui';

/** Sizes running low, fastest to run out first, with a suggested quantity to order. */

export interface ReorderItem {
  variantId: string;
  productId: string;
  name: string;
  slug: string;
  brand: string | null;
  size: string;
  sku: string;
  available: number;
  sold: number;
  perDay: number;
  daysLeft: number | null;
  suggested: number;
}
interface ReorderData {
  items: ReorderItem[];
  threshold: number;
  days: number;
  cover: number;
  branch: string | null;
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');

/** How urgent a size is, as a word and a colour (never colour alone). */
export function urgency(i: Pick<ReorderItem, 'available' | 'daysLeft' | 'sold'>): { label: string; tone: 'bad' | 'warn' | 'neutral' } {
  if (i.available === 0) return { label: i.sold > 0 ? 'Sold out, selling' : 'Sold out', tone: 'bad' };
  if (i.daysLeft !== null && i.daysLeft <= 7) return { label: `${i.daysLeft} day${i.daysLeft === 1 ? '' : 's'} left`, tone: 'bad' };
  if (i.daysLeft !== null && i.daysLeft <= 21) return { label: `${i.daysLeft} days left`, tone: 'warn' };
  return { label: i.sold > 0 ? 'Low' : 'Low, not selling', tone: 'neutral' };
}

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
  const data = useAdminQuery<ReorderData>(['reorder'], '/v1/admin/stock/reorder', query, { keepPrevious: true });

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
          <Download aria-hidden className="size-4" /> Download order list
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
        {(d) => (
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
                {d.items.map((i) => {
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
                        <Link to={`/admin/stock?q=${encodeURIComponent(i.sku)}`} className="whitespace-nowrap text-sm font-semibold underline underline-offset-4">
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
      </QueryView>
    </AdminPage>
  );
}
