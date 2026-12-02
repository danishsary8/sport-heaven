export function ProductCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-2">
      <div className="skeleton aspect-[3/4] rounded-[12px]" />
      <div className="skeleton h-3 w-1/3 rounded" />
      <div className="skeleton h-4 w-4/5 rounded" />
      <div className="skeleton h-4 w-1/4 rounded" />
    </div>
  );
}
