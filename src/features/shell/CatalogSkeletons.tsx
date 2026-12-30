import { cx } from '../../ui/cx';
import { ProductCardSkeleton } from '../catalog/ProductCardSkeleton';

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
