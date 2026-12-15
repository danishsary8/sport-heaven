import { Star } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../lib/i18n';
import { Picture, Price, cx } from '../../ui';
import type { ProductSummary } from './api';
import { WishlistButton } from './product/WishlistButton';

// The size picker loads the first time someone opens it, so the cards stay light on the home page.
const QuickAddPanel = lazy(() => import('./QuickAdd').then((m) => ({ default: m.QuickAddPanel })));

export const CARD_SIZES = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw';

/** A product in a grid or rail: 3:4 photo on the stone stage, brand, name, price, and "Only N left" when low. */
/** `hash` opens the product at a section, e.g. `print` for the print studio. */
export function ProductCard({ product, priority = false, className, hash }: { product: ProductSummary; priority?: boolean; className?: string; hash?: string }) {
  const { t } = useI18n();
  const sale = product.discountPct ? t('card.sale', { n: product.discountPct }) : null;
  const tag = sale ?? (product.badges.includes('new') ? t('badge.new') : null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [quick, setQuick] = useState(false);
  const canAdd = product.availability !== 'out';
  return (
    <article className={cx('group relative flex flex-col', className)}>
      <div className="stage relative aspect-[3/4] overflow-hidden rounded-[12px] shadow-[inset_0_0_0_1px_rgb(14_17_19/0.04)]">
        <Picture
          src={product.imageUrl}
          alt=""
          sizes={CARD_SIZES}
          priority={priority}
          imgClassName={cx(
            'transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.045]',
            product.hoverImageUrl && '[@media(hover:hover)]:group-hover:opacity-0',
            product.availability === 'out' && 'opacity-60 grayscale-[35%]',
          )}
          className="block h-full w-full"
        />
        {/* The second photo (usually the back of a shirt) fades in on hover. It loads with the card,
            so the first hover is already smooth; touch screens never load it. */}
        {product.hoverImageUrl && (
          <Picture
            src={product.hoverImageUrl}
            alt=""
            sizes={CARD_SIZES}
            className="absolute inset-0 hidden [@media(hover:hover)]:block"
            imgClassName="scale-[1.02] opacity-0 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-100 group-hover:opacity-100"
          />
        )}
        {/* A soft floor under the bottom edge, so the quick-add bar and sold-out label sit on the photo, not over it. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-obsidian/12 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        {tag && (
          <span
            className={cx(
              'absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none',
              sale ? 'bg-vermilion text-paper' : 'bg-paper text-obsidian shadow-[0_1px_2px_rgb(14_17_19/0.08)]',
            )}
          >
            {tag}
          </span>
        )}
        {product.availability === 'out' && (
          <span className="absolute inset-x-2.5 bottom-2.5 rounded-full bg-paper/95 px-3 py-2 text-center text-xs font-semibold text-graphite backdrop-blur">{t('availability.out')}</span>
        )}
        {/* Above the card's full-size link: wishlist, and quick add (hover on desktop, a bag button on phones). */}
        <div className="absolute right-2 top-2 z-10">
          <WishlistButton price={product.priceCents} slug={product.slug} name={product.name} variant="card" />
        </div>
        {canAdd && (
          <button
            type="button"
            ref={trigger}
            hidden={quick}
            onClick={() => setQuick(true)}
            aria-haspopup="dialog"
            aria-label={t('card.quickAddName', { name: product.name })}
            className={cx(
              'absolute bottom-2 right-2 z-10 flex size-11 items-center justify-center gap-2 rounded-full bg-obsidian text-sm font-semibold text-paper shadow-md ring-1 ring-white/25',
              'motion-safe:transition-[opacity,translate,scale,background-color] motion-safe:duration-150 hover:bg-cobalt active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-paper',
              '[@media(hover:hover)_and_(pointer:fine)]:left-2 [@media(hover:hover)_and_(pointer:fine)]:w-auto [@media(hover:hover)_and_(pointer:fine)]:rounded-lg',
              '[@media(hover:hover)_and_(pointer:fine)]:opacity-0 motion-safe:[@media(hover:hover)_and_(pointer:fine)]:translate-y-1.5 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100',
            )}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-5 shrink-0">
              <path d="M5 7h14l1.2 12a2 2 0 0 1-2 2.2H5.8a2 2 0 0 1-2-2.2L5 7Z" strokeLinejoin="round" />
              <path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2M12 11.5v5M9.5 14h5" />
            </svg>
            <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">{t('card.quickAdd')}</span>
          </button>
        )}
        {quick && (
          <Suspense fallback={null}>
            <QuickAddPanel slug={product.slug} name={product.name} image={product.imageUrl} onClose={() => {
              setQuick(false);
              requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
            }} />
          </Suspense>
        )}
      </div>
      <div className="mt-3 flex flex-col px-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[13px] font-medium leading-tight text-graphite">
            {product.brand.name} · {t('badge.replica')}
          </p>
          {product.colors.length > 1 && <p className="shrink-0 text-[12px] text-graphite">{t('card.colors', { n: product.colors.length })}</p>}
        </div>
        <h3 className="mt-1 line-clamp-2 text-[15px] font-medium leading-snug">
          <Link to={`/p/${product.slug}${hash ? `#${hash}` : ''}`} className="decoration-obsidian/30 underline-offset-[3px] after:absolute after:inset-0 group-hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.rating && product.rating.count > 0 && (
          <p className="mt-1 flex items-center gap-1 text-[13px] text-graphite">
            <Star aria-hidden className="size-3.5 fill-obsidian text-obsidian" />
            <span className="sr-only">
              {t('rev.outOf', { avg: String(product.rating.average) })}, {product.rating.count === 1 ? t('rev.countOne') : t('rev.count', { n: String(product.rating.count) })}
            </span>
            <span aria-hidden>
              <span className="font-semibold text-obsidian">{product.rating.average.toFixed(1)}</span> ({product.rating.count})
            </span>
          </p>
        )}
        <Price cents={product.priceCents} compareAtCents={product.compareAtCents} size="md" className="mt-1.5 flex-wrap" />
        {product.availability === 'low' && product.lowStockCount ? (
          <p className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-vermilion">
            <span aria-hidden className="size-1.5 rounded-full bg-vermilion" />
            {t('availability.low', { n: product.lowStockCount })}
          </p>
        ) : null}
      </div>
    </article>
  );
}
