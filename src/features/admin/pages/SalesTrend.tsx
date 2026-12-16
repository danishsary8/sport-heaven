import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatUsd } from '../../../lib/i18n';
import type { Sales } from '../types';

const labels = {
  revenueCents: 'Takings',
  paidOrders: 'Paid orders',
  average: 'Average order',
};
export type Metric = keyof typeof labels;

// The API sends Phnom Penh calendar dates. Keep the day stable in every browser time zone.
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

function dailyFigures(days: Sales['days']) {
  return days.map(day => ({
    ...day,
    label: shortDate.format(new Date(day.date + 'T00:00:00Z')),
    average: day.paidOrders ? Math.round(day.revenueCents / day.paidOrders) : null,
  }));
}

export function SalesTrend({ days, metric, onMetricChange }: {
  days: Sales['days'];
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
}) {
  const data = dailyFigures(days);
  const money = metric !== 'paidOrders';
  const title = labels[metric] + ' by day';
  return (
    <section aria-label={title} className="min-w-0 rounded-[14px] border border-stone p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-xs text-graphite">Phnom Penh time{money && ' · USD'}</p>
        </div>
        <select
          aria-label="Chart metric"
          className="min-h-11 rounded-lg border border-stone bg-paper px-3 text-sm font-semibold"
          value={metric}
          onChange={event => onMetricChange(event.target.value as Metric)}
        >
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <div className="mt-3 h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart accessibilityLayer title={title} data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="daily-sales" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#032EA1" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#032EA1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#EAE7DF" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5A5D57' }} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#5A5D57' }} tickLine={false} axisLine={false} width={64}
              tickFormatter={(v: number) => money ? '$' + compact.format(v / 100) : compact.format(v)} />
            <Tooltip formatter={v => [money ? formatUsd(Number(v)) : String(v), labels[metric]]} />
            <Area type="linear" dataKey={metric} stroke="#032EA1" strokeWidth={2.5} fill="url(#daily-sales)"
              dot={metric === 'average' ? { r: 3 } : false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {metric === 'average' && <p className="text-xs text-graphite">Days without paid orders have no average.</p>}
      <details className="mt-3 border-t border-stone">
        <summary className="cursor-pointer py-3 text-sm font-semibold">Daily breakdown</summary>
        <div role="region" aria-label="Daily sales rows" tabIndex={0} className="max-h-80 overflow-auto">
          <table className="w-full text-right text-sm tabular">
            <caption className="sr-only">Daily sales in Phnom Penh time, newest first</caption>
            <thead className="sticky top-0 bg-chalk text-graphite">
              <tr>
                {['Date', 'Paid orders', 'Takings', 'Average order'].map(label => (
                  <th key={label} scope="col" className="px-2 py-2 font-medium first:text-left">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.slice().reverse().map(day => (
                <tr key={day.date} className="border-b border-stone">
                  <th className="whitespace-nowrap px-2 py-2 text-left font-medium" scope="row"><time dateTime={day.date}>{day.label}</time></th>
                  <td className="px-2">{day.paidOrders}</td>
                  <td className="px-2">{formatUsd(day.revenueCents)}</td>
                  <td className="px-2">{day.average === null ? 'No orders' : formatUsd(day.average)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
