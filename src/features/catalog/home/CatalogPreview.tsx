import { Link } from 'react-router';
import { useI18n } from '../../../lib/i18n';
import { CONTAINER, Picture, SectionTitle } from '../../../ui';
import { HomeSectionsSkeleton } from '../../shell/HomeSectionsSkeleton';

import { previewCards } from '../preview';
import { useProducts } from '../api';
import { ProductRail } from './parts/ProductRail';

export function HomeCatalogFallback({ showSkeleton }: { showSkeleton?: boolean }) {
  const { lang } = useI18n();
  // This component mounts only while the curated homepage is pending or unavailable.
  const listing = useProducts({});
  const products = listing.data?.pages[0]?.products;
  if (products?.length) return <ProductRail content={{ title: lang === 'km' ? 'ទំនិញ' : 'Shop products', products, href: '/shop' }} />;
  return <CatalogPreview showSkeleton={showSkeleton} />;
}

export default function CatalogPreview({ showSkeleton = true }: { showSkeleton?: boolean }) {
  const { lang } = useI18n();
  if (!previewCards.length) return showSkeleton ? <HomeSectionsSkeleton /> : null;
  return (
    <section className={CONTAINER} aria-labelledby="catalog-preview">
      <SectionTitle id="catalog-preview">{lang === 'km' ? 'មើលផលិតផលជាមុន' : 'Product preview'}</SectionTitle>
      <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {previewCards.map(({ slug, name, imageUrl }) => (
          <li key={slug}>
            <Link to={`/p/${slug}`} className="block text-sm font-semibold">
              <Picture src={imageUrl} alt="" sizes="(min-width: 1024px) 25vw, 50vw" className="mb-3 block aspect-[3/4] overflow-hidden rounded-xl bg-stone" />
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
