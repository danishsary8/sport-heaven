import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../lib/i18n';
import { Picture } from '../../../ui';
import type { ProductDetail } from '../api';

const KEY = 'sport.recentProducts.v1';
type Preview = Pick<ProductDetail, 'slug' | 'name' | 'imageUrl'>;

function readHistory(): Preview[] {
  try {
    const items: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(items)) return [];
    return items.filter((item): item is Preview =>
      item && typeof item.slug === 'string' && /^[a-z0-9-]+$/.test(item.slug) &&
      typeof item.name === 'string' && (item.imageUrl === null || typeof item.imageUrl === 'string')
    ).slice(0, 5);
  } catch {
    return [];
  }
}

// Keep only links and thumbnails for this tab. Price and stock come from the live detail page.
export function RecentlyViewed({ product }: { product: Preview }) {
  const { t } = useI18n();
  const { slug, name, imageUrl } = product;
  const [previous, setPrevious] = useState(() => readHistory().filter((p) => p.slug !== slug).slice(0, 4));

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify([{ slug, name, imageUrl }, ...readHistory().filter((p) => p.slug !== slug).slice(0, 4)]));
    } catch {
      // Browsing still works when storage is blocked.
    }
  }, [slug, name, imageUrl]);

  if (!previous.length) return null;
  return (
    <section aria-labelledby="recent-products" className="mx-auto mt-16 max-w-[1320px] border-t border-stone px-4 pt-8 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="recent-products" className="font-display text-2xl font-bold leading-snug lg:text-3xl">{t('product.recent')}</h2>
        <button type="button" className="min-h-11 text-sm text-graphite underline underline-offset-4 hover:text-obsidian"
          onClick={() => {
            try { sessionStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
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
