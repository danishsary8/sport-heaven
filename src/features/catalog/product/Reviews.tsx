import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { apiFetch, isApiError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { formatDate, useI18n } from '../../../lib/i18n';
import { Button, Field, TextArea, cx } from '../../../ui';
import { TextListSkeleton } from '../../shell/skeletons';

/** Published reviews with a star summary, and a form for customers who bought the product. */

export interface ReviewsData {
  summary: { average: number | null; count: number; distribution: { stars: number; count: number }[] };
  reviews: { id: string; rating: number; title: string | null; body: string; size: string | null; author: string; reply: string | null; createdAt: string }[];
}
interface OwnReview {
  canReview: boolean;
  review: { id: string; rating: number; title: string | null; body: string; status: 'pending' | 'published' | 'hidden' } | null;
}

export function useReviews(slug: string) {
  return useQuery({
    queryKey: ['catalog', 'reviews', slug],
    queryFn: ({ signal }) => apiFetch<ReviewsData>(`/v1/catalog/products/${encodeURIComponent(slug)}/reviews`, { signal }),
  });
}

/** Five stars, filled to the rating (halves rounded to the nearest whole star), with the number for screen readers. */
export function Stars({ value, className, label }: { value: number; className?: string; label?: string }) {
  const full = Math.round(value);
  return (
    <span role="img" aria-label={label ?? `${value} / 5`} className={cx('inline-flex gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={cx('size-4', i <= full ? 'fill-obsidian text-obsidian' : 'fill-transparent text-[#B9B5AB]')} />
      ))}
    </span>
  );
}

export function ReviewsSection({ slug }: { slug: string }) {
  const { t, lang } = useI18n();
  const reviews = useReviews(slug);
  const s = reviews.data?.summary;
  const list = reviews.data?.reviews ?? [];
  if (reviews.isError) return null;
  return (
    <section aria-labelledby="reviews-title" id="reviews" className="mx-auto mt-14 max-w-[1320px] px-4 lg:px-8">
      <h2 id="reviews-title" className="font-display text-3xl font-bold">
        {t('rev.title')}
      </h2>
      <div className="mt-5 grid gap-10 lg:grid-cols-[1fr_1.6fr]">
        <div className="flex flex-col gap-6">
          {s && s.count > 0 ? (
            <div>
              <p className="flex items-center gap-3">
                <span className="font-display text-5xl font-bold leading-none">{s.average?.toFixed(1)}</span>
                <span>
                  <Stars value={s.average ?? 0} label={t('rev.outOf', { avg: String(s.average) })} />
                  <span className="block text-sm text-graphite">{s.count === 1 ? t('rev.countOne') : t('rev.count', { n: String(s.count) })}</span>
                </span>
              </p>
              <ul className="mt-4 flex flex-col gap-1.5">
                {s.distribution.map((d) => (
                  <li key={d.stars} className="flex items-center gap-2 text-sm">
                    <span className="w-14 shrink-0 text-graphite">{d.stars === 1 ? t('rev.starsOne') : t('rev.stars', { n: String(d.stars) })}</span>
                    <span aria-hidden className="h-2 flex-1 rounded-full bg-stone/70">
                      <span className="block h-2 rounded-full bg-obsidian" style={{ width: `${s.count ? (d.count / s.count) * 100 : 0}%` }} />
                    </span>
                    <span className="w-6 text-right tabular text-graphite">{d.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            reviews.isPending ? <TextListSkeleton n={2} /> : <p className="text-graphite">{t('rev.none')}</p>
          )}
          <WriteReview slug={slug} />
        </div>
        {list.length > 0 && (
          <ul className="divide-y divide-stone">
            {list.map((r) => (
              <li key={r.id} className="py-4 first:pt-0">
                <Stars value={r.rating} />
                {r.title && <p className="mt-1.5 font-semibold">{r.title}</p>}
                <p className="mt-1 whitespace-pre-line text-[15px]">{r.body}</p>
                <p className="mt-2 text-sm text-graphite">
                  {r.author} · {formatDate(r.createdAt, lang)}
                  {r.size && ` · ${t('rev.bought', { size: r.size })}`}
                </p>
                {r.reply && (
                  <p className="mt-2 border-l-2 border-cobalt pl-3 text-[15px]">
                    <span className="block text-sm font-semibold">{t('rev.reply')}</span>
                    {r.reply}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function WriteReview({ slug }: { slug: string }) {
  const { t } = useI18n();
  const { status } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const member = status === 'member';
  const own = useQuery({
    queryKey: ['me', 'review', slug],
    queryFn: ({ signal }) => apiFetch<OwnReview>(`/v1/me/reviews/${encodeURIComponent(slug)}`, { signal }),
    enabled: member,
  });
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<{ rating?: string; body?: string }>({});
  const send = useMutation({
    mutationFn: (v: { rating: number; title?: string; body: string }) => apiFetch(`/v1/me/reviews/${encodeURIComponent(slug)}`, { method: 'PUT', body: v }),
    onSuccess: () => {
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['me', 'review', slug] });
    },
  });

  if (status === 'loading') return null;
  if (!member) {
    return (
      <Link to="/sign-in" state={{ from: `${location.pathname}#reviews` }} className="self-start font-semibold underline underline-offset-4">
        {t('rev.signIn')}
      </Link>
    );
  }
  if (!own.data) return null;
  if (!own.data.canReview) return <p className="text-sm text-graphite">{t('rev.onlyBuyers')}</p>;

  const mine = own.data.review;
  if (!open) {
    return (
      <div className="flex flex-col items-start gap-2">
        {send.isSuccess ? (
          <p role="status" className="rounded-[8px] bg-stone p-3 text-[15px]">
            {t('rev.thanks')}
          </p>
        ) : (
          mine?.status === 'pending' && <p className="text-sm text-graphite">{t('rev.pending')}</p>
        )}
        <Button
          variant="secondary"
          onClick={() => {
            setRating(mine?.rating ?? 0);
            setTitle(mine?.title ?? '');
            setBody(mine?.body ?? '');
            setErrors({});
            setOpen(true);
          }}
        >
          {mine ? t('rev.edit') : t('rev.write')}
        </Button>
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = { rating: rating ? undefined : t('rev.needRating'), body: body.trim().length >= 10 ? undefined : t('rev.needBody') };
    setErrors(next);
    if (next.rating || next.body) return;
    send.mutate({ rating, body: body.trim(), ...(title.trim() ? { title: title.trim() } : {}) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-[10px] border border-stone p-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{t('rev.rating')}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-1">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" />
              <span className="sr-only">{n === 1 ? t('rev.starsOne') : t('rev.stars', { n: String(n) })}</span>
              <Star aria-hidden className={cx('size-8 rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-obsidian', n <= rating ? 'fill-obsidian text-obsidian' : 'fill-transparent text-[#B9B5AB]')} />
            </label>
          ))}
        </div>
        {errors.rating && <p className="mt-1 text-sm font-medium text-vermilion">{errors.rating}</p>}
      </fieldset>
      <Field label={t('rev.headline')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
      <TextArea label={t('rev.body')} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} rows={4} error={errors.body} hint={t('rev.bodyHint')} />
      {send.isError && <p role="alert" className="text-sm font-medium text-vermilion">{isApiError(send.error) ? send.error.message : t('common.error')}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={send.isPending}>
          {t('rev.send')}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t('rev.cancel')}
        </Button>
      </div>
    </form>
  );
}
