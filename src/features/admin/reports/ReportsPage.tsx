import { AdminMetricsSkeleton } from '../AdminSkeletons';
import { ProfitEstimate } from './ProfitEstimate';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch, isApiError } from '../../../lib/api';
import { formatUsd } from '../../../lib/i18n';
import { Button, Field, QueryView, Select, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { AdminOnly } from '../AdminLayout';
import { useAdminQuery } from '../api';
import { AdminPage } from '../ui';
import { methodName } from '../ui.helpers';
import { reportRangeError, presetRange, PRESETS, type Preset } from './ReportsPage.helpers';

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
  previousPeriod?: { orders: number; revenueCents: number; averageOrderCents: number };
  purchasing?: {
    previousCustomers: number;
    retainedCustomers: number;
    repeatCustomers: number;
    repeatRevenueCents: number;
  };
  adjustments?: { creditSpentCents: number; approvedReturnsCents: number };
  refundActivity?: {
    approvedReturns: number;
    approvedCents: number;
    pendingCents: number;
    recordedCents: number;
    creditCents: number;
    unmatchedReturns: number;
    exceptions?: {
      orderNumber: string;
      kind: 'duplicate_payment' | 'unknown_refund' | 'unmatched_return';
      attempt: number | null;
      paymentCents: number | null;
      returnNumber: string | null;
    }[];
  };
  totals: { orders: number; revenueCents: number; merchandiseCents: number; discountCents: number; shippingCents: number; units: number; customers: number; averageOrderCents: number; refunds: number; refundedCents: number };
  days: { date: string; orders: number; revenueCents: number }[];
  byBranch: { id: string; name: string; units: number; revenueCents: number }[];
  byPaymentMethod: { method: string; orders: number; revenueCents: number }[];
  byCategory: { slug: string; name: string; units: number; revenueCents: number }[];
  byBrand: { slug: string; name: string; units: number; revenueCents: number }[];
  topProducts: { productId: string; slug: string; name: string; units: number; revenueCents: number }[];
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
  const rangeError = reportRangeError(range);
  const valid = rangeError === null;
  const query = { ...range, branch: branch || undefined };
  const report = useAdminQuery<SalesReport>(['reports', 'sales'], '/v1/admin/reports/sales', query, { enabled: valid });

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
      description="Paid orders, counted on the day they were paid (Phnom Penh time). Takings exclude cancelled and expired orders. Refund activity includes them."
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
            <Field label="To" type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} error={rangeError} />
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
        <QueryView query={report} skeleton={<AdminMetricsSkeleton chart />}>
          {(r) => <Report key={`${branch}:${range.from}:${range.to}`} r={r} />}
        </QueryView>
      )}
    </AdminPage>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[10px] border border-stone p-4">
      <p className="text-sm font-semibold text-graphite">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold leading-none tabular [overflow-wrap:anywhere]">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-graphite">{sub}</p>}
    </div>
  );
}

function Purchasing({ stats }: { stats: NonNullable<SalesReport['purchasing']> }) {
  const { previousCustomers, retainedCustomers, repeatCustomers, repeatRevenueCents } = stats;
  return (
    <section aria-label="Customer retention">
      <h2 className="font-semibold">Customer retention</h2>
      <p className="mt-1 text-sm text-graphite">
        Compared with the preceding period of the same length. We match members by account and guests by phone.
        A guest who signs in later may count twice.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Tile label="Retention" value={previousCustomers ? `${(100 * retainedCustomers / previousCustomers).toFixed(1)}%` : '—'}
          sub={previousCustomers ? `${retainedCustomers} of ${previousCustomers} previous buyers returned` : 'No buyers in the previous period'} />
        <Tile label="Repeat buyers" value={String(repeatCustomers)} sub="At least two paid orders this period" />
        <Tile label="Repeat buyer takings" value={formatUsd(repeatRevenueCents)} sub="All their orders this period" />
      </div>
    </section>
  );
}

function comparison(current: number, prior: number, money = true) {
  const change = prior ? ((current - prior) * 100 / prior).toFixed(1) : null;
  const value = money ? formatUsd(prior) : String(prior);
  return change === null ? `Previously ${value}` : `${current > prior ? '+' : ''}${change}% · Previously ${value}`;
}

