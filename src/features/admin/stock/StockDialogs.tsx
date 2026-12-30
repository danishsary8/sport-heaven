import { AdminRowsSkeleton } from '../AdminSkeletons';
import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, ErrorState, Field, QueryView, Select, Sheet, cx, useToast } from '../../../ui';
import { useBranches } from '../../catalog/api';
import { post, useAdminMutation, useAdminQuery } from '../api';
import type { Movement, StockSize } from '../types';
import { dateTime, human } from '../ui.helpers';
import { stockError, stockUpdates } from './stockApi';

const REASONS = ['Shelf count', 'Delivery received', 'Damaged', 'Found', 'Returned to supplier'];

/** Count a size: type (or step to) the number on the shelf. The server writes the difference and clears "to count". */
export function CountDialog({ v, name, branchId, onClose }: { v: StockSize; name: string; branchId: string; onClose(): void }) {
  const toast = useToast();
  const [value, setValue] = useState(String(v.onHand));
  const [reason, setReason] = useState(REASONS[0]!);
  const [error, setError] = useState<string | null>(null);
  const save = useAdminMutation((body: unknown) => post<{ delta: number }>('/v1/admin/stock/count', body), stockUpdates);
  const n = value === '' ? NaN : Number(value);
  const diff = Number.isInteger(n) ? n - v.onHand : 0;
  const step = (d: number) => setValue((s) => String(Math.max(0, (Number(s) || 0) + d)));
  return (
    <Sheet open onClose={onClose} side="center" title={`Count ${v.size}`}>
      <p className="text-[15px]">
        {name}, size {v.size} <span className="font-mono text-xs text-graphite">{v.sku}</span>
      </p>
      <p className="mt-1 text-sm text-graphite">
        The system has {v.onHand} on the shelf{v.reserved ? `, ${v.reserved} of them held for online orders` : ''}.
      </p>
      <div className="mt-4 flex items-end gap-2">
        <button type="button" aria-label="One less" className="grid h-[50px] w-12 shrink-0 place-items-center rounded-[8px] border border-obsidian hover:bg-stone" onClick={() => step(-1)}>
          <Minus className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
        <Field
          label="On the shelf now"
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 5))}
          onFocus={(e) => e.target.select()}
          className="w-36 [&_input]:text-center [&_input]:text-xl [&_input]:font-bold"
        />
        <button type="button" aria-label="One more" className="grid h-[50px] w-12 shrink-0 place-items-center rounded-[8px] border border-obsidian hover:bg-stone" onClick={() => step(1)}>
          <Plus className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      </div>
      <p className={cx('mt-2 text-sm font-semibold', diff > 0 ? 'text-success' : diff < 0 ? 'text-vermilion' : 'text-graphite')} aria-live="polite">
        {diff > 0 ? `${diff} will be added` : diff < 0 ? `${-diff} will be taken off` : 'Same as the system: the size is marked as counted'}
      </p>
      <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-semibold">Why</legend>
        <div className="flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === reason}
              onClick={() => setReason(r)}
              className={cx('h-9 rounded-full border px-3.5 text-sm font-medium', r === reason ? 'border-obsidian bg-obsidian text-paper' : 'border-[#C9C5BB] hover:border-obsidian')}
            >
              {r}
            </button>
          ))}
        </div>
      </fieldset>
      {error && <ErrorState message={error} className="mt-3" />}
      <Button
        className="mt-5"
        variant="primary"
        block
        loading={save.isPending}
        onClick={() => {
          if (!Number.isInteger(n)) return setError('Enter how many are on the shelf.');
          if (n < v.reserved) return setError(`${v.reserved} ${v.reserved === 1 ? 'is' : 'are'} held for online orders, so the count can't be below ${v.reserved}.`);
          setError(null);
          save.mutate(
            { variantId: v.id, branchId, count: n, note: reason },
            {
              onSuccess: () => {
                toast.success(diff === 0 ? `${v.size} counted` : `${v.size} now ${n} on the shelf`);
                onClose();
              },
              onError: (e) => setError(stockError(e)),
            },
          );
        }}
      >
        Save count
      </Button>
    </Sheet>
  );
}

export function TransferDialog({ v, branchId, onClose }: { v: StockSize; branchId: string; onClose(): void }) {
  const toast = useToast();
  const branches = useBranches();
  const others = (branches.data?.branches ?? []).filter((b) => b.id !== branchId);
  const [to, setTo] = useState('');
  const [qty, setQty] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const move = useAdminMutation((body: unknown) => post('/v1/admin/stock/transfer', body), stockUpdates);
  return (
    <Sheet open onClose={onClose} side="center" title={`Transfer ${v.size}`}>
      <p className="mb-3 text-sm text-graphite">
        {v.sku}: {v.available} free to move.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="To store" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose</option>
          {others.map((b) => (
            <option key={b.id} value={b.id}>
              {b.shortName}
            </option>
          ))}
        </Select>
        <Field label="Quantity" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
      </div>
      {error && <ErrorState message={error} className="mt-3" />}
      <Button
        className="mt-4"
        variant="primary"
        loading={move.isPending}
        onClick={() => {
          if (!to) return setError('Choose the store.');
          const n = Number(qty);
          if (!n) return setError('Enter how many.');
          if (n > v.available) return setError(`Only ${v.available} free to move.`);
          move.mutate({ variantId: v.id, from: branchId, to, qty: n }, { onSuccess: () => (toast.success('Transfer recorded'), onClose()), onError: (e) => setError(stockError(e)) });
        }}
      >
        Transfer
      </Button>
    </Sheet>
  );
}

export function HistoryDialog({ v, branchId, onClose }: { v: StockSize; branchId: string; onClose(): void }) {
  const moves = useAdminQuery<{ movements: Movement[] }>(['stock', 'movements', v.id], '/v1/admin/stock/movements', { variantId: v.id, branchId, limit: 50 });
  return (
    <Sheet open onClose={onClose} side="right" title={`History of ${v.sku}`}>
      <QueryView query={moves} skeleton={<AdminRowsSkeleton />}>
        {({ movements }) => (
          <ul className="divide-y divide-stone text-[15px]">
            {movements.map((m) => (
              <li key={m.id} className="flex justify-between gap-3 py-2">
                <span>
                  {human(m.reason)}
                  {m.refId && <span className="text-graphite"> {m.refId}</span>}
                  {m.note && <span className="block text-sm text-graphite">{m.note}</span>}
                  <span className="block text-sm text-graphite">{dateTime(m.createdAt)}</span>
                </span>
                <span className={cx('tabular font-semibold', m.deltaOnHand > 0 ? 'text-success' : m.deltaOnHand < 0 ? 'text-vermilion' : '')}>{m.deltaOnHand > 0 ? `+${m.deltaOnHand}` : m.deltaOnHand}</span>
              </li>
            ))}
            {movements.length === 0 && <li className="py-2 text-graphite">No movements yet.</li>}
          </ul>
        )}
      </QueryView>
    </Sheet>
  );
}
