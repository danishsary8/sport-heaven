import CatalogPreview from '../home/CatalogPreview';
import { SlidersHorizontal, X, Sparkles } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useI18n, type DictKey } from '../../../lib/i18n';
import { Button, EmptyState, ErrorState, PageTitle, QueryView, Sheet, cx } from '../../../ui';
import { isApiError } from '../../../lib/api';
import { useFilters, useProducts, type Facet, type ListingQuery } from '../api';
import { ProductCard } from '../ProductCard';
import { ProductCardSkeleton } from '../ProductCardSkeleton';
import { FilterPanel } from './FilterPanel';
import { usefulFacets } from './facets';
import { clearFilters, hasFilters, queryFromSearch, setPrice, toggleValue } from './params';

const SORTS = ['popular', 'best_selling', 'new', 'price_asc', 'price_desc', 'discount'] as const;

export function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
      {Array.from({ length: n }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * A product listing: heading, filters (sidebar on desktop, sheet on phones) and sort kept in the URL,
 * the grid, and "Load more" with the page number in the URL so Back returns to the same place.
 */
export function ListingView({
  title,
  intro,
  base,
  hidden = [],
  path = '/v1/catalog/products',
  emptyAction,
  emptyTitle,
  emptyBody,
}: {
  title: ReactNode;
  intro?: ReactNode;
  /** Fixed by the route (category, brand, collection); never shown as removable filters. */
  base: ListingQuery;
  hidden?: string[];
  path?: '/v1/catalog/products' | '/v1/search';
  emptyAction?: ReactNode;
  emptyTitle?: string;
  emptyBody?: string;
}) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const fromUrl = queryFromSearch(params);
  const query: ListingQuery = { ...fromUrl, ...base };
  const requestedPage = Number(params.get('page'));
  const urlPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const showPreview = path === '/v1/catalog/products' && !Object.keys(query).length && urlPage === 1;
  const products = useProducts(query, path);
  const { data, fetchNextPage, hasNextPage, isFetching, isFetchNextPageError, isPlaceholderData } = products;
  const loadedPages = data?.pages.length ?? 0;
  useEffect(() => {
    if (loadedPages < urlPage && hasNextPage && !isFetching && !isFetchNextPageError && !isPlaceholderData) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [loadedPages, urlPage, hasNextPage, isFetching, isFetchNextPageError, isPlaceholderData, fetchNextPage]);
  const { sort: _sort, ...facetQuery } = query;
  void _sort;
  const filters = useFilters(facetQuery);
  const [sheetOpen, setSheetOpen] = useState(false);

  const total = products.data?.pages[0]?.total;
  const items = products.data?.pages.slice(0, urlPage).flatMap((p) => p.products) ?? [];
  const allFacets = filters.data?.facets ?? [];
  const facets = usefulFacets(allFacets);
  const fixed = Object.keys(base);
  const filtered = hasFilters(params, fixed);

  const loadMore = async () => {
    const nextPage = urlPage + 1;
    if (loadedPages < nextPage) {
      const result = await fetchNextPage({ cancelRefetch: false });
      if (result.isError || (result.data?.pages.length ?? 0) < nextPage) return;
    }
    const next = new URLSearchParams(params);
    next.set('page', String(nextPage));
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <section className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 lg:px-8 lg:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <PageTitle size="page">{title}</PageTitle>
          {intro && <div className="mt-2 max-w-prose text-graphite">{intro}</div>}
        </div>
        {total != null && <p className="text-graphite tabular">{total === 1 ? t('listing.countOne') : t('listing.count', { n: total })}</p>}
      </div>

      {params.get('smart') && <SmartNote words={params.get('smart')!} />}
      <div className="sticky top-14 z-20 mt-3 flex flex-wrap items-center gap-2 border-b border-stone bg-paper py-3 lg:static lg:mt-5 lg:pt-0 lg:pb-4">
        <Button variant="secondary" size="sm" className="min-h-11 lg:hidden" onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal className="size-4" aria-hidden />
          {t('listing.filter')}
        </Button>
        <ActiveChips facets={allFacets} params={params} fixed={fixed} onChange={(n) => setParams(n, { preventScrollReset: true })} />
        <label className="ml-auto flex min-w-0 flex-1 items-center gap-2 text-sm lg:flex-none">
          <span className="max-sm:sr-only text-graphite">{t('listing.sort')}</span>
          <select
            className="h-11 min-w-0 flex-1 rounded-lg border border-[#C9C5BB] bg-paper px-2 text-base font-semibold lg:h-9 lg:text-sm"
            value={params.get('sort') ?? 'popular'}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              next.delete('page');
              if (e.target.value === 'popular') next.delete('sort');
              else next.set('sort', e.target.value);
              setParams(next, { preventScrollReset: true });
            }}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`listing.sort.${s}` as DictKey)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 lg:grid lg:grid-cols-[240px_1fr] lg:gap-10">
        <aside aria-label={t('listing.filters')} className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:-ml-1 lg:pl-1 lg:pr-3 lg:[scrollbar-width:thin]">
          <h2 className="sr-only">{t('listing.filters')}</h2>
          <FilterPanel facets={facets} hidden={['category', ...hidden]} />
          {filtered && (
            <Button variant="ghost" size="sm" className="mt-2 -ml-3" onClick={() => setParams(clearFilters(params))}>
              {t('listing.clear')}
            </Button>
          )}
        </aside>

        <div className={cx('min-w-0 transition-opacity', products.isPlaceholderData && 'opacity-60')}>
          {showPreview && products.isError && !products.data && <CatalogPreview showSkeleton={false} />}
          <QueryView
            query={products}
            skeleton={showPreview ? <CatalogPreview /> : <GridSkeleton />}
            isEmpty={(d) => d.pages[0]?.products.length === 0}
            empty={
              <EmptyState
                title={filtered ? t('listing.empty') : (emptyTitle ?? t('listing.empty'))}
                body={filtered ? t('listing.emptyBody') : (emptyBody ?? t('listing.emptyBody'))}
                action={
                  filtered ? (
                    <Button variant="primary" onClick={() => setParams(clearFilters(params))}>
                      {t('listing.clear')}
                    </Button>
                  ) : (
                    emptyAction
                  )
                }
              />
            }
          >
            {() => (
              <>
                <h2 className="sr-only">{t('listing.products')}</h2>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 lg:grid-cols-3 lg:gap-x-5 lg:gap-y-10 xl:grid-cols-4">
                  {items.map((p, i) => (
                    <li key={p.id}>
                      <ProductCard product={p} priority={i < 4} />
                    </li>
                  ))}
                </ul>
                <div className="mt-10 flex flex-col items-center gap-3">
                  {total != null && <p className="text-sm text-graphite tabular">{t('listing.shown', { shown: items.length, total })}</p>}
                  {products.isFetchNextPageError && <ErrorState message={isApiError(products.error) ? products.error.message : undefined} onRetry={() => loadedPages < urlPage ? fetchNextPage({ cancelRefetch: false }) : loadMore()} />}
                  {(loadedPages > urlPage || products.hasNextPage) && (
                    <Button variant="secondary" loading={products.isFetchingNextPage} disabled={isFetching || isPlaceholderData} onClick={() => void loadMore()}>
                      {t('listing.loadMore')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </QueryView>
        </div>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        side="bottom"
        title={t('listing.filters')}
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setParams(clearFilters(params), { preventScrollReset: true })} disabled={!filtered}>
              {t('listing.clear')}
            </Button>
            <Button variant="primary" className="flex-[2]" onClick={() => setSheetOpen(false)}>
              {t('listing.showResults', { n: filters.data?.total ?? total ?? 0 })}
            </Button>
          </div>
        }
      >
        <FilterPanel facets={facets} hidden={['category', ...hidden]} />
      </Sheet>
    </section>
  );
}

/** Says this page came from smart search, and offers the shopper's exact words instead. */
function SmartNote({ words }: { words: string }) {
  const { t } = useI18n();
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] bg-cobalt/[0.06] px-4 py-3 text-[15px]">
      <Sparkles className="size-4 shrink-0 text-cobalt" aria-hidden />
      <span>{t('search.smartNote', { q: words })}</span>
      <Link to={`/search?q=${encodeURIComponent(words)}&exact=1`} className="font-semibold underline underline-offset-4">
        {t('search.exactInstead')}
      </Link>
    </p>
  );
}

