import { cx } from '../../ui';
import { ProductCardSkeleton } from '../catalog/ProductCardSkeleton';

/**
 * Loading placeholders shaped like the page that is coming, so nothing jumps when it arrives.
 * All are aria-hidden: the surrounding QueryView (or aria-busy wrapper) tells screen readers "Loading".
 */

const Bone = ({ className }: { className?: string }) => <div className={cx('skeleton rounded-[6px]', className)} />;

/** Product cards in the shop grid. */
export function CardGridSkeleton({ n = 8, className }: { n?: number; className?: string }) {
  return (
    <div aria-hidden className={cx('grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5', className)}>
      {Array.from({ length: n }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** A heading with a short line under it. */
export function TitleSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      <Bone className={cx('h-10', wide ? 'w-2/3' : 'w-56')} />
      <Bone className="h-4 w-72 max-w-full" />
    </div>
  );
}

/** Home: hero banner, category tiles and a row of products. */
export function HomeSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-10 pb-10">
      <div className="skeleton relative h-[52vh] min-h-[320px] w-full">
        <div className="absolute bottom-8 left-4 flex w-[min(520px,80%)] flex-col gap-3 lg:left-8">
          <div className="h-12 w-4/5 rounded-[6px] bg-paper/50" />
          <div className="h-5 w-3/5 rounded-[6px] bg-paper/40" />
          <div className="mt-2 h-12 w-40 rounded-[8px] bg-paper/60" />
        </div>
      </div>
      <HomeSectionsSkeleton />
    </div>
  );
}

export function HomeSectionsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-10">
      <div className="mx-auto w-full max-w-[1320px] px-4 lg:px-8">
        <Bone className="h-8 w-56" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Bone key={i} className="aspect-square rounded-[12px]" />
          ))}
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1320px] px-4 lg:px-8">
        <Bone className="h-8 w-48" />
        <CardGridSkeleton n={4} className="mt-5" />
      </div>
    </div>
  );
}

/** Product page: gallery on the left, buy box on the right. */
export function ProductPageSkeleton() {
  return (
    <div aria-hidden className="mx-auto grid max-w-[1320px] gap-6 px-4 py-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3">
        <Bone className="aspect-[4/5] w-full rounded-[12px] lg:aspect-square" />
        <div className="hidden gap-3 lg:flex">
          {Array.from({ length: 4 }, (_, i) => (
            <Bone key={i} className="size-20 rounded-[8px]" />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Bone className="h-7 w-28 rounded-full" />
          <Bone className="h-7 w-16 rounded-full" />
        </div>
        <Bone className="mt-2 h-4 w-20" />
        <Bone className="h-9 w-11/12" />
        <Bone className="h-9 w-2/3" />
        <Bone className="mt-1 h-8 w-28" />
        <div className="mt-5 flex items-center justify-between">
          <Bone className="h-4 w-12" />
          <Bone className="h-4 w-20" />
        </div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {Array.from({ length: 8 }, (_, i) => (
            <Bone key={i} className="h-12" />
          ))}
        </div>
        <Bone className="mt-5 h-13 w-full rounded-[10px]" />
        <div className="mt-4 flex flex-col gap-2">
          <Bone className="h-4 w-3/4" />
          <Bone className="h-4 w-2/3" />
          <Bone className="h-4 w-1/2" />
        </div>
      </div>
    </div>
  );
}

/** Bag lines: photo, name, size, price. */
function LineSkeleton() {
  return (
    <div className="flex gap-4 py-4">
      <Bone className="h-28 w-22 shrink-0 rounded-[10px]" />
      <div className="flex flex-1 flex-col gap-2">
        <Bone className="h-4 w-1/3" />
        <Bone className="h-5 w-4/5" />
        <Bone className="h-4 w-1/4" />
        <div className="mt-auto flex justify-between">
          <Bone className="h-9 w-28 rounded-[8px]" />
          <Bone className="h-5 w-16" />
        </div>
      </div>
    </div>
  );
}

/** An order summary box: a few lines and a big total. */
function SummarySkeleton() {
  return (
    <div className="flex h-fit flex-col gap-3 rounded-[14px] border border-stone p-5">
      <Bone className="h-7 w-40" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex justify-between">
          <Bone className="h-4 w-24" />
          <Bone className="h-4 w-14" />
        </div>
      ))}
      <div className="mt-2 flex items-end justify-between border-t border-dashed border-stone pt-4">
        <Bone className="h-5 w-16" />
        <Bone className="h-9 w-28" />
      </div>
      <Bone className="mt-2 h-13 w-full rounded-[10px]" />
    </div>
  );
}

