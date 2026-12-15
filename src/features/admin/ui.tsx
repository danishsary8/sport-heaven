import { useOutletContext } from 'react-router';
import type { ReactNode } from 'react';
import { Seo, cx } from '../../ui';

export function AdminPage({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  const total = useOutletContext<number | null>();
  const prefix = total && total > 0 ? `(${total}) ` : '';
  return (
    <div className="flex flex-col gap-5">
      <Seo title={`${prefix}${title} (admin)`} noindex />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold leading-none">{title}</h1>
          {description && <p className="mt-2 text-[15px] text-graphite">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'info' }) {
  const cls = { neutral: 'bg-stone text-obsidian', good: 'bg-success/10 text-success', warn: 'bg-brass/20 text-obsidian', bad: 'bg-vermilion/10 text-vermilion', info: 'bg-cobalt/10 text-cobalt' }[tone];
  return <span className={cx('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', cls)}>{children}</span>;
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage(p: number): void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-3 text-sm">
      <button type="button" className="rounded-[6px] border border-[#C9C5BB] px-3 py-1.5 font-semibold disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="tabular">
        Page {page} of {pages}
      </span>
      <button type="button" className="rounded-[6px] border border-[#C9C5BB] px-3 py-1.5 font-semibold disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

