import { cx } from './cx';
import { Skeleton } from './States';

/**
 * Loading shapes that mirror the real pages, so nothing jumps when the content arrives. Each one uses the same
 * containers, columns and corner radii as the page it stands in for. Imported straight from here by the pages
 * (not from the ui index), so they load with each page instead of with the first screen.
 */

const PAGE = 'mx-auto w-full max-w-[1320px] px-4 lg:px-8';
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A page heading: the display title and a short line under it. */
export function TitleSkeleton({ sub = true, className }: { sub?: boolean; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <Skeleton className="h-10 w-3/5 max-w-[360px] rounded-[4px] sm:h-12" />
      {sub && <Skeleton className="h-4 w-4/5 max-w-[420px]" />}
    </div>
  );
}

/** Text lines of a paragraph; the last one shorter, as real text ends. */
export function LinesSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-2.5', className)}>
      {range(lines).map((i) => (
        <Skeleton key={i} className={cx('h-3.5', i === lines - 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  );
}

/** One row of a list: a photo, two lines, and a price or status on the right (orders, bag lines, returns). */
export function RowSkeleton({ thumb = true, className }: { thumb?: boolean; className?: string }) {
  return (
    <div className={cx('flex items-center gap-4 py-4', className)}>
      {thumb && <Skeleton className="size-16 shrink-0 rounded-[10px] sm:size-20" />}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-2/5" />
      </div>
      <Skeleton className="h-5 w-16 shrink-0" />
    </div>
  );
}

/** A list of rows divided by hairlines. */
export function ListSkeleton({ rows = 4, thumb = true, className }: { rows?: number; thumb?: boolean; className?: string }) {
  return (
    <div className={cx('divide-y divide-stone', className)}>
      {range(rows).map((i) => (
        <RowSkeleton key={i} thumb={thumb} />
      ))}
    </div>
  );
}

/** Labelled form fields (profile, admin forms, settings). */
export function FormSkeleton({ fields = 4, columns = 1, className }: { fields?: number; columns?: 1 | 2; className?: string }) {
  return (
    <div className={cx('grid gap-5', columns === 2 && 'sm:grid-cols-2', className)}>
      {range(fields).map((i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-12 w-full rounded-[8px]" />
        </div>
      ))}
      <Skeleton className={cx('mt-1 h-11 w-36 rounded-full', columns === 2 && 'sm:col-span-2')} />
    </div>
  );
}

/** A table: the header row and lines of cells (admin lists). Narrow screens show cards, so it collapses to rows. */
export function TableSkeleton({ rows = 6, cols = 5, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-[14px] border border-stone', className)}>
      <div className="hidden gap-4 border-b border-stone bg-chalk px-4 py-3 md:grid" style={{ gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)` }}>
        {range(cols).map((i) => (
          <Skeleton key={i} className="h-3 w-2/3" />
        ))}
      </div>
      <div className="divide-y divide-stone">
        {range(rows).map((r) => (
          <div key={r} className="flex flex-col gap-2 px-4 py-4 md:grid md:items-center md:gap-4" style={{ gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)` }}>
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-[8px]" />
              <Skeleton className="h-4 w-3/4" />
            </div>
            {range(cols - 1).map((c) => (
              <Skeleton key={c} className={cx('h-3.5', c % 2 ? 'w-1/2' : 'w-2/3')} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Number tiles (admin overview, points). */
export function StatsSkeleton({ n = 4, className }: { n?: number; className?: string }) {
  return (
    <div className={cx('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>
      {range(n).map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-[14px] border border-stone p-4">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-20 rounded-[4px]" />
        </div>
      ))}
    </div>
  );
}

/** Product cards for a rail or grid (the same shape as ProductCard). */
export function CardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="aspect-[4/5] w-full rounded-[14px]" />
      <Skeleton className="mt-1 h-3.5 w-1/2" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-5 w-20" />
    </div>
  );
}

/** A summary card: lines of label and amount, a total, and a button (bag, checkout, order totals). */
export function SummarySkeleton({ className }: { className?: string }) {
  return (
    <div className={cx('flex flex-col gap-4 rounded-[16px] bg-chalk p-5 sm:p-6', className)}>
      <Skeleton className="h-7 w-40 rounded-[4px]" />
      {range(3).map((i) => (
        <div key={i} className="flex justify-between">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 w-14" />
        </div>
      ))}
      <div className="flex items-end justify-between border-t border-dashed border-[#D6D2C8] pt-4">
        <Skeleton className="h-4 w-14" />
        <Skeleton className="h-8 w-28 rounded-[4px]" />
      </div>
      <Skeleton className="h-12 w-full rounded-[10px]" />
    </div>
  );
}

/** The bag page: its lines on the left, the summary on the right (below on phones). */
export function BagSkeleton() {
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <ListSkeleton rows={3} />
      <SummarySkeleton className="h-fit" />
    </div>
  );
}

/** Checkout: the numbered step cards, then the order summary. */
export function CheckoutSkeleton() {
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
      <div className="flex flex-col gap-4">
        {range(3).map((i) => (
          <div key={i} className="flex flex-col gap-4 rounded-[16px] border border-stone p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-7 w-40 rounded-[4px]" />
            </div>
            <Skeleton className="h-14 w-full rounded-[12px]" />
            <Skeleton className="h-14 w-full rounded-[12px]" />
          </div>
        ))}
      </div>
      <SummarySkeleton className="h-fit" />
    </div>
  );
}

/** The pay page: the KHQR card beside the amount and steps. */
export function PaySkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[440px_minmax(0,1fr)] lg:gap-8">
      <div className="overflow-hidden rounded-[18px] border border-stone">
        <Skeleton className="h-16 w-full rounded-none" />
        <div className="flex flex-col items-center gap-4 p-6">
          <Skeleton className="h-4 w-28 self-start" />
          <Skeleton className="h-9 w-36 self-start rounded-[4px]" />
          <Skeleton className="mt-2 aspect-square w-full max-w-[300px] rounded-[10px]" />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-40 w-full rounded-[18px]" />
        <Skeleton className="h-14 w-full rounded-[12px]" />
        <div className="flex flex-col gap-4 rounded-[18px] border border-stone p-5">
          {range(3).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** An order: its items and totals, with progress and delivery on the side. */
export function OrderSkeleton() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
      <div className="flex flex-col gap-2 rounded-[16px] border border-stone p-5 sm:p-6">
        <Skeleton className="h-7 w-28 rounded-[4px]" />
        <ListSkeleton rows={2} />
        <div className="mt-2 flex flex-col gap-3 border-t border-stone pt-4">
          {range(3).map((i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 rounded-[16px] bg-chalk p-5 sm:p-6">
          <Skeleton className="h-7 w-32 rounded-[4px]" />
          {range(3).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-3 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
          ))}
        </div>
        <Skeleton className="h-32 w-full rounded-[16px]" />
      </div>
    </div>
  );
}

/** Store cards: name, address lines and a map link. */
export function StoresSkeleton({ n = 3, className }: { n?: number; className?: string }) {
  return (
    <div className={cx('grid gap-4 md:grid-cols-3', className)}>
      {range(n).map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-[16px] border border-stone p-5">
          <Skeleton className="h-6 w-2/3 rounded-[4px]" />
          <LinesSkeleton lines={3} />
          <Skeleton className="mt-2 h-10 w-40 rounded-full" />
        </div>
      ))}
    </div>
  );
}
