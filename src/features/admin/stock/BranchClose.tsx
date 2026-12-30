import { useState } from 'react';
import type { BodyOf, ResponseOf } from '../../../lib/api';
import { Button, ErrorState, Field } from '../../../ui';
import { post, useAdminMutation, useAdminQuery } from '../api';
import { stockError, usd } from './stockApi';

type Path = '/v1/admin/stock/day';
type Day = ResponseOf<Path, 'get'>;
type Sale = Day['sales'][number];
const cents = (value: string) => /^\d{1,10}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : null;
const localTime = (at: string) => new Date(at).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh' });

export function Receipt({ sale, store }: { sale: Sale; store: string }) {
  const { receipt } = sale;
  return (
    <details className="break-words rounded-lg border border-[#C9C5BB] p-3">
      <summary className="cursor-pointer">
        {receipt ? <strong>{receipt.tender?.toUpperCase() ?? 'Tender missing'} · {usd(receipt.totalCents)}</strong> : 'Price unavailable'}
        <span className="block text-sm">{store} · {sale.saleId}</span>
      </summary>
      {receipt && <>
        <p>{localTime(receipt.at)} · Phnom Penh</p>
        {receipt.items.map((item, i) => (
          <div key={i} className="my-2 flex flex-wrap justify-between gap-2">
            <span>{item.name} · {item.size} · {item.sku}</span>
            <span>{item.qty} × {usd(item.unitCents)} = {usd(item.qty * item.unitCents)}</span>
          </div>
        ))}
      </>}
    </details>
  );
}

export function BranchClose({ branchId, store }: { branchId: string; store: string }) {
  const [date, setDate] = useState('');
  const day = useAdminQuery<Day>(['stock', 'day'], '/v1/admin/stock/day', { branchId, ...(date ? { date } : {}) });
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h2 className="font-semibold">{store} · Counter sales only</h2>
      <Field label="Business date (Phnom Penh)" type="date" value={date || day.data?.date || ''} onChange={e => setDate(e.target.value)} />
      <Button variant="secondary" onClick={() => void day.refetch()}>Refresh receipts</Button>
      {day.isError ? <ErrorState message={stockError(day.error)} /> : day.data ?
        <Reconcile key={day.data.date + '/' + day.data.sales.length} day={day.data} store={store} /> : <p>Loading receipts…</p>}
    </section>
  );
}

function Reconcile({ day, store }: { day: Day; store: string }) {
  const [cash, setCash] = useState('');
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const close = useAdminMutation((body: BodyOf<Path, 'post'>) => post<Day>('/v1/admin/stock/day', body), [['stock', 'day']]);
  const closed = day.closed ?? close.data?.closed;
  const countedCash = closed?.countedCash ?? cents(cash);
  const countedQr = closed?.countedQr ?? cents(qr);
  const unknown = day.sales.filter(s => !s.receipt?.tender).length;
  const needsNote = !!unknown || countedCash !== day.cashCents || countedQr !== day.qrCents;
  return (
    <>
      <p>{day.sales.length} receipts · Cash {usd(day.cashCents)} · QR {usd(day.qrCents)}</p>
      {!!unknown && <p role="alert">{unknown} incomplete receipts excluded from tender totals. Check them manually.</p>}
      {closed ? <p className="font-semibold">Day closed · {localTime(closed.at)} · {closed.note}</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cash counted (USD)" hint="Exclude opening float." inputMode="decimal" value={cash} onChange={e => setCash(e.target.value)} />
          <Field label="QR confirmed (USD)" hint="Check the bank settlement." inputMode="decimal" value={qr} onChange={e => setQr(e.target.value)} />
          <Field label="Reconciliation note" maxLength={500} value={note} onChange={e => setNote(e.target.value)} hint="Required for differences or incomplete receipts." />
        </div>
      )}
      {countedCash !== null && countedQr !== null && (
        <p>Counted {usd(countedCash)} cash and {usd(countedQr)} QR. Differences {usd(countedCash - day.cashCents)} cash and {usd(countedQr - day.qrCents)} QR.</p>
      )}
      {!closed && <>
        <p>Closing is final and blocks further counter sales for this date.</p>
        {close.isError && <ErrorState message={stockError(close.error)} />}
        <Button loading={close.isPending} disabled={countedCash === null || countedQr === null || (needsNote && !note.trim())}
          onClick={() => {
            if (countedCash === null || countedQr === null) return;
            close.mutate({ branchId: day.branchId, date: day.date, saleCount: day.sales.length, countedCash, countedQr, note });
          }}>Confirm and close day</Button>
      </>}
      {day.sales.map(sale => <Receipt key={sale.saleId} sale={sale} store={store} />)}
    </>
  );
}
