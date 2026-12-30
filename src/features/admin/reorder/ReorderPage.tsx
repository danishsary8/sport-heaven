import { AdminRowsSkeleton } from '../AdminSkeletons';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, EmptyState, Field, QueryView, Select, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { useIsAdmin } from '../AdminLayout.helpers';
import { useAdminQuery } from '../api';
import { AdminPage, Pill } from '../ui';
import { runsOutThisWeek, urgency, type ReorderItem } from './ReorderPage.helpers';

/** Sizes running low, fastest to run out first, with a suggested quantity to order. */

interface ReorderData {
  mode?: 'low' | 'forecast';
  items: ReorderItem[];
  counts?: Record<Priority, number>;
  suggestedUnits?: number;
  total?: number;
  pageSize?: number;
  threshold: number;
  days: number;
  lead?: number;
  cover: number;
  branch: string | null;
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');

export function ReorderPage() {
  const toast = useToast();
  const admin = useIsAdmin();
  const branches = useBranches();
  const [branch, setBranch] = useState('');
  const [forecast, setForecast] = useState(false);
  const [days, setDays] = useState('30');
  const [lead, setLead] = useState('0');
  const [cover, setCover] = useState('30');
  const [threshold, setThreshold] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [view, setView] = useState(initialView);
  const query = { mode: forecast ? 'forecast' : undefined, branch: branch || undefined, days, cover, lead: lead === '0' ? undefined : lead, threshold: threshold || undefined };
  const data = useAdminQuery<ReorderData>(['reorder'], '/v1/admin/stock/reorder', {
    ...query, priority: view.request, page: view.page, pageSize: 50,
  });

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
      description={forecast
        ? 'Sizes forecast to fall below your reserve, including those above the low-stock line. Demand assumes the recent sales pace continues. Sizes without net sales are excluded.'
        : data.data ? `Sizes with ${data.data.threshold} or fewer left to sell${data.data.branch ? ` at ${data.data.branch}` : ' across all stores'}. Suggested amounts cover the next ${data.data.cover + (data.data.lead ?? 0)} days of sales.` : undefined}
      actions={
        <Button size="sm" variant="secondary" loading={downloading} onClick={() => void download()}>
          <Download aria-hidden className="size-4" /> {forecast ? 'Download forecast' : 'Download full order list'}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Planning view" value={forecast ? 'forecast' : 'low'} onChange={(e) => { setForecast(e.target.value === 'forecast'); setView(initialView); }}>
          <option value="low">Low stock</option>
          <option value="forecast">Forecast shortages</option>
        </Select>
        {admin && (
          <Select label="Store" value={branch} onChange={(e) => { setBranch(e.target.value); setView(initialView); }}>
            <option value="">All stores</option>
            {(branches.data?.branches ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.shortName}
              </option>
            ))}
          </Select>
        )}
        <Select label="Sales speed from the last" value={days} onChange={(e) => { setDays(e.target.value); setView(initialView); }}>
          <option value="14">14 days</option>
          <option value="30">30 days</option>
          <option value="60">60 days</option>
          <option value="90">90 days</option>
        </Select>
        <Select label="Supplier lead time" value={lead} onChange={(e) => { setLead(e.target.value); setView(initialView); }}>
          <option value="0">Same day</option>
          {[7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}
        </Select>
        <Select label="Order enough for" value={cover} onChange={(e) => { setCover(e.target.value); setView(initialView); }}>
          <option value="14">2 weeks</option>
          <option value="30">1 month</option>
          <option value="60">2 months</option>
          <option value="90">3 months</option>
        </Select>
        <Field label={forecast ? 'Reserve units per size' : 'Low when at or under'} type="number" min={0} max={100} inputMode="numeric" value={threshold} placeholder={String(data.data?.threshold ?? 2)} onChange={(e) => { setThreshold(e.target.value); setView(initialView); }} className="w-40" />
      </div>
      {Number(lead) > 0 && <p className="text-sm">The order covers {lead} days in transit plus {cover} days after delivery. Shortages before delivery may need an earlier shipment.</p>}
      <QueryView query={data} skeleton={<AdminRowsSkeleton />} isEmpty={(d) => (d.counts?.all ?? d.items.length) === 0} empty={<EmptyState title="Nothing to reorder" body={forecast ? 'No projected shortages for sizes with recent sales.' : 'Every size is above the low-stock line.'} />}>
        {(d) => <Priorities data={d} branch={branch} view={view} onChange={setView} />}
      </QueryView>
    </AdminPage>
  );
}

