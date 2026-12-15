import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../lib/i18n';
import { Picture } from '../../../ui';
import type { ProductDetail } from '../api';

import { HISTORY_KEY, readHistory } from './history';

export function RecentlyViewed({ product }: { product: Pick<ProductDetail, 'slug' | 'name' | 'imageUrl' | 'brand' | 'category'> }) {
  const { t } = useI18n();
  const { slug, name, imageUrl, category } = product;
  const brandSlug = product.brand.slug;
  const [previous, setPrevious] = useState(() => readHistory().filter((p) => p.slug !== slug).slice(0, 4));

  useEffect(() => {
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify([{ slug, name, imageUrl, category, brandSlug }, ...readHistory().filter((p) => p.slug !== slug).slice(0, 4)]));
    } catch {
      // Browsing still works when storage is blocked.
    }
  }, [slug, name, imageUrl, category, brandSlug]);

  if (!previous.length) return null;
  return (
    <section aria-labelledby="recent-products" className="mx-auto mt-16 max-w-[1320px] border-t border-stone px-4 pt-8 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="recent-products" className="font-display text-2xl font-bold leading-snug lg:text-3xl">{t('product.recent')}</h2>
        <button type="button" className="min-h-11 text-sm text-graphite underline underline-offset-4 hover:text-obsidian"
          onClick={() => {
            try { sessionStorage.removeItem(HISTORY_KEY); } catch { /* Storage may be disabled. */ }
            setPrevious([]);
          }}>
          {t('product.clearRecent')}
        </button>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {previous.map((p) => (
          <li key={p.slug}>
            <Link to={`/p/${p.slug}`} className="flex items-center gap-3 rounded-lg text-sm font-semibold hover:underline">
              <Picture src={p.imageUrl} alt="" sizes="68px" width={68} height={84} className="stage block h-[84px] w-[68px] shrink-0 overflow-hidden rounded-lg" />
              <span className="line-clamp-3 leading-relaxed">{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
