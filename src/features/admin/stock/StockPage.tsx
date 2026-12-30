import { StockGroupsSkeleton } from '../AdminSkeletons';
import { ArrowLeftRight, ClipboardCheck, History, Minus, PackagePlus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { newKey } from '../../checkout/recovery';
import { apiFetch, isApiError, type BodyOf, type ResponseOf } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { Button, EmptyState, ErrorState, Field, Picture, Select, cx, useToast } from '../../../ui';
import { useBranches, useMenu } from '../../catalog/api';
import { post, useAdminMutation, useAdminQuery } from '../api';
import type { StockList, StockSize, StockView } from '../types';
import { AdminPage, Pager, Pill } from '../ui';
import { useStepBack } from '../useStepBack';
import { human } from '../ui.helpers';
import { BranchClose, Receipt } from './BranchClose';
import { RestockBar } from './RestockBar';
import { CountDialog, HistoryDialog, TransferDialog } from './StockDialogs';
import { stockError, stockUpdates, usd } from './stockApi';

interface SaleLine {
  variant: StockSize;
  name: string;
  qty: number;
}

type SalePath = '/v1/admin/stock/sale';
type Tender = 'cash' | 'qr';
interface Attempt {
  tender?: Tender;
  key: string;
  branchId: string;
  sale: SaleLine[];
}

function restoreAttempt(slot: string): Attempt | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(slot) ?? 'null') as Attempt | null;
    if (saved?.key && saved.branchId && saved.sale.every((l) => l.variant.id && l.qty > 0)) return saved;
  } catch {
    // Storage can be unavailable. In-memory retries still work.
  }
  return null;
}

const VIEWS: { id: StockView; label: string; empty: string }[] = [
  { id: 'all', label: 'All products', empty: 'No products match.' },
  { id: 'low', label: 'Running low', empty: 'Nothing is running low at this store.' },
  { id: 'out', label: 'Sold out', empty: 'Every size has stock at this store.' },
  { id: 'count', label: 'To count', empty: 'Every size has been counted.' },
];
const PAGE_SIZE = 20;

/**
 * The stock screen. Opens on every product at my store with each size's numbers; chips narrow it to what needs
 * attention (running low, sold out, waiting for a count), and the search box takes a scanned barcode, a SKU or a
 * name. Each size can be sold at the counter, counted, moved to another store, or traced in its history.
 */
