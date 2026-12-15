import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { isApiError } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { formatUsd, useI18n } from '../../../lib/i18n';
import { EmptyState, PageTitle, QueryView, Seo } from '../../../ui';
import { useProduct, type ProductSummary } from '../../catalog/api';
import { GridSkeleton } from '../../catalog/listing/ListingView';
import { ProductCard } from '../../catalog/ProductCard';
import { ProductCardSkeleton } from '../../catalog/ProductCardSkeleton';
import type { SavedItem } from '../../catalog/product/savedItems';
import { useSaved, useToggleWishlist, useWishlist } from '../../catalog/product/wishlist';

function SavedCard({ product, price }: { product: ProductSummary; price?: number }) {
  const { t } = useI18n();
  return (
    <>
      <ProductCard product={product} />
      {price != null && price > product.priceCents && (
        <p className="mt-2 text-sm font-semibold text-vermilion">
          {t('wishlist.drop', { amount: formatUsd(price - product.priceCents) })}
        </p>
      )}
    </>
  );
}

function GuestCard({ item }: { item: SavedItem }) {
  const { t } = useI18n();
  const result = useProduct(item.slug);
  const toggle = useToggleWishlist();
  if (result.data) return <SavedCard product={result.data.product} price={item.price} />;
  if (!result.isError) return <ProductCardSkeleton />;
  const gone = isApiError(result.error) && result.error.status === 404;
  return (
    <div className="rounded-xl bg-stone p-4 text-sm">
      <p className="break-words">{item.slug}</p>
      <p>{t(gone ? 'wishlist.gone' : 'common.error')}</p>
      {!gone && <button className="mr-3 min-h-11 underline" onClick={() => void result.refetch()}>{t('common.retry')}</button>}
      <button className="min-h-11 underline" onClick={() => toggle.mutate({ ...item, on: false })}>{t('wishlist.remove')}</button>
    </div>
  );
}

const grid = 'grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3';

export function WishlistPage() {
  const { t } = useI18n();
  const { user, status } = useAuth();
  const { pathname } = useLocation();
  const list = useWishlist();
  const { saved, failed } = useSaved();
  const [limit, setLimit] = useState(6);
  if (status === 'loading') return <GridSkeleton n={3} />;
  if (user && pathname === '/wishlist') return <Navigate to="/account/wishlist" replace />;
  const pending = saved.some((p) => p.pending);
  const empty = <EmptyState title={t('acc.wishlistEmpty')} body={t('acc.wishlistEmptyBody')} action={<Link to="/shop" className="font-semibold underline underline-offset-4">{t('listing.shopAll')}</Link>} />;
  return (
    <div className={user ? 'flex flex-col gap-6' : 'mx-auto flex max-w-[960px] flex-col gap-6 px-4 py-10'}>
      <Seo title={t('acc.nav.wishlist')} noindex />
      <PageTitle>{t('acc.nav.wishlist')}</PageTitle>
      {!user ? (
        saved.length ? (
          <>
            <Link className="self-start font-semibold underline underline-offset-4" to="/sign-in" state={{ from: '/account/wishlist' }}>{t('wishlist.login')}</Link>
            <ul className={grid}>
              {saved.slice(0, limit).map((item) => <li key={item.slug}><GuestCard item={item} /></li>)}
            </ul>
            {limit < saved.length && <button className="min-h-11 font-semibold underline" onClick={() => setLimit(limit + 6)}>{t('listing.loadMore')}</button>}
          </>
        ) : empty
      ) : (
        <>
          {pending && (
            <div role="status" className="rounded-xl bg-stone p-4 text-sm">
              {failed ? (
                <>
                  <p>{t('wishlist.pending')}</p>
                  <ul>
                    {saved.filter((item) => item.pending).map(({ slug }) => (
                      <li key={slug}><Link to={`/p/${slug}`} className="break-words underline">{slug.replaceAll('-', ' ')}</Link></li>
                    ))}
                  </ul>
                  <button className="min-h-11 font-semibold underline" onClick={() => window.dispatchEvent(new Event('wishlist:retry'))}>{t('common.retry')}</button>
                </>
              ) : t('wishlist.syncing')}
            </div>
          )}
          <QueryView query={list} skeleton={<GridSkeleton n={3} />} isEmpty={(d) => !d.products.length} empty={pending ? null : empty}>
            {(d) => (
              <ul className={grid}>
                {d.products.map((p) => <li key={p.slug}><SavedCard product={p} price={saved.find((s) => s.slug === p.slug)?.price} /></li>)}
              </ul>
            )}
          </QueryView>
        </>
      )}
    </div>
  );
}
