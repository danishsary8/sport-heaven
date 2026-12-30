import { AdminRowsSkeleton } from '../AdminSkeletons';
import { useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, EmptyState, QueryView, Select, TextArea, useToast } from '../../../ui';
import { Stars } from '../../catalog/product/Reviews';
import { useIsAdmin } from '../AdminLayout.helpers';
import { patch, useAdminMutation, useAdminQuery } from '../api';
import { AdminPage, Pager, Pill } from '../ui';
import { useStepBack } from '../useStepBack';
import { dateTime, human } from '../ui.helpers';

/** Customer reviews waiting to be checked, and every review with publish / hide / reply. */

type Status = 'pending' | 'published' | 'hidden';
export interface AdminReview {
  id: string;
  productSlug: string;
  productName: string;
  customerId: string;
  customer: string;
  rating: number;
  title: string | null;
  body: string;
  size: string | null;
  status: Status;
  reply: string | null;
  createdAt: string;
  updatedAt: string;
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');
const TONE: Record<Status, 'warn' | 'good' | 'neutral'> = { pending: 'warn', published: 'good', hidden: 'neutral' };

export function ReviewsAdminPage() {
  const [status, setStatus] = useState<Status | ''>('pending');
  const [rating, setRating] = useState('');
  const [page, setPage] = useState(1);
  const data = useAdminQuery<{ reviews: AdminReview[]; total: number; pending: number }>(['reviews'], '/v1/admin/reviews', { status: status || undefined, rating: rating || undefined, page }, { keepPrevious: true });
  // Publishing or hiding the last reviews on a later page empties it: go back rather than say "All caught up".
  const stepping = useStepBack(data.data && !data.isPlaceholderData ? { rows: data.data.reviews.length, total: data.data.total } : undefined, page, 25, setPage);
  return (
    <AdminPage title="Reviews" description={data.data ? `${data.data.pending} waiting to be checked. Only customers who bought a product can review it.` : undefined}>
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Show" value={status} onChange={(e) => (setStatus(e.target.value as Status | ''), setPage(1))}>
          <option value="pending">Waiting</option>
          <option value="published">Published</option>
          <option value="hidden">Hidden</option>
          <option value="">All</option>
        </Select>
        <Select label="Stars" value={rating} onChange={(e) => (setRating(e.target.value), setPage(1))}>
          <option value="">Any</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} star{n === 1 ? '' : 's'}
            </option>
          ))}
        </Select>
      </div>
      <QueryView query={data} skeleton={<AdminRowsSkeleton />} isEmpty={(d) => d.reviews.length === 0 && !stepping} empty={<EmptyState title={status === 'pending' ? 'All caught up' : 'No reviews'} />}>
        {(d) => (
          <>
            <ul className="flex flex-col gap-3">
              {d.reviews.map((r) => (
                <ReviewRow key={r.id} r={r} />
              ))}
            </ul>
            <Pager page={page} pageSize={25} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryView>
    </AdminPage>
  );
}

function ReviewRow({ r }: { r: AdminReview }) {
  const toast = useToast();
  const admin = useIsAdmin();
  const [reply, setReply] = useState(r.reply ?? '');
  const [replying, setReplying] = useState(false);
  const update = useAdminMutation((body: { status?: Status; reply?: string | null }) => patch(`/v1/admin/reviews/${r.id}`, body), [['reviews']]);
  const remove = useAdminMutation(() => apiFetch(`/v1/admin/reviews/${r.id}`, { method: 'DELETE' }), [['reviews']]);
  const act = (body: { status?: Status; reply?: string | null }, done: string) =>
    update.mutate(body, { onSuccess: () => (toast.success(done), 'reply' in body && setReplying(false)), onError: (e) => toast.error(errText(e)) });
  return (
    <li aria-label={`Review of ${r.productName} by ${r.customer}`} className="rounded-[8px] border border-stone p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={r.rating} label={`${r.rating} out of 5`} />
        <Pill tone={TONE[r.status]}>{r.status === 'pending' ? 'Waiting' : human(r.status)}</Pill>
        <Link to={`/p/${r.productSlug}`} target="_blank" className="text-sm font-semibold hover:underline">
          {r.productName}
        </Link>
        <span className="ml-auto text-sm text-graphite">
          <Link to={`/admin/customers/${r.customerId}`} className="hover:underline">
            {r.customer}
          </Link>
          {r.size && ` · size ${r.size}`} · {dateTime(r.updatedAt)}
        </span>
      </div>
      {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
      <p className="mt-1 whitespace-pre-line text-[15px]">{r.body}</p>
      {r.reply && !replying && <p className="mt-2 border-l-2 border-cobalt pl-3 text-[15px]">Our reply: {r.reply}</p>}
      {replying && (
        <div className="mt-3 flex flex-col gap-2">
          <TextArea label="Public reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={1500} rows={2} />
          <div className="flex gap-2">
            <Button size="sm" loading={update.isPending} onClick={() => act({ reply: reply.trim() || null }, reply.trim() ? 'Reply saved' : 'Reply removed')}>
              Save reply
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReplying(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {r.status !== 'published' && (
          <Button size="sm" onClick={() => act({ status: 'published' }, 'Review published')} aria-label={`Publish review by ${r.customer}`}>
            Publish
          </Button>
        )}
        {r.status !== 'hidden' && (
          <Button size="sm" variant="secondary" onClick={() => act({ status: 'hidden' }, 'Review hidden')} aria-label={`Hide review by ${r.customer}`}>
            Hide
          </Button>
        )}
        {!replying && (
          <Button size="sm" variant="secondary" onClick={() => setReplying(true)}>
            {r.reply ? 'Edit reply' : 'Reply'}
          </Button>
        )}
        {admin && (
          <Button
            size="sm"
            variant="ghost"
            className="text-vermilion"
            onClick={() => window.confirm('Delete this review for good?') && remove.mutate(undefined, { onSuccess: () => toast.success('Review deleted'), onError: (e) => toast.error(errText(e)) })}
          >
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}