const filters = {
  all: { label: 'All sizes', matches: () => true },
  out: { label: 'Sold out', matches: (item: ReorderItem) => item.available === 0 },
  soon: { label: 'Up to 7 days left', matches: runsOutThisWeek },
  idle: { label: 'No recent sales', matches: (item: ReorderItem) => item.sold === 0 },
};
type Priority = keyof typeof filters;
type View = { filter: Priority; request: Priority; page: number };
const initialView: View = { filter: 'all', request: 'all', page: 1 };

function Priorities({ data: d, branch, view, onChange }: {
  data: ReorderData;
  branch: string;
  view: View;
  onChange: (view: View) => void;
}) {
  // Small lists and older API responses can filter immediately in the browser.
  const complete = view.request === 'all' && (d.counts?.all ?? d.items.length) === d.items.length;
  const local = complete || !d.counts;
  const visible = local ? d.items.filter(filters[view.filter].matches) : d.items;
  const total = local ? visible.length : d.total ?? visible.length;
  const units = local ? visible.reduce((sum, item) => sum + item.suggested, 0) : d.suggestedUnits;
  const pages = local ? 1 : Math.ceil(total / (d.pageSize ?? 50));
  return (
    <>
      {d.mode === 'forecast' && (
        <p className="rounded-lg bg-chalk px-4 py-3 text-sm text-graphite">
          Based on {d.days} days of net sales. Order quantities cover {d.cover + (d.lead ?? 0)} days of demand plus {d.threshold} reserve units per size, minus available stock. Stockouts may hide demand.
        </p>
      )}
      <div role="group" aria-label="Restock priorities" className="flex flex-wrap gap-2">
        {(Object.keys(filters) as Priority[]).filter((key) => d.mode !== 'forecast' || key !== 'idle').map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={(local ? view.filter : view.request) === key}
            className="rounded-lg border border-stone px-3 py-2 text-sm font-semibold aria-pressed:bg-obsidian aria-pressed:text-paper"
            onClick={() => onChange({ filter: key, request: complete ? 'all' : key, page: 1 })}
          >
            {filters[key].label} ({d.counts?.[key] ?? d.items.filter(filters[key].matches).length})
          </button>
        ))}
      </div>
      <p role="status" className="text-sm text-graphite">
        {total ? `${units} units suggested across ${total} matching size${total === 1 ? '' : 's'}` : 'No sizes match this priority.'}
      </p>
      {(pages > 1 || view.page > 1) && (
        <nav aria-label="Reorder pages" className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="secondary" disabled={view.page === 1} onClick={() => onChange({ ...view, page: Math.min(view.page - 1, Math.max(1, pages)) })}>Previous</Button>
          <span className="text-sm tabular">{view.page > pages ? 'This page is now empty' : `Page ${view.page} of ${pages}`}</span>
          <Button size="sm" variant="secondary" disabled={view.page >= pages} onClick={() => onChange({ ...view, page: view.page + 1 })}>Next</Button>
        </nav>
      )}
      {visible.length > 0 && (
        <div className="overflow-x-auto rounded-[8px] border border-stone">
          <table className="w-full min-w-[720px] text-[15px]">
            <thead className="bg-chalk text-left text-sm text-graphite">
              <tr>
                <th className="px-3 py-2 font-semibold">Product</th>
                <th className="px-3 py-2 font-semibold">Size</th>
                <th className="px-3 py-2 text-right font-semibold">Left</th>
                <th className="px-3 py-2 text-right font-semibold">Sold ({d.days}d)</th>
                {d.mode === 'forecast' && <th className="px-3 py-2 text-right font-semibold">Demand ({d.cover + (d.lead ?? 0)}d)</th>}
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
                    {d.mode === 'forecast' && <td className="px-3 py-2 text-right font-semibold tabular">{i.demand}</td>}
                    <td className="px-3 py-2">
                      <Pill tone={u.tone}>{d.mode === 'forecast' && i.available > 0 && u.tone === 'neutral' ? `${i.daysLeft} days left` : u.label}</Pill>
                    </td>
                    <td className="px-3 py-2 text-right font-display text-xl font-bold tabular">
                      {i.suggested}
                      {!!i.shortage && <span className="block text-xs font-semibold">Short {i.shortage} before delivery</span>}
                    </td>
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
