import { CONTAINER, Skeleton, cx } from '../../../ui';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const PAGE = CONTAINER;

/** Product cards for a rail (the same shape as ProductCard). */
function CardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="aspect-[4/5] w-full rounded-[14px]" />
      <Skeleton className="mt-1 h-3.5 w-1/2" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-5 w-20" />
    </div>
  );
}

/** The home page: the full-width hero, then a rail of product cards. */
export function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-16 lg:gap-24">
      <div className="skeleton relative h-[64vh] min-h-[420px] w-full lg:h-[76vh]" aria-hidden>
        <div className={cx(PAGE, 'absolute inset-x-0 bottom-10 flex flex-col gap-4')}>
          <div className="h-1.5 w-24 rounded-full bg-paper/50" />
          <div className="h-12 w-4/5 max-w-[520px] rounded-[4px] bg-paper/45 lg:h-16" />
          <div className="h-12 w-3/5 max-w-[400px] rounded-[4px] bg-paper/45 lg:h-16" />
          <div className="mt-3 h-12 w-48 rounded-[6px] bg-paper/60" />
        </div>
      </div>
      <div className={PAGE}>
        <Skeleton className="mb-6 h-9 w-56 rounded-[4px]" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
          {range(4).map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