export function StockPage() {
  const { user } = useAuth();
  const toast = useToast();
  const branches = useBranches();
  const menu = useMenu();
  const [params, setParams] = useSearchParams();
  // Staff always see their own store; an admin can arrive on a given store (e.g. Reorder → Restock).
  const slot = `sc.pendingSale.${user?.id}`;
  const [pending, setPending] = useState(() => restoreAttempt(slot));
  const saveAttempt = (attempt: Attempt | null) => {
    setPending(attempt);
    try {
      if (attempt) sessionStorage.setItem(slot, JSON.stringify(attempt));
      else sessionStorage.removeItem(slot);
    } catch {
      // Keep the in-memory key.
    }
  };
  const [branch, setBranch] = useState(pending?.branchId || user?.staffBranchId || params.get('branch') || '');
  const branchId = branch || branches.data?.branches[0]?.id || '';
  const branchName = branches.data?.branches.find((b) => b.id === branchId)?.shortName ?? branchId;
  const view = (VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'all') as StockView;
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [text, setText] = useState(q);
  const searchBox = useRef<HTMLInputElement>(null);

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );

  // Typing searches after a short pause; Enter (what a barcode scanner sends) searches at once.
  useEffect(() => {
    if (text.trim() === q) return;
    const id = window.setTimeout(() => setParam({ q: text.trim() || null }), 350);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const list = useAdminQuery<StockList>(
    ['stock', 'list'],
    '/v1/admin/stock/list',
    { branchId, view, page, pageSize: PAGE_SIZE, ...(q ? { q } : {}), ...(category ? { category } : {}) },
    { enabled: !!branchId, keepPrevious: true },
  );

  // A later page can empty under you (its sizes just got counted or restocked): step back to the last page.
  const stepping = useStepBack(list.data && !list.isPlaceholderData ? { rows: list.data.products.length, total: list.data.total } : undefined, page, PAGE_SIZE, (n) =>
    setParam({ page: n > 1 ? String(n) : null }),
  );

  const [sale, setSale] = useState<SaleLine[]>(pending?.sale ?? []);
  const [tender, setTender] = useState<Tender>(pending?.tender ?? 'cash');
  const [showDay, setShowDay] = useState(false);
  const [lastSale, setLastSale] = useState<ResponseOf<SalePath, 'post'> | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  // Restock mode: pick sizes (across filters and pages) and add the same amount to each.
  const [restocking, setRestocking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<Map<string, string>>(new Map());
  const togglePick = (ids: { id: string; label: string }[], on: boolean) =>
    setPicked((prev) => {
      const next = new Map(prev);
      for (const { id, label } of ids) {
        if (on) next.set(id, label);
        else next.delete(id);
      }
      return next;
    });
  const pageSizes = (list.data?.products ?? []).flatMap((p) => p.variants.map((v) => ({ id: v.id, label: `${p.name}, ${v.size}` })));
  const allOnPagePicked = pageSizes.length > 0 && pageSizes.every((x) => picked.has(x.id));
  // Every size in the whole list (all pages, same store, view, search and category), fetched 50 products at a time.
  const listKey = [branchId, view, q, category].join('|');
  const [everything, setEverything] = useState<{ key: string; ids: { id: string; label: string }[] } | null>(null);
  const [tickingAll, setTickingAll] = useState(false);
  const allInList = everything?.key === listKey ? everything.ids : null;
  const allInListPicked = !!allInList && allInList.length > 0 && allInList.every((x) => picked.has(x.id));
  const tickWholeList = async () => {
    setTickingAll(true);
    try {
      const ids: { id: string; label: string }[] = [];
      for (let p = 1, pages = 1; p <= pages; p++) {
        const r = await apiFetch<StockList>('/v1/admin/stock/list', { query: { branchId, view, page: p, pageSize: 50, ...(q ? { q } : {}), ...(category ? { category } : {}) } });
        pages = Math.ceil(r.total / 50);
        ids.push(...r.products.flatMap((prod) => prod.variants.map((v) => ({ id: v.id, label: `${prod.name}, ${v.size}` }))));
      }
      setEverything({ key: listKey, ids });
      togglePick(ids, true);
    } catch (e) {
      toast.error(isApiError(e) ? e.message : 'Could not load the whole list. Try again.');
    } finally {
      setTickingAll(false);
    }
  };
  const [dialog, setDialog] = useState<{ kind: 'count' | 'transfer' | 'history'; v: StockSize; name: string } | null>(null);
  const record = useAdminMutation((body: BodyOf<SalePath, 'post'>) => post<ResponseOf<SalePath, 'post'>>('/v1/admin/stock/sale', body), stockUpdates);
  const locked = !!pending || record.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setParam({ q: text.trim() || null });
  };
  const addToSale = (v: StockSize, name: string) =>
    setSale((s) => (s.some((l) => l.variant.id === v.id) ? s.map((l) => (l.variant.id === v.id ? { ...l, qty: l.qty + 1 } : l)) : [...s, { variant: v, name, qty: 1 }]));
  const inSale = (id: string) => sale.find((l) => l.variant.id === id)?.qty ?? 0;
  const count = sale.reduce((n, l) => n + l.qty, 0);
  const counts = list.data?.counts;
  const current = VIEWS.find((v) => v.id === view)!;

  return (
    <AdminPage
      title="Stock"
      description={`What is on the shelf at ${branchName || 'your store'}, size by size.`}
      actions={
        <Button
          variant={restocking ? 'primary' : 'secondary'}
          disabled={locked || saving || tickingAll}
          aria-pressed={restocking}
          onClick={() => {
            setRestocking((r) => !r);
            setPicked(new Map());
          }}
        >
          <PackagePlus className="size-4" aria-hidden />
          {restocking ? 'Done restocking' : 'Restock'}
        </Button>
      }
    >
      {lastSale && <Receipt sale={lastSale} store={branchName} />}
      <Button variant="secondary" disabled={!branchId || locked || sale.length > 0} aria-expanded={showDay}
        onClick={() => setShowDay(!showDay)}>{showDay ? 'Hide daily close' : 'Daily close'}</Button>
      {showDay && <BranchClose key={branchId} branchId={branchId} store={branchName} />}
      <div className="flex flex-wrap items-end gap-3">
        {user?.role === 'admin' ? (
          <Select
            label="Store"
            disabled={locked || saving || tickingAll}
            value={branchId}
            onChange={(e) => {
              setLastSale(null);
              setSaleError(null);
              setTender('cash');
              setBranch(e.target.value);
              setSale([]);
              setPicked(new Map());
            }}
          >
            {(branches.data?.branches ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.shortName}
              </option>
            ))}
          </Select>
        ) : (
          <p className="h-11 content-center text-[15px]">
            Store: <span className="font-semibold">{branchName}</span>
          </p>
        )}
        <form onSubmit={submit} role="search" className="relative min-w-[240px] flex-1">
          <Field
            ref={searchBox}
            label="Scan or search"
            placeholder="Barcode, SKU or product name"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
            autoComplete="off"
            enterKeyHint="search"
            className="[&_input]:pl-10 [&_input]:pr-10"
          />
          <Search aria-hidden className="pointer-events-none absolute bottom-3.5 left-3.5 size-4 text-graphite" />
          {text && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute bottom-2 right-2 grid size-7 place-items-center rounded-full text-graphite hover:bg-stone"
              onClick={() => {
                setText('');
                setParam({ q: null });
                searchBox.current?.focus();
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </form>
        <Select label="Category" value={category} onChange={(e) => setParam({ category: e.target.value || null })}>
          <option value="">All categories</option>
          {(menu.data?.categories ?? []).map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>

      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {VIEWS.map((v) => {
          const n = counts?.[v.id];
          const on = v.id === view;
          const attention = v.id !== 'all' && !!n;
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={on}
              onClick={() => setParam({ view: v.id === 'all' ? null : v.id })}
              className={cx(
                'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
                on ? 'border-obsidian bg-obsidian text-paper' : 'border-[#C9C5BB] hover:border-obsidian',
              )}
            >
              {v.label}
              {n != null && (
                <span
                  className={cx(
                    'tabular rounded-full px-2 py-0.5 text-xs',
                    on ? 'bg-paper/15' : attention ? (v.id === 'out' ? 'bg-vermilion/10 text-vermilion' : 'bg-brass/20') : 'bg-stone',
                  )}
                >
                  {n}
                  <span className="sr-only">{v.id === 'all' ? ' products' : ' sizes'}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!branchId || list.isPending || (list.isPlaceholderData && list.data?.branchId !== branchId) || stepping ? (
        <div aria-busy="true">
          <span role="status" className="sr-only">Loading stock</span>
          <StockGroupsSkeleton />
        </div>
      ) : list.isError ? (
        <ErrorState message={isApiError(list.error) ? list.error.message : undefined} onRetry={() => void list.refetch()} />
      ) : list.data.products.length === 0 ? (
        <EmptyState title={q ? `Nothing found for “${q}”` : current.empty} body={q ? 'Check the SKU, or search by part of the product name.' : undefined} />
      ) : (
        <div className={cx('flex flex-col gap-3 transition-opacity', list.isPlaceholderData && 'opacity-60')}>
          {restocking && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] bg-cobalt/5 px-4 py-3 text-[15px]">
              <span>Tick the sizes that arrived, then set how many to add to each.</span>
              <button type="button" className="font-semibold underline underline-offset-4" disabled={saving || tickingAll} onClick={() => togglePick(pageSizes, !allOnPagePicked)}>
                {allOnPagePicked ? 'Untick this page' : `Tick all ${pageSizes.length} sizes on this page`}
              </button>
              {allInListPicked ? (
                <button type="button" className="font-semibold underline underline-offset-4" disabled={saving || tickingAll} onClick={() => togglePick(allInList!, false)}>
                  Untick all {allInList!.length} sizes
                </button>
              ) : (
                list.data.total > list.data.products.length && (
                  <button type="button" className="font-semibold underline underline-offset-4 disabled:opacity-60" disabled={saving || tickingAll} onClick={() => void tickWholeList()}>
                    {tickingAll ? 'Ticking every size…' : `Tick every size in this list (${list.data.total} products)`}
                  </button>
                )
              )}
            </div>
          )}
          {list.data.products.map((p) => {
            const onHand = p.variants.reduce((n, v) => n + v.onHand, 0);
            const sizes = p.variants.map((v) => ({ id: v.id, label: `${p.name}, ${v.size}` }));
            const pickedHere = sizes.filter((x) => picked.has(x.id)).length;
            return (
              <section key={p.id} aria-label={p.name} className="overflow-hidden rounded-[10px] border border-stone bg-paper">
                <header className="flex items-center gap-3 border-b border-stone px-3 py-2.5">
                  {restocking && (
                    <input
                      type="checkbox"
                      aria-label={`Restock every size of ${p.name}`}
                      className="size-5 shrink-0 accent-obsidian"
                      disabled={saving || tickingAll}
                      checked={pickedHere === sizes.length}
                      ref={(el) => {
                        if (el) el.indeterminate = pickedHere > 0 && pickedHere < sizes.length;
                      }}
                      onChange={(e) => togglePick(sizes, e.target.checked)}
                    />
                  )}
                  <Picture src={p.imageUrl} alt="" sizes="48px" width={48} height={48} className="stage size-12 shrink-0 overflow-hidden rounded-[6px]" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold leading-snug">{p.name}</h2>
                    <p className="text-sm text-graphite">
                      {[p.category, `${onHand} in store`].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  {p.status !== 'active' && <Pill>{human(p.status)}</Pill>}
                </header>
                <table className="w-full text-[15px] max-sm:block">
                  <thead className="sr-only sm:not-sr-only">
                    <tr className="text-left text-xs font-semibold text-graphite">
                      <th scope="col" className="px-3 py-1.5 font-semibold">Size</th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold">Free</th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold">On shelf</th>
                      <th scope="col" className="px-2 py-1.5 text-right font-semibold">Held</th>
                      <th scope="col" className="px-3 py-1.5"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone max-sm:block">
                    {p.variants.map((v) => {
                      const free = v.available - inSale(v.id);
                      const flagged = (view === 'low' && v.low) || (view === 'out' && v.available <= 0) || (view === 'count' && v.needsCount);
                      return (
                        <tr key={v.id} aria-label={`${v.size} ${v.color}`} className={cx('align-middle max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] max-sm:items-center', flagged && 'bg-brass/10')}>
                          <th scope="row" className="px-3 py-2 text-left font-normal">
                            <span className="flex flex-wrap items-center gap-1.5">
                              {restocking && (
                                <input
                                  type="checkbox"
                                  aria-label={`Restock ${v.size}`}
                                  className="mr-1 size-5 accent-obsidian"
                                  disabled={saving || tickingAll}
                                  checked={picked.has(v.id)}
                                  onChange={(e) => togglePick([{ id: v.id, label: `${p.name}, ${v.size}` }], e.target.checked)}
                                />
                              )}
                              <span className="font-semibold">{v.size}</span>
                              {v.available <= 0 ? <Pill tone="bad">Sold out</Pill> : v.low ? <Pill tone="warn">Low</Pill> : null}
                              {v.needsCount && <Pill tone="info">To count</Pill>}
                            </span>
                            <span className="block max-w-[13rem] truncate font-mono text-xs text-graphite sm:max-w-none">{v.sku}</span>
                          </th>
                          <td className="tabular px-2 py-2 text-right text-lg font-bold">
                            {v.available}
                            <span className="block text-[11px] font-normal text-graphite sm:sr-only"> free</span>
                          </td>
                          <td className="tabular px-2 py-2 text-right">
                            {v.onHand}
                            <span className="block text-[11px] text-graphite sm:sr-only"> on shelf</span>
                          </td>
                          <td className={cx('tabular px-2 py-2 text-right', v.reserved ? 'text-cobalt' : 'text-graphite')}>
                            {v.reserved}
                            <span className="block text-[11px] text-graphite sm:sr-only"> held</span>
                            <span className="sr-only"> for online orders</span>
                          </td>
                          <td className={cx('px-3 py-2 max-sm:col-span-4 max-sm:pt-0', restocking && 'max-sm:hidden')}>
                            <span className={cx(restocking && 'hidden')}>
                            <span className="grid grid-cols-[1fr_1fr_auto_auto] gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
                              <Button size="sm" variant="buy" aria-label={`Sell ${v.size}`} disabled={showDay || locked || free < 1} onClick={() => addToSale(v, p.name)}>
                                <ShoppingBag className="size-4" aria-hidden />
                                <span>Sell</span>
                              </Button>
                              <Button size="sm" variant="secondary" aria-label={`Count ${v.size}`} onClick={() => setDialog({ kind: 'count', v, name: p.name })}>
                                <ClipboardCheck className="size-4" aria-hidden />
                                <span>Count</span>
                              </Button>
                              <Button size="sm" variant="ghost" aria-label={`Transfer ${v.size}`} title="Move to another store" onClick={() => setDialog({ kind: 'transfer', v, name: p.name })}>
                                <ArrowLeftRight className="size-4" aria-hidden />
                              </Button>
                              <Button size="sm" variant="ghost" aria-label={`History ${v.size}`} title="History" onClick={() => setDialog({ kind: 'history', v, name: p.name })}>
                                <History className="size-4" aria-hidden />
                              </Button>
                            </span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            );
          })}
          <Pager page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={(n) => setParam({ page: n > 1 ? String(n) : null })} />
        </div>
      )}

      {restocking && picked.size > 0 && (
        <RestockBar
          branchId={branchId}
          picked={picked}
          busy={tickingAll}
          setSaving={setSaving}
          onConfirmed={(ids) => setPicked((prev) => {
            const next = new Map(prev);
            for (const id of ids) next.delete(id);
            return next;
          })}
          onDone={() => setPicked(new Map())}
        />
      )}

      {!restocking && sale.length > 0 && (
        <section aria-labelledby="sale-h" className="sticky bottom-3 z-20 rounded-[10px] border-2 border-vermilion/60 bg-paper p-4 shadow-[0_18px_40px_-20px_rgb(14_17_19/0.45)]">
          <h2 id="sale-h" className="mb-2 font-semibold">
            Sale
          </h2>
          <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto">
            {sale.map((l) => (
              <li key={l.variant.id} className="flex items-center justify-between gap-3 text-[15px]">
                <span className="min-w-0">
                  {l.name}, size {l.variant.size} {l.variant.priceCents != null && usd(l.variant.priceCents * l.qty)}
                  <span className="block font-mono text-xs text-graphite">{l.variant.sku}</span>
                </span>
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={`One less ${l.variant.size}`}
                    className="grid size-8 place-items-center rounded border border-[#C9C5BB]"
                    onClick={() => setSale((s) => s.flatMap((x) => (x.variant.id !== l.variant.id ? [x] : x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : [])))}
                  >
                    <Minus className="size-3.5" aria-hidden />
                  </button>
                  <span className="tabular w-6 text-center font-semibold">{l.qty}</span>
                  <button
                    type="button"
                    aria-label={`One more ${l.variant.size}`}
                    disabled={locked || l.qty >= l.variant.available}
                    className="grid size-8 place-items-center rounded border border-[#C9C5BB] disabled:opacity-40"
                    onClick={() => addToSale(l.variant, l.name)}
                  >
                    <Plus className="size-3.5" aria-hidden />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between gap-3">
            <Select label="Tender" value={tender} disabled={locked} onChange={e => setTender(e.target.value as Tender)}>
              <option value="cash">Cash</option>
              <option value="qr">QR (bank confirmed)</option>
            </Select>
            {sale.every(l => l.variant.priceCents != null) && <strong>Total {usd(sale.reduce((sum, l) => sum + l.qty * l.variant.priceCents, 0))}</strong>}
          </div>
          {pending && !record.isPending && <p role="status">Confirmation missing. Retry this sale to recover its receipt.</p>}
          {saleError && <ErrorState message={saleError} className="mt-3" />}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="buy"
              loading={record.isPending}
              onClick={() => {
                setSaleError(null);
                const attempt = pending ?? { key: newKey(), branchId, sale, tender };
                saveAttempt(attempt);
                record.mutate(
                  { branchId, idempotencyKey: attempt.key, tender: attempt.tender,
                    lines: attempt.sale.map(l => ({ variantId: l.variant.id, qty: l.qty, expectedPriceCents: l.variant.priceCents })) },
                  {
                    onSuccess: (result) => {
                      setLastSale(result);
                      setTender('cash');
                      saveAttempt(null);
                      setSale([]);
                      toast.success('Sale recorded');
                    },
                    onError: (e) => {
                      if (isApiError(e) && [400, 403, 404, 409, 422].includes(e.status)) saveAttempt(null);
                      if (isApiError(e, 'price_changed')) void list.refetch();
                      setSaleError(stockError(e));
                    },
                  },
                );
              }}
            >
              Record sale of {count} {count === 1 ? 'item' : 'items'}
            </Button>
            <Button variant="ghost" disabled={locked} onClick={() => { setSale([]); setSaleError(null); }}>
              Clear
            </Button>
          </div>
        </section>
      )}

      {dialog?.kind === 'count' && <CountDialog v={dialog.v} name={dialog.name} branchId={branchId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'transfer' && <TransferDialog v={dialog.v} branchId={branchId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'history' && <HistoryDialog v={dialog.v} branchId={branchId} onClose={() => setDialog(null)} />}
    </AdminPage>
  );
}