/** Bag page: lines and the summary. */
export function BagSkeleton({ lines = 2 }: { lines?: number }) {
  return (
    <div aria-hidden className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="divide-y divide-stone">
        {Array.from({ length: lines }, (_, i) => (
          <LineSkeleton key={i} />
        ))}
      </div>
      <SummarySkeleton />
    </div>
  );
}

/** Small bag drawer: just the lines. */
export function DrawerLinesSkeleton() {
  return (
    <div aria-hidden className="divide-y divide-stone">
      <LineSkeleton />
      <LineSkeleton />
    </div>
  );
}

/** Checkout: numbered steps with fields, and the summary. */
export function CheckoutSkeleton() {
  return (
    <div aria-hidden className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex flex-col gap-8">
        {[3, 2, 2].map((fields, s) => (
          <div key={s} className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Bone className="size-8 rounded-full" />
              <Bone className="h-6 w-40" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: fields }, (_, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <Bone className="h-4 w-24" />
                  <Bone className="h-12 w-full rounded-[8px]" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <SummarySkeleton />
    </div>
  );
}

/** Order page: status banner, progress, items and totals. */
export function OrderSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-[14px] border border-stone p-5">
        <Bone className="h-4 w-32" />
        <Bone className="h-8 w-2/3" />
        <Bone className="h-4 w-1/2" />
        <div className="mt-3 flex items-center gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-1 items-center gap-2">
              <Bone className="size-6 shrink-0 rounded-full" />
              <Bone className="h-1.5 flex-1 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="divide-y divide-stone">
          <LineSkeleton />
          <LineSkeleton />
        </div>
        <SummarySkeleton />
      </div>
    </div>
  );
}

/** Pay page: amount, QR code and the method buttons. */
export function PaySkeleton() {
  return (
    <div aria-hidden className="mx-auto flex max-w-[480px] flex-col items-center gap-4 py-4">
      <Bone className="h-4 w-32" />
      <Bone className="h-10 w-44" />
      <Bone className="mt-2 size-64 rounded-[16px]" />
      <Bone className="h-4 w-56" />
      <div className="mt-4 grid w-full grid-cols-2 gap-3">
        <Bone className="h-12 rounded-[10px]" />
        <Bone className="h-12 rounded-[10px]" />
      </div>
    </div>
  );
}

/** A list of cards (orders, returns, addresses, stores). */
export function CardListSkeleton({ n = 3, tall = false }: { n?: number; tall?: boolean }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={cx('flex flex-col gap-2.5 rounded-[12px] border border-stone p-4', tall && 'gap-3 p-5')}>
          <div className="flex items-center justify-between gap-3">
            <Bone className="h-5 w-40" />
            <Bone className="h-6 w-20 rounded-full" />
          </div>
          <Bone className="h-4 w-2/3" />
          {tall && <Bone className="h-4 w-1/2" />}
          <div className="flex gap-2 pt-1">
            <Bone className="size-12 rounded-[8px]" />
            <Bone className="size-12 rounded-[8px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A form: label + field pairs and a button. */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div aria-hidden className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Bone className="h-4 w-24" />
          <Bone className="h-12 w-full rounded-[8px]" />
        </div>
      ))}
      <Bone className="h-12 w-40 rounded-[10px] sm:col-span-2" />
    </div>
  );
}

/** Points: the tier card and the history. */
export function PointsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <TierCardSkeleton />
      <div className="flex flex-col divide-y divide-stone">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex justify-between py-3">
            <Bone className="h-4 w-1/2" />
            <Bone className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The dark membership card at the top of the account pages. */
export function TierCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-[16px] bg-[#2A2E31] p-6">
      <div className="h-4 w-24 rounded-[6px] bg-paper/15" />
      <div className="h-10 w-40 rounded-[6px] bg-paper/20" />
      <div className="mt-2 h-2 w-full rounded-full bg-paper/15" />
      <div className="h-3 w-1/2 rounded-[6px] bg-paper/10" />
    </div>
  );
}

/** Account area while sign-in is checked: menu and a page. */
export function AccountSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto grid max-w-[1120px] gap-8 px-4 py-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8">
      <div aria-hidden className="flex gap-2 overflow-hidden lg:flex-col">
        {Array.from({ length: 6 }, (_, i) => (
          <Bone key={i} className="h-10 w-28 shrink-0 rounded-[8px] lg:w-full" />
        ))}
      </div>
      <div className="flex flex-col gap-6">
        <TitleSkeleton />
        <TierCardSkeleton />
        <CardListSkeleton n={2} />
      </div>
    </div>
  );
}

/** Reviews or questions: a few short blocks of text. */
export function TextListSkeleton({ n = 3 }: { n?: number }) {
  return (
    <div aria-hidden className="flex flex-col divide-y divide-stone">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 py-4">
          <Bone className="h-4 w-24" />
          <Bone className="h-4 w-11/12" />
          <Bone className="h-4 w-3/4" />
          <Bone className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}
