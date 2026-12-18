import { useState } from 'react';
import { formatUsd } from '../../../lib/i18n';
import { Field } from '../../../ui';
import type { SalesReport } from './ReportsPage';

const labels = ['Cost of goods sold', 'Delivery expenses', 'Other expenses'];

function cents(input: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ''] = input.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

type Props = { orders: number; takings: number; adjustments: NonNullable<SalesReport['adjustments']> };

export function ProfitEstimate({ orders, takings, adjustments }: Props) {
  const [amounts, setAmounts] = useState(() => labels.map(() => ''));
  const costs = amounts.map(cents);
  const { creditSpentCents, approvedReturnsCents } = adjustments;
  const net = takings + creditSpentCents - approvedReturnsCents;
  const profit = costs.every((cost) => cost !== null) ? net - costs.reduce((sum, cost) => sum + cost, 0) : null;

  return (
    <section aria-label="Profit estimate" className="rounded-[10px] border border-stone p-4">
      <h2 className="font-semibold">Profit estimate</h2>
      <p className="mt-2 font-semibold tabular">Net sales {formatUsd(net)}</p>
      <p className="mt-1 text-sm text-graphite">
        Takings plus {formatUsd(creditSpentCents)} in store credit spent, less {formatUsd(approvedReturnsCents)} in
        approved returns on these orders, including later approvals. Shared orders count in full for each supplying store.
      </p>
      <p className="mt-3 text-sm text-graphite">
        Enter costs in USD for these orders, using 0 where applicable. Entries stay on this page and reset when you change dates or stores.
      </p>
      <div className="my-4 grid gap-3 md:grid-cols-3">
        {labels.map((label, i) => (
          <Field key={label} label={label} inputMode="decimal" value={amounts[i]} placeholder="0.00"
            error={amounts[i] && costs[i] === null ? 'Use up to 10 digits and 2 decimal places' : null}
            onChange={(e) => setAmounts(amounts.map((value, index) => index === i ? e.target.value : value))} />
        ))}
      </div>
      <p role="status" className="font-semibold tabular">
        {profit === null ? 'Enter all three costs to estimate profit.' :
          `Estimated profit ${formatUsd(profit)} · Margin ${net > 0 ? (100 * profit / net).toFixed(1) + '%' : '—'}`}
      </p>
      {costs[0] != null && <p>Gross profit {formatUsd(net - costs[0])}</p>}
      {profit !== null && orders > 0 && <p>Profit per paid order {formatUsd(Math.round(profit / orders))}</p>}
    </section>
  );
}
