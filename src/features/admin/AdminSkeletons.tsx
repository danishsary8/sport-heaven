import { Skeleton } from '../../ui/States';

export function AdminRowsSkeleton({ rows = 5, image = false }: { rows?: number; image?: boolean }) {
  return (
    <div aria-hidden="true" data-skeleton="admin-rows" className="overflow-hidden rounded-[14px] border border-stone bg-paper">
      <div className="hidden gap-5 border-b border-stone bg-chalk px-4 py-3 md:grid md:grid-cols-[2fr_1fr_1fr]">
        <Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-16" /><Skeleton className="h-3 w-16" />
      </div>
      <div className="divide-y divide-stone">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-4 md:grid-cols-[2fr_1fr_1fr]">
            <div className="flex min-w-0 items-center gap-3">
              {image && <Skeleton className="size-12 shrink-0" />}
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5 max-w-52" />
                <Skeleton className="h-3 w-1/2 max-w-32" />
              </div>
            </div>
            <Skeleton className="hidden h-4 w-2/3 md:block" />
            <Skeleton className="h-6 w-16 rounded-full md:w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminMetricsSkeleton({ chart = false }: { chart?: boolean }) {
  return (
    <div aria-hidden="true" data-skeleton="admin-metrics" className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-3 rounded-[14px] border border-stone bg-paper p-4">
            <Skeleton className="h-3 w-2/3" /><Skeleton className="h-8 w-3/4 max-w-28" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
      {chart && (
        <div className="rounded-[14px] border border-stone bg-paper p-4 sm:p-5">
          <Skeleton className="h-5 w-36" />
          <div className="mt-5 grid h-40 grid-cols-7 items-end gap-3 border-b border-stone px-2 sm:h-56">
            {['h-1/3', 'h-1/2', 'h-2/5', 'h-3/4', 'h-3/5', 'h-2/3', 'h-4/5'].map((height) => (
              <Skeleton key={height} className={height + ' w-full rounded-b-none'} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminFormSkeleton({ detail = false }: { detail?: boolean }) {
  return (
    <div aria-hidden="true" data-skeleton="admin-form" className={detail ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
      <div className="space-y-5 rounded-[14px] border border-stone bg-paper p-4 sm:p-5">
        <Skeleton className="h-6 w-40 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24 max-w-full" /><Skeleton className="h-11 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-10 w-28" />
      </div>
      {detail && <AdminRowsSkeleton rows={3} />}
    </div>
  );
}

export function StockGroupsSkeleton() {
  return (
    <div aria-hidden="true" data-skeleton="admin-stock" className="space-y-4">
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-14 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-5 w-2/3 max-w-60" /><Skeleton className="h-3 w-24" /></div>
          </div>
          <AdminRowsSkeleton rows={3} />
        </div>
      ))}
    </div>
  );
}
