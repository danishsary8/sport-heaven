import { cx } from '../../ui/cx';
import { ProductCardSkeleton } from '../catalog/ProductCardSkeleton';

const Bone = ({ className }: { className: string }) => <div className={cx('skeleton rounded-[6px]', className)} />;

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
