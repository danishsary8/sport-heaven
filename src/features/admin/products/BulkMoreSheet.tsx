import { useState } from 'react';
import { isApiError } from '../../../lib/api';
import { Button, ErrorState, Field, Select, Sheet, useToast } from '../../../ui';
import { post, useAdminQuery } from '../api';

/** More bulk changes for the ticked products, each in one all-or-nothing request. */

export type BulkAction =
  | { action: 'sale'; percent: number }
  | { action: 'endSale' }
  | { action: 'category'; category: string }
  | { action: 'brand'; brand: string }
  | { action: 'flag'; flag: string; on: boolean };

export const FLAGS: [string, string][] = [
  ['newArrival', 'New'],
  ['bestSeller', 'Best seller'],
  ['limitedEdition', 'Limited edition'],
  ['signatureEdition', 'Signature edition'],
  ['featured', 'Featured'],
];

interface Taxonomy {
  brands: { slug: string; name: string }[];
  categories: { slug: string; name: { en: string } }[];
}

export function BulkMoreSheet({ open, ids, onClose, onDone }: { open: boolean; ids: string[]; onClose(): void; onDone(): void }) {
  const toast = useToast();
  const taxonomy = useAdminQuery<Taxonomy>(['taxonomy'], '/v1/admin/taxonomy', undefined, { enabled: open });
  const [percent, setPercent] = useState('20');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [flag, setFlag] = useState('newArrival');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const n = ids.length;
  const what = `${n} ${n === 1 ? 'product' : 'products'}`;

  const run = async (key: string, body: BulkAction, done: string) => {
    setBusy(key);
    setError(null);
    try {
      await post('/v1/admin/products/bulk', { ...body, ids });
      toast.success(done);
      onDone();
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  };

  const pct = Number(percent);
  const pctOk = Number.isInteger(pct) && pct >= 5 && pct <= 90;

  return (
    <Sheet open={open} onClose={() => busy === null && onClose()} title={`Change ${what}`}>
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Sale</h3>
          <p className="text-sm text-graphite">Takes a percentage off every size, keeping the original as the crossed-out price. A second sale starts from the original, so discounts never stack.</p>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Percent off" type="number" min={5} max={90} inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} className="w-32" error={percent && !pctOk ? '5 to 90' : null} />
            <Button disabled={!pctOk || busy !== null} loading={busy === 'sale'} onClick={() => void run('sale', { action: 'sale', percent: pct }, `${pct}% off ${what}`)}>
              Start sale
            </Button>
            <Button variant="secondary" disabled={busy !== null} loading={busy === 'endSale'} onClick={() => void run('endSale', { action: 'endSale' }, `Sale ended for ${what}`)}>
              End sale
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Move</h3>
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Choose…</option>
              {(taxonomy.data?.categories ?? []).map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name.en}
                </option>
              ))}
            </Select>
            <Button variant="secondary" disabled={!category || busy !== null} loading={busy === 'category'} onClick={() => void run('category', { action: 'category', category }, `Moved ${what}`)}>
              Move
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}>
              <option value="">Choose…</option>
              {(taxonomy.data?.brands ?? []).map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button variant="secondary" disabled={!brand || busy !== null} loading={busy === 'brand'} onClick={() => void run('brand', { action: 'brand', brand }, `Changed the brand of ${what}`)}>
              Change brand
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Labels</h3>
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Label" value={flag} onChange={(e) => setFlag(e.target.value)}>
              {FLAGS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
            <Button variant="secondary" disabled={busy !== null} loading={busy === 'flagOn'} onClick={() => void run('flagOn', { action: 'flag', flag, on: true }, `Label added to ${what}`)}>
              Add label
            </Button>
            <Button variant="ghost" disabled={busy !== null} loading={busy === 'flagOff'} onClick={() => void run('flagOff', { action: 'flag', flag, on: false }, `Label removed from ${what}`)}>
              Remove label
            </Button>
          </div>
        </section>

        {error && <ErrorState message={error} />}
      </div>
    </Sheet>
  );
}
