import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, ErrorState, Field, useToast } from '../../../ui';
import { useAdminMutation } from '../api';
import { restock, stockError, stockUpdates } from './stockApi';

/** The restock tray: how many to add to each ticked size, an optional delivery note, and one button. */
export function RestockBar({ branchId, picked, busy, setSaving, onConfirmed, onDone }: {
  branchId: string;
  picked: Map<string, string>;
  busy: boolean;
  setSaving(value: boolean): void;
  onConfirmed(ids: string[]): void;
  onDone(): void;
}) {
  const toast = useToast();
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = useAdminMutation(restock, stockUpdates);
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= 1 && n <= 999;
  // "Product, EU 40" labels grouped by product: "Product: EU 40, EU 41".
  const groups = new Map<string, string[]>();
  for (const label of picked.values()) {
    const at = label.lastIndexOf(', ');
    const product = label.slice(0, at);
    groups.set(product, [...(groups.get(product) ?? []), label.slice(at + 2)]);
  }
  const names = [...groups].map(([product, sizes]) => `${product}: ${sizes.join(', ')}`);
  const step = (d: number) => setQty((s) => String(Math.min(999, Math.max(1, (Number(s) || 0) + d))));
  return (
    <section aria-labelledby="restock-h" className="sticky bottom-3 z-20 rounded-[10px] border-2 border-obsidian bg-paper p-4 shadow-[0_18px_40px_-20px_rgb(14_17_19/0.45)]">
      <h2 id="restock-h" className="font-semibold">
        Restock {picked.size} {picked.size === 1 ? 'size' : 'sizes'}
      </h2>
      <p className="mt-0.5 line-clamp-2 text-sm text-graphite">
        {names.slice(0, 3).join(' · ')}
        {names.length > 3 ? ` and ${names.length - 3} more products` : ''}
      </p>
      <fieldset disabled={save.isPending} className="mt-3 flex flex-wrap items-end gap-3">
        <div className="flex items-end gap-1.5">
          <button type="button" aria-label="One less each" className="grid h-11 w-11 place-items-center rounded-[8px] border border-obsidian hover:bg-stone" onClick={() => step(-1)}>
            <Minus className="size-4" strokeWidth={2.5} aria-hidden />
          </button>
          <Field
            label="Add to each"
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 3))}
            onFocus={(e) => e.target.select()}
            className="w-24 [&_input]:text-center [&_input]:text-lg [&_input]:font-bold"
          />
          <button type="button" aria-label="One more each" className="grid h-11 w-11 place-items-center rounded-[8px] border border-obsidian hover:bg-stone" onClick={() => step(1)}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden />
          </button>
        </div>
        <Field label="Note (optional)" placeholder="Supplier, invoice number…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="min-w-[200px] flex-1" />
        <Button
          variant="primary"
          disabled={!valid || busy}
          loading={save.isPending}
          onClick={() => {
            setError(null);
            setSaving(true);
            save.mutate(
              { branchId, lines: [...picked.keys()].map((variantId) => ({ variantId, qty: n })), ...(note.trim() ? { note: note.trim() } : {}) },
              {
                onSuccess: (r) => {
                  if (r.confirmed) {
                    onConfirmed(r.confirmed);
                    setError(`${r.sizes} sizes were restocked and unticked. Check stock before retrying the remaining sizes.`);
                    return;
                  }
                  toast.success(`Added ${n} to ${r.sizes} ${r.sizes === 1 ? 'size' : 'sizes'} (${r.units} units)`);
                  setNote('');
                  onDone();
                },
                onSettled: () => setSaving(false),
                onError: (e) => setError(stockError(e)),
              },
            );
          }}
        >
          Add {valid ? n : ''} to each ({valid ? n * picked.size : 0} units)
        </Button>
        <Button variant="ghost" disabled={save.isPending || busy} onClick={onDone}>
          Untick all
        </Button>
      </fieldset>
      {error && <ErrorState message={error} className="mt-3" />}
    </section>
  );
}
