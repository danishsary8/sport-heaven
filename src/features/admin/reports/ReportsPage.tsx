import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch, isApiError } from '../../../lib/api';
import { formatUsd } from '../../../lib/i18n';
import { Button, Field, QueryView, Select, Skeleton, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { AdminOnly } from '../AdminLayout';
import { useAdminQuery } from '../api';
import { AdminPage, methodName } from '../ui';

/** Sales over any date range: totals, a daily chart, breakdowns, best sellers and CSV downloads. */

interface Row {
  name: string;
  units?: number;
  orders?: number;
  revenueCents: number;
}
export interface SalesReport {
  from: string;
  to: string;
  totals: { orders: number; revenueCents: number; merchandiseCents: number; discountCents: number; shippingCents: number; units: number; customers: number; averageOrderCents: number; refunds: number; refundedCents: number };
  days: { date: string; orders: number; revenueCents: number }[];
  byBranch: { id: string; name: string; units: number; revenueCents: number }[];
  byPaymentMethod: { method: string; orders: number; revenueCents: number }[];
  byCategory: { slug: string; name: string; units: number; revenueCents: number }[];
  byBrand: { slug: string; name: string; units: number; revenueCents: number }[];
  topProducts: { productId: string; slug: string; name: string; units: number; revenueCents: number }[];
}

/** Phnom Penh calendar day as YYYY-MM-DD. */
export const ppDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(d);
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type Preset = 'today' | '7d' | '30d' | 'month' | 'lastMonth' | 'year' | 'custom';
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

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');
const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

export function ReportsPage() {
  return (
    <AdminOnly>
      <ReportsBody />
    </AdminOnly>
  );
}

function ReportsBody() {
  const toast = useToast();
  const branches = useBranches();
  const [preset, setPreset] = useState<Preset>('30d');
  const [custom, setCustom] = useState(presetRange('30d'));
  const [branch, setBranch] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);
  const range = preset === 'custom' ? custom : presetRange(preset);
  const valid = range.from <= range.to;
  const query = { ...range, branch: branch || undefined };
  const report = useAdminQuery<SalesReport>(['reports', 'sales'], '/v1/admin/reports/sales', query, { enabled: valid, keepPrevious: true });

  const download = async (type: 'orders' | 'products') => {
    setDownloading(type);
    try {
      const text = await apiFetch<string>('/v1/admin/reports/sales.csv', { as: 'text', query: { ...query, type } });
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `sport-heaven-${type}-${range.from}-to-${range.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <AdminPage
      title="Sales reports"
      description="Paid orders, counted on the day they were paid (Phnom Penh time). Cancelled and expired orders are left out."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={downloading === 'orders'} disabled={!valid} onClick={() => void download('orders')}>
            <Download aria-hidden className="size-4" /> Orders CSV
          </Button>
          <Button size="sm" variant="secondary" loading={downloading === 'products'} disabled={!valid} onClick={() => void download('products')}>
            <Download aria-hidden className="size-4" /> Products CSV
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Date range" className="flex flex-wrap gap-1 rounded-[8px] border border-stone p-1">
          {PRESETS.map(([p, label]) => (
            <button
              key={p}
              type="button"
              aria-pressed={preset === p}
              onClick={() => (p === 'custom' && setCustom(range), setPreset(p))}
              className={cx('rounded-[6px] px-3 py-1.5 text-sm font-semibold', preset === p ? 'bg-obsidian text-paper' : 'text-graphite hover:text-obsidian')}
            >
              {label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <>
            <Field label="From" type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <Field label="To" type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} error={valid ? null : 'Must be after the start'} />
          </>
        )}
        <Select label="Store" value={branch} onChange={(e) => setBranch(e.target.value)}>
          <option value="">All stores</option>
          {(branches.data?.branches ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.shortName}
            </option>
          ))}
        </Select>
      </div>

      {valid && (
        <QueryView query={report} skeleton={<Skeleton className="h-[520px] w-full" />}>
          {(r) => <Report r={r} />}
        </QueryView>
      )}
    </AdminPage>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[10px] border border-stone p-4">
      <p className="text-sm font-semibold text-graphite">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold leading-none tabular">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-graphite">{sub}</p>}
    </div>
  );
}

function Report({ r }: { r: SalesReport }) {
  const t = r.totals;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Takings" value={formatUsd(t.revenueCents)} sub={`${formatUsd(t.discountCents)} discounts · ${formatUsd(t.shippingCents)} delivery`} />
        <Tile label="Paid orders" value={String(t.orders)} sub={`${t.customers} customer${t.customers === 1 ? '' : 's'}`} />
        <Tile label="Average order" value={t.orders ? formatUsd(t.averageOrderCents) : '–'} sub={`${t.units} item${t.units === 1 ? '' : 's'} sold`} />
        <Tile label="Refunded" value={formatUsd(t.refundedCents)} sub={`${t.refunds} approved return${t.refunds === 1 ? '' : 's'}`} />
      </div>

      {r.days.length > 1 && (
        <section className="rounded-[10px] border border-stone p-4">
          <h2 className="mb-2 font-semibold">Takings per day</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={r.days.map((d) => ({ label: shortDate(d.date), value: d.revenueCents / 100, orders: d.orders }))} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="report-takings" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#032EA1" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#032EA1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#EAE7DF" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5A5D57' }} tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tick={{ fontSize: 12, fill: '#5A5D57' }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `$${v >= 1000 ? `${Math.round(v / 100) / 10}k` : v}`} />
                <Tooltip
                  cursor={{ stroke: '#0E1113', strokeOpacity: 0.15 }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #EAE7DF', fontSize: 13 }}
                  formatter={(v, _n, item) => [`${formatUsd(Math.round(Number(v) * 100))} · ${(item.payload as { orders: number }).orders} orders`, 'Takings']}
                />
                <Area type="monotone" dataKey="value" stroke="#032EA1" strokeWidth={2} fill="url(#report-takings)" activeDot={{ r: 4, stroke: '#FDFCF9', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Breakdown title="By store" rows={r.byBranch.map((b) => ({ name: b.name, units: b.units, revenueCents: b.revenueCents }))} unit="items" />
        <Breakdown title="By payment" rows={r.byPaymentMethod.map((m) => ({ name: methodName(m.method), orders: m.orders, revenueCents: m.revenueCents }))} unit="orders" />
        <Breakdown title="By category" rows={r.byCategory} unit="items" />
        <Breakdown title="By brand" rows={r.byBrand} unit="items" />
      </div>

      <section className="rounded-[10px] border border-stone p-4">
        <h2 className="mb-3 font-semibold">Best sellers</h2>
        {r.topProducts.length === 0 ? (
          <p className="text-graphite">No sales in this range.</p>
        ) : (
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-sm text-graphite">
                <th className="pb-2 font-semibold">#</th>
                <th className="pb-2 font-semibold">Product</th>
                <th className="pb-2 text-right font-semibold">Sold</th>
                <th className="pb-2 text-right font-semibold">Takings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone">
              {r.topProducts.map((p, i) => (
                <tr key={p.productId}>
                  <td className="py-2 pr-2 text-graphite tabular">{i + 1}</td>
                  <td className="py-2">
                    <Link to={`/admin/products/${p.productId}`} className="hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="py-2 text-right tabular">{p.units}</td>
                  <td className="py-2 text-right font-semibold tabular">{formatUsd(p.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/** A ranked list with a single-hue bar for each row's share; the numbers are always written out. */
function Breakdown({ title, rows, unit }: { title: string; rows: Row[]; unit: 'items' | 'orders' }) {
  const total = rows.reduce((n, r) => n + r.revenueCents, 0);
  const max = Math.max(1, ...rows.map((r) => r.revenueCents));
  return (
    <section className="rounded-[10px] border border-stone p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-graphite">No sales in this range.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.name} aria-label={`${title}: ${r.name}`}>
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="shrink-0 tabular">
                  <span className="font-semibold">{formatUsd(r.revenueCents)}</span>
                  <span className="ml-2 text-sm text-graphite">
                    {total ? Math.round((r.revenueCents / total) * 100) : 0}% · {unit === 'orders' ? r.orders : r.units} {unit}
                  </span>
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-2 rounded-full bg-stone/60">
                <div className="h-2 rounded-full bg-[#032EA1]" style={{ width: `${Math.max(2, (r.revenueCents / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
