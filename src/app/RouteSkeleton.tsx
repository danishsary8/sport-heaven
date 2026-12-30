import { useLocation } from 'react-router';
import { Skeleton } from '../ui/States';
import { AccountSkeleton, BagSkeleton, CardListSkeleton, CheckoutSkeleton, FormSkeleton, OrderSkeleton, PaySkeleton, PointsSkeleton, ProductPageSkeleton, TextListSkeleton, TierCardSkeleton, TitleSkeleton } from '../features/shell/skeletons';
import { CardGridSkeleton } from '../features/shell/CatalogSkeletons';
import { HomeSectionsSkeleton } from '../features/shell/HomeSectionsSkeleton';
import { AdminFormSkeleton, AdminMetricsSkeleton, AdminRowsSkeleton, StockGroupsSkeleton } from '../features/admin/AdminSkeletons';

function accountContentSkeleton(path: string) {
  if (path === '/account') return <div className="space-y-6"><TierCardSkeleton /><CardListSkeleton n={2} /></div>;
  if (path.endsWith('/wishlist')) return <CardGridSkeleton n={4} />;
  if (path.endsWith('/points')) return <PointsSkeleton />;
  if (/\/(profile|returns\/new)$/.test(path)) return <FormSkeleton />;
  if (/\/orders\/[^/]+$/.test(path)) return <OrderSkeleton />;
  return <CardListSkeleton tall={path.endsWith('/addresses')} />;
}

function adminContent(path: string) {
  if (/^\/admin(?:\/(reports|health))?$/.test(path)) return <AdminMetricsSkeleton chart />;
  if (path === '/admin/stock') return <StockGroupsSkeleton />;
  if (/\/admin\/(orders|products|customers)\/.+/.test(path)) return <AdminFormSkeleton detail />;
  if (/^\/admin\/(settings|delivery)$/.test(path)) return <AdminFormSkeleton />;
  return <AdminRowsSkeleton image={path === '/admin/products'} />;
}

export default function RouteSkeleton({ insideShell = false }: { insideShell?: boolean }) {
  const path = useLocation().pathname.replace(/\/$/, '') || '/';
  if (path.startsWith('/p/')) return <ProductPageSkeleton />;
  if (path === '/') return <HomeSectionsSkeleton />;
  if (path === '/shop' || path === '/search' || /^\/(c|collections|brands)\//.test(path)) {
    return <div className="mx-auto max-w-[1320px] space-y-5 px-4 py-6 lg:px-8 lg:py-10">
      <TitleSkeleton />
      <div className="flex justify-between gap-4 border-b border-stone pb-4">
        <Skeleton className="h-10 w-24 lg:hidden" />
        <Skeleton className="ml-auto h-10 w-40" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[208px_minmax(0,1fr)]">
        <div className="hidden space-y-6 lg:block">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-3 border-b border-stone pb-4">
              <Skeleton className="h-4 w-28" /><Skeleton className="h-3 w-36" /><Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
        <CardGridSkeleton className="lg:grid-cols-3 xl:grid-cols-4" />
      </div>
    </div>;
  }
  if (path === '/sign-in') {
    return <div className="mx-auto flex min-h-[72dvh] max-w-[460px] flex-col justify-center gap-6 px-4 py-8">
      <TitleSkeleton /><Skeleton className="h-11 w-full" /><FormSkeleton fields={2} /><Skeleton className="h-11 w-full" />
    </div>;
  }
  if (path === '/account' || path.startsWith('/account/')) {
    return insideShell ? <div className="space-y-6"><TitleSkeleton />{accountContentSkeleton(path)}</div>
      : <AccountSkeleton content={accountContentSkeleton(path)} />;
  }
  if (path === '/admin' || path.startsWith('/admin/')) {
    const content = <div className="min-w-0 space-y-5"><TitleSkeleton />{adminContent(path)}</div>;
    return insideShell ? content : <div className="mx-auto grid max-w-[1600px] gap-5 px-4 py-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:px-8">
      <div className="flex gap-3 overflow-hidden lg:flex-col">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 w-20 shrink-0 lg:w-full" />)}
      </div>
      {content}
    </div>;
  }

  let content;
  if (path === '/bag') content = <BagSkeleton />;
  else if (path === '/checkout') content = <CheckoutSkeleton />;
  else if (path.startsWith('/pay/')) content = <PaySkeleton />;
  else if (path.startsWith('/order/')) content = <OrderSkeleton />;
  else if (path === '/track') content = <FormSkeleton fields={2} />;
  else if (path === '/stores') content = <CardListSkeleton tall className="grid gap-4 md:grid-cols-3" />;
  else if (path === '/help' || path.startsWith('/help/')) content = <TextListSkeleton />;
  else if (path === '/checkout/return') content = <TextListSkeleton n={1} />;
  else if (path === '/custom' || path === '/wishlist') content = <CardGridSkeleton />;
  else content = <TextListSkeleton n={1} />;

  return <div className="mx-auto max-w-[1320px] space-y-6 px-4 py-6 lg:px-8 lg:py-10">
    <TitleSkeleton />{content}
  </div>;
}