type FinanceException = NonNullable<NonNullable<SalesReport['refundActivity']>['exceptions']>[number];

function exceptionLabel(item: FinanceException) {
  if (item.kind === 'unmatched_return') return `Unmatched return · ${item.returnNumber}`;
  if (item.kind === 'unknown_refund') return 'Refund amount unknown';
  const attempt = item.attempt == null ? '' : ` · attempt ${item.attempt}`;
  const payment = item.paymentCents == null ? 'amount unknown' : `payment ${formatUsd(item.paymentCents)}`;
  return `Duplicate payment${attempt} · ${payment}`;
}

function Report({ r }: { r: SalesReport }) {
  const t = r.totals;
  const prior = r.previousPeriod;
  const activity = r.refundActivity;
  const count = activity?.approvedReturns ?? t.refunds;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Takings" value={formatUsd(t.revenueCents)} sub={`${formatUsd(t.discountCents)} discounts · ${formatUsd(t.shippingCents)} delivery`} />
        <Tile label="Paid orders" value={String(t.orders)} sub={`${t.customers} customer${t.customers === 1 ? '' : 's'}`} />
        <Tile label="Average order" value={t.orders ? formatUsd(t.averageOrderCents) : '–'} sub={`${t.units} item${t.units === 1 ? '' : 's'} sold`} />
      </div>

      {prior && (
        <section aria-label="Previous period comparison" className="rounded-xl border p-4">
          <h2 className="font-semibold">Compared with the preceding {r.days.length} {r.days.length === 1 ? 'day' : 'days'}</h2>
          <div className="mt-2 grid gap-3 text-sm tabular sm:grid-cols-3">
            <p>Takings · {comparison(t.revenueCents, prior.revenueCents)}</p>
            <p>Paid orders · {comparison(t.orders, prior.orders, false)}</p>
            <p>Average order · {t.orders && prior.orders ? comparison(t.averageOrderCents, prior.averageOrderCents) : '—'}</p>
          </div>
        </section>
      )}
      <section aria-label="Refund activity">
        <h2 className="font-semibold">Refund activity</h2>
        <p className="mt-1 text-sm text-graphite">Each amount uses its own date. A return can appear in more than one total.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label="Approved returns" value={formatUsd(activity?.approvedCents ?? t.refundedCents)} sub={`${count} return${count === 1 ? '' : 's'} approved in this period, including credit`} />
          {activity && (
            <>
              <Tile label="Pending refunds" value={formatUsd(activity.pendingCents)} sub="Known amounts still owed from this period" />
              <Tile label="Refunds recorded" value={formatUsd(activity.recordedCents)} sub="Money marked refunded by staff in this period" />
              <Tile label="Store credit returned" value={formatUsd(activity.creditCents)} sub="Credit posted for returns or restored to an account in this period" />
            </>
          )}
        </div>
        {!activity && <p className="mt-2 text-sm text-graphite">The refund breakdown is unavailable.</p>}
        {activity && activity.unmatchedReturns > 0 && (
          <p className="mt-3 rounded-lg bg-chalk p-3 text-sm" role="status">
            {activity.unmatchedReturns === 1 ? '1 return needs' : `${activity.unmatchedReturns} returns need`} review.
            {' '}The payment history is incomplete, so these amounts are excluded from pending and recorded refunds.
          </p>
        )}
        {!!activity?.exceptions?.length && (
          <details className="mt-3 rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Finance exceptions ({activity.exceptions.length})</summary>
            <p className="my-2 text-graphite">These cases are excluded from pending and recorded refunds. Check the order and payment history before issuing money.</p>
            <ul className="divide-y">
              {activity.exceptions.map((item, index) => (
                <li key={index} className="flex flex-wrap gap-x-4 py-2">
                  <Link className="font-semibold underline" to={`/admin/orders/${encodeURIComponent(item.orderNumber)}`}>{item.orderNumber}</Link>
                  <span>{exceptionLabel(item)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {r.purchasing && <Purchasing stats={r.purchasing} />}
      {r.adjustments && <ProfitEstimate orders={t.orders} takings={t.revenueCents} adjustments={r.adjustments} />}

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
