import { ArrowLeft, Heart, Mail, MapPin, Phone, Pin, PinOff, Star, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { formatUsd } from '../../../lib/i18n';
import { Button, ErrorState, Field, QueryView, Skeleton, TextArea, cx, useToast } from '../../../ui';
import { patch, post, useAdminMutation, useAdminQuery } from '../api';
import type { AdminUser } from '../types';
import { AdminPage, Pill, dateTime, human } from '../ui';

/** One page per customer: who they are, what they bought, points, returns, addresses and private staff notes. */

export interface CustomerProfile {
  user: AdminUser & { createdAt: string; preferredBootSize?: string | null; preferredJerseySize?: string | null };
  stats: { orders: number; paidOrders: number; spendCents: number; refundedCents: number; averageCents: number; firstOrderAt: string | null; lastOrderAt: string | null; wishlist: number };
  loyalty: { points: number; lifetimeSpendCents: number; tier: string };
  ledger: { id: number; delta: number; reason: string; note: string | null; orderNumber: string | null; createdAt: string }[];
  orders: { number: string; status: string; paymentStatus: string; paymentMethod: string; fulfillment: string; totalCents: number; items: number; guest: boolean; createdAt: string }[];
  returns: { number: string; status: string; resolution: string; refundCents: number; orderNumber: string; createdAt: string }[];
  addresses: { id: string; label: string; recipientName: string; phone: string; street: string; landmark: string | null; province: string; isDefault: boolean }[];
  notes: { id: string; body: string; pinned: boolean; authorId: string | null; author: string | null; createdAt: string }[];
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');
const day = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Phnom_Penh' }).format(new Date(iso));

const STATUS_TONE: Record<string, 'good' | 'warn' | 'bad' | 'info' | 'neutral'> = {
  completed: 'good',
  delivered: 'good',
  cancelled: 'bad',
  expired: 'neutral',
  pending_payment: 'warn',
  awaiting_pickup_payment: 'warn',
};
const REASON: Record<string, string> = { order_paid: 'Order paid', rma_reversal: 'Return', order_cancelled: 'Order cancelled', admin: 'Adjusted by staff' };

/** A short, honest label for how valuable and how recent a customer is. */
export function customerBadges(p: Pick<CustomerProfile, 'stats' | 'loyalty'>, now = Date.now()): string[] {
  const out: string[] = [];
  if (p.stats.paidOrders === 0) out.push('No paid orders yet');
  else if (p.stats.paidOrders === 1) out.push('First-time buyer');
  else if (p.stats.paidOrders >= 5) out.push('Regular');
  if (p.stats.lastOrderAt && now - new Date(p.stats.lastOrderAt).getTime() > 180 * 86_400_000) out.push('Not seen in 6 months');
  if (p.stats.refundedCents > 0) out.push('Has refunds');
  return out;
}

export function CustomerPage() {
  const { id = '' } = useParams();
  const profile = useAdminQuery<CustomerProfile>(['customer', id], `/v1/admin/customers/${encodeURIComponent(id)}`);
  return (
    <QueryView query={profile} skeleton={<Skeleton className="h-96 w-full" />}>
      {(p) => <Profile p={p} />}
    </QueryView>
  );
}

function Card({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-[8px] border border-stone p-4', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[8px] bg-chalk p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-graphite">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular">{value}</p>
      {sub && <p className="text-xs text-graphite">{sub}</p>}
    </div>
  );
}

function Profile({ p }: { p: CustomerProfile }) {
  const u = p.user;
  const name = u.fullName ?? u.phone ?? u.email ?? 'Customer';
  const badges = customerBadges(p);
  return (
    <AdminPage
      title={name}
      description={`Customer since ${day(u.createdAt)}`}
      actions={
        <button type="button" onClick={() => history.back()} className="inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
          <ArrowLeft aria-hidden className="size-4" /> Back
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        {u.phone && (
          <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1.5 tabular underline underline-offset-4">
            <Phone aria-hidden className="size-4" /> {u.phone}
          </a>
        )}
        {u.email && (
          <a href={`mailto:${u.email}`} className="inline-flex items-center gap-1.5 underline underline-offset-4">
            <Mail aria-hidden className="size-4" /> {u.email}
          </a>
        )}
        {u.role !== 'customer' && <Pill tone="info">{human(u.role)}</Pill>}
        {badges.map((b) => (
          <Pill key={b} tone={b === 'Regular' ? 'good' : b === 'Has refunds' ? 'warn' : 'neutral'}>
            {b}
          </Pill>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Spent" value={formatUsd(p.stats.spendCents)} sub={p.stats.refundedCents ? `${formatUsd(p.stats.refundedCents)} refunded` : undefined} />
        <Stat label="Orders" value={String(p.stats.orders)} sub={`${p.stats.paidOrders} paid`} />
        <Stat label="Average order" value={p.stats.averageCents ? formatUsd(p.stats.averageCents) : '–'} />
        <Stat label="Last order" value={p.stats.lastOrderAt ? day(p.stats.lastOrderAt) : '–'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-5">
          <Notes p={p} />
          <Card title="Orders" aside={<span className="text-sm text-graphite">{p.orders.length === 50 ? 'Latest 50' : `${p.orders.length}`}</span>}>
            {p.orders.length === 0 ? (
              <p className="text-graphite">No orders yet.</p>
            ) : (
              <ul className="divide-y divide-stone">
                {p.orders.map((o) => (
                  <li key={o.number}>
                    <Link to={`/admin/orders/${o.number}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 hover:bg-chalk">
                      <span className="font-mono font-semibold">{o.number}</span>
                      <span className="text-sm text-graphite">{dateTime(o.createdAt)}</span>
                      {o.guest && <Pill>Guest checkout</Pill>}
                      <span className="ml-auto flex items-center gap-2">
                        <Pill tone={STATUS_TONE[o.status] ?? 'info'}>{human(o.status)}</Pill>
                        <span className="w-20 text-right font-semibold tabular">{formatUsd(o.totalCents)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Returns">
            {p.returns.length === 0 ? (
              <p className="text-graphite">No returns.</p>
            ) : (
              <ul className="divide-y divide-stone">
                {p.returns.map((r) => (
                  <li key={r.number} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="font-mono font-semibold">{r.number}</span>
                    <span className="text-sm text-graphite">
                      {human(r.resolution)} for {r.orderNumber}, {day(r.createdAt)}
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                      <Pill tone={r.status === 'rejected' ? 'bad' : r.status === 'requested' ? 'warn' : 'neutral'}>{human(r.status)}</Pill>
                      {r.refundCents > 0 && <span className="tabular">{formatUsd(r.refundCents)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-5">
          <CreditCard customerId={u.id} />
          <Card title="Points" aside={<Pill tone="info">{human(p.loyalty.tier)}</Pill>}>
            <p className="flex items-baseline gap-2">
              <Star aria-hidden className="size-5 self-center text-brass" />
              <span className="font-display text-3xl font-bold tabular">{p.loyalty.points}</span>
              <span className="text-graphite">points</span>
            </p>
            {p.ledger.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                {p.ledger.slice(0, 8).map((l) => (
                  <li key={l.id} className="flex justify-between gap-2">
                    <span className="text-graphite">
                      {REASON[l.reason] ?? human(l.reason)}
                      {l.orderNumber ? ` · ${l.orderNumber}` : ''}
                    </span>
                    <span className={cx('font-semibold tabular', l.delta < 0 ? 'text-vermilion' : 'text-success')}>
                      {l.delta > 0 ? '+' : ''}
                      {l.delta}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Addresses">
            {p.addresses.length === 0 ? (
              <p className="text-graphite">No saved addresses.</p>
            ) : (
              <ul className="flex flex-col gap-3 text-[15px]">
                {p.addresses.map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-graphite" />
                    <span>
                      <span className="font-semibold">{a.label}</span> {a.isDefault && <Pill>Default</Pill>}
                      <span className="block">
                        {a.recipientName}, <span className="tabular">{a.phone}</span>
                      </span>
                      <span className="block text-graphite">
                        {a.street}
                        {a.landmark ? ` (${a.landmark})` : ''}, {a.province}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Preferences">
            <dl className="grid grid-cols-2 gap-2 text-[15px]">
              <dt className="text-graphite">Boot size</dt>
              <dd>{u.preferredBootSize ?? '–'}</dd>
              <dt className="text-graphite">Shirt size</dt>
              <dd>{u.preferredJerseySize ?? '–'}</dd>
              <dt className="text-graphite">Wishlist</dt>
              <dd className="inline-flex items-center gap-1">
                <Heart aria-hidden className="size-4 text-graphite" /> {p.stats.wishlist}
              </dd>
            </dl>
          </Card>
        </aside>
      </div>
    </AdminPage>
  );
}

function Notes({ p }: { p: CustomerProfile }) {
  const toast = useToast();
  const me = useAuth().user;
  const base = `/v1/admin/customers/${p.user.id}/notes`;
  const key = [['customer', p.user.id]];
  const add = useAdminMutation((body: string) => post(base, { body }), key);
  const pin = useAdminMutation(({ id, pinned }: { id: string; pinned: boolean }) => patch(`${base}/${id}`, { pinned }), key);
  const remove = useAdminMutation((id: string) => apiFetch(`${base}/${id}`, { method: 'DELETE' }), key);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError('Write a note first.');
    setError(null);
    add.mutate(text.trim(), { onSuccess: () => setText(''), onError: (er) => setError(errText(er)) });
  };
  return (
    <Card title="Staff notes" aside={<span className="text-sm text-graphite">Only staff see these</span>}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
        <TextArea label="New note" value={text} maxLength={1000} rows={2} onChange={(e) => setText(e.target.value)} placeholder="e.g. Wears EU 42, prefers Telegram, collects at BKK1" />
        {error && <ErrorState message={error} />}
        <Button type="submit" size="sm" loading={add.isPending} className="self-start">
          Add note
        </Button>
      </form>
      {p.notes.length === 0 ? (
        <p className="mt-3 text-graphite">No notes yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {p.notes.map((n) => (
            <li key={n.id} aria-label={`Note: ${n.body}`} className={cx('rounded-[8px] border p-3', n.pinned ? 'border-brass/60 bg-brass/10' : 'border-stone')}>
              <p className="whitespace-pre-wrap text-[15px]">{n.body}</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-graphite">
                <span>
                  {n.author ?? 'Former staff'} · {dateTime(n.createdAt)}
                </span>
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    aria-label={n.pinned ? 'Unpin note' : 'Pin note'}
                    onClick={() => pin.mutate({ id: n.id, pinned: !n.pinned }, { onError: (e) => toast.error(errText(e)) })}
                    className="grid size-8 place-items-center rounded hover:bg-stone"
                  >
                    {n.pinned ? <PinOff aria-hidden className="size-4" /> : <Pin aria-hidden className="size-4" />}
                  </button>
                  {(me?.role === 'admin' || me?.id === n.authorId) && (
                    <button
                      type="button"
                      aria-label="Delete note"
                      onClick={() => window.confirm('Delete this note?') && remove.mutate(n.id, { onError: (e) => toast.error(errText(e)) })}
                      className="grid size-8 place-items-center rounded hover:bg-stone"
                    >
                      <Trash2 aria-hidden className="size-4 text-vermilion" />
                    </button>
                  )}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

interface CreditData {
  balanceCents: number;
  history: { id: number; deltaCents: number; label: string; note: string | null; orderNumber: string | null; createdAt: string }[];
}

/** Store credit: balance and history for staff; admins can add or take away credit with a reason. */
function CreditCard({ customerId }: { customerId: string }) {
  const toast = useToast();
  const admin = useAuth().user?.role === 'admin';
  const credit = useAdminQuery<CreditData>(['customer', customerId, 'credit'], `/v1/admin/customers/${customerId}/credit`);
  const adjust = useAdminMutation((body: { deltaCents: number; note: string }) => post(`/v1/admin/customers/${customerId}/credit`, body), [['customer', customerId]]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount.replace(/[$\s,]/g, ''));
    if (!Number.isFinite(n) || n === 0) return setError('Enter an amount like 10 or -5.');
    if (note.trim().length < 3) return setError('Say why, so the team knows later.');
    setError(null);
    adjust.mutate(
      { deltaCents: Math.round(n * 100), note: note.trim() },
      { onSuccess: () => (toast.success(n > 0 ? 'Credit added' : 'Credit taken away'), setAmount(''), setNote('')), onError: (er) => setError(errText(er)) },
    );
  };
  return (
    <Card title="Store credit">
      <p className="font-display text-3xl font-bold tabular">{credit.data ? formatUsd(credit.data.balanceCents) : '…'}</p>
      {credit.data && credit.data.history.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
          {credit.data.history.slice(0, 8).map((h) => (
            <li key={h.id} className="flex justify-between gap-2">
              <span className="min-w-0 truncate text-graphite" title={h.note ?? undefined}>
                {h.label}
                {h.orderNumber ? ` · ${h.orderNumber}` : h.note ? ` · ${h.note}` : ''}
              </span>
              <span className={cx('shrink-0 font-semibold tabular', h.deltaCents < 0 ? 'text-vermilion' : 'text-success')}>
                {h.deltaCents > 0 ? '+' : '−'}
                {formatUsd(Math.abs(h.deltaCents))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {admin && (
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-2 border-t border-stone pt-3">
          <Field label="Add credit (USD, use − to take away)" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="10" />
          <Field label="Reason" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. Sorry for the late delivery" />
          {error && <ErrorState message={error} />}
          <Button type="submit" size="sm" loading={adjust.isPending} className="self-start">
            Save credit
          </Button>
        </form>
      )}
    </Card>
  );
}