function ActiveChips({ facets, params, fixed, onChange }: { facets: Facet[]; params: URLSearchParams; fixed: string[]; onChange(next: URLSearchParams): void }) {
  const { t } = useI18n();
  const chips: { key: string; label: string; next: URLSearchParams }[] = [];
  for (const facet of facets) {
    if (fixed.includes(facet.key)) continue;
    if (facet.type === 'range') {
      if (params.get('priceMin') || params.get('priceMax')) {
        const b = facet.range?.buckets.find((x) => String(x.min) === (params.get('priceMin') ?? '0'));
        chips.push({ key: 'price', label: b?.label ?? facet.label, next: setPrice(params, null, null) });
      }
      continue;
    }
    for (const value of params.getAll(facet.key)) {
      const opt = facet.options?.find((o) => o.value === value);
      chips.push({ key: `${facet.key}:${value}`, label: opt?.label ?? value, next: toggleValue(params, facet.key, value, true) });
    }
  }
  if (chips.length === 0) return null;
  return (
    <ul className="order-last flex w-full gap-1.5 overflow-x-auto lg:order-none lg:w-auto lg:flex-wrap">
      {chips.map((c) => (
        <li key={c.key}>
          <button
            type="button"
            onClick={() => onChange(c.next)}
            aria-label={t('listing.removeFilter', { label: c.label })}
            className="inline-flex h-11 whitespace-nowrap lg:h-9 items-center gap-1 rounded-full bg-stone px-3 text-sm font-medium hover:bg-[#DDD9CF]"
          >
            {c.label}
            <X className="size-3.5" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
